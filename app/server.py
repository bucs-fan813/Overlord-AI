from app.jobs import *
from app.registry import validate,fetch,require,discover
from adapters.native import ADAPTERS
from adapters.magnitude import Magnitude
import shutil
from workers.scheduler import capacity,plan
import os, re, hmac, hashlib, base64, urllib.request, logging
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer

ROOT=Path(__file__).resolve().parents[1]
def read(f):return json.loads((ROOT/f).read_text())
C=read(Path(os.environ["STUDIO_CONFIG"]).resolve() if "STUDIO_CONFIG" in os.environ else "config/platform.json")
KEYS=Path(os.environ.get('STUDIO_KEYS','keys'))
ADMIN=(KEYS/'admin').read_text().strip()
require(len(ADMIN)>=32,'Missing administrator secret')
MODELS,ASSETS,ARCHIVES=[Path(C[x]).resolve() for x in ('models','assets','archives')]
for d in (MODELS,ASSETS,ARCHIVES):d.mkdir(exist_ok=True,parents=True)
flows={f.stem:read(f) for f in (ROOT/'workflows').glob('*.json')}
engines=C['engines']
adapters={}
for k,e in engines.items():
    if e.get('adapter') in ADAPTERS:
        adapters[k]=ADAPTERS[e['adapter']](C)
        e['healthy']=adapters[k].health(e)
    else:e['healthy']=False
magnitude = Magnitude()
adapters['magnitude'] = magnitude

def magnitude_models():
    if get('integration', 'magnitude'):
        return magnitude.discover()
    return {}

for m in read('models/registry.json'):
    if not get('model',m['id']):save('model',validate(m))
for k,v in read('workers/registry.json').items():
    if v['endpoint']=='local':k=C['worker']
    if not get('worker',k):save('worker',dict(id=k,**v))
downloads={}
current=None
idle=0
def path(m):return MODELS/m['sha256']
def installed(m):return path(m).is_file() and path(m).stat().st_size==m['size']
def active(m):return installed(m) and get('active',m['id']) is not None and get('active',m['id'])['digest']==m['sha256']
def unload():
    for adapter in adapters.values():adapter.stop()
def local():
    w=capacity()
    w.update(id=C['worker'],healthy=True,engines=engines,concurrency=int(current is None),job=current,loaded=[a.loaded for a in adapters.values() if a.loaded],available=[m['sha256'] for m in items('model') if active(m)])
    return w
def remote(w,body):
    key=(KEYS/('worker-'+w['id'])).read_text().strip()
    req=urllib.request.Request(w['endpoint']+'/api',json.dumps(body).encode(),{'Authorization':'Bearer '+key,'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=5) as res:return json.load(res)
def workers():
    for w in items('worker'):
        if w['enabled']:
            try:
                h=local() if w['endpoint']=='local' else remote(w,{'op':'advertise'})
                yield {**h,**w}
                continue
            except Exception:pass
        yield dict(w,healthy=False,concurrency=0)

def select(r,queue=False):
    managed = r['model'].startswith('magnitude:')
    m = magnitude_models().get(r['model']) if managed else get('model', r['model'])
    require(m,'Unknown model')
    require(isinstance(r['prompt'],str) and 0<len(r['prompt'].strip()) and len(r['prompt'].encode())<=3000 and '\0' not in r['prompt'],'Prompt must be 1–3000 bytes')
    require(r.get('digest',m['sha256'])==m['sha256'],'Model changed since submission')
    if managed:
        require(r.get('worker','auto') in ('auto', C['worker']) and
                r.get('engine','auto') in ('auto','magnitude'), 'Magnitude is local only')
        require(r['task']=='language', 'Magnitude supports chat only')
        params = r.get('params', {})
        require(isinstance(params, dict) and params.keys() <= {'max_tokens'}, 'Unknown Magnitude parameter')
        lo, hi, default = magnitude.engine['tasks']['language']['max_tokens']
        limit = params.get('max_tokens', default)
        require(type(limit) is int and lo <= limit <= hi, 'Invalid token limit')
        # Magnitude manages placement across RAM, VRAM and disk.
        w = dict(local(), endpoint='local', engines={'magnitude': magnitude.engine})
        return w, 'magnitude', m, dict(max_tokens=limit), 0
    errors=[]
    for w in workers():
        if r.get('worker','auto') not in ('auto',w['id']):continue
        if not w['healthy']:errors.append('Worker offline');continue
        if m['sha256'] not in w['available']:errors.append('Download and activate on worker');continue
        if w['endpoint']!='local' and not w['concurrency']:errors.append('Worker busy');continue
        for k in m['engines']:
            if r.get('engine','auto') not in ('auto',k):continue
            e=w['engines'].get(k)
            try:
                target=dict(w,free=w['total']) if queue and (w['job'] or w['loaded']) else w
                params,need=plan(m,e,r['task'],r.get('params',{}),target,C['reserveMiB'])
                return w,k,m,params,need
            except ValueError as ex:errors.append(str(ex))
    raise ValueError('; '.join(errors) or 'No compatible worker or engine')

def prepare(r):
    w,k,m,p,need=select(r,queue=True)
    return dict(task=r['task'],model=m['id'],digest=m['sha256'],engine=r.get('engine','auto'),worker=r.get('worker','auto'),prompt=r['prompt'],params=p)
def submit(r):
    priority=r.get('priority',0)
    require(type(priority)==int and 0<=priority<=5,'Priority must be 0–5')
    require(len([j for j in items('job') if j['status']=='queued'])<32,'Queue full')
    if 'workflow' in r:
        steps=flows[r['workflow']]['steps']
        rs=[prepare(dict(s,prompt=s.get('prefix','')+r['prompt'])) for s in steps]
    else:rs=[prepare(r)]
    return enqueue(rs,priority)

def execute(j):
    global idle
    stop=threading.Event()
    deadline=time.monotonic()+int(C.get('timeout',600))
    def progress(msg):
        with lock:
            if get('job',j['id']).get('cancel'):stop.set()
            require(not stop.is_set(),'Cancelled or timed out')
            j['progress']=msg
            save('job',j)
    def guard():
        while not stop.wait(.3):
            if get('job',j['id']).get('cancel') or time.monotonic()>deadline:
                stop.set()
                unload()
                break
    watcher=threading.Thread(target=guard,daemon=True)
    watcher.start()
    try:
        last=None
        for step in j['request']:
            r=dict(step)
            if last:r['prompt']=last.read_text().strip()
            progress('admission')
            if any(a.loaded and a.loaded!=r['digest'] for a in adapters.values()):unload()
            w,k,m,p,need=select(r)
            t=r['task']
            suffix={'language':'.txt','image':'.png','video':'.mp4'}[t]
            aid=uuid.uuid4().hex
            out=ASSETS/(aid+suffix)
            started=time.monotonic()
            j.update(worker=w['id'],engine=k,reservedMiB=need)
            progress('loading')
            if w['endpoint']=='local':
                a=adapters[k]
                if a.loaded!=m['sha256']:unload()
                metrics=a.run(w['engines'][k],m,path(m),r['prompt'],p,out,progress)
                idle=time.monotonic()
                if not C['residencySeconds']:unload()
            else:
                unload()
                sub=remote(w,dict(op='delegate',request=dict(r,worker=w['id'],engine=k)))
                while True:
                    if stop.wait(.75):
                        remote(w,dict(op='abort',id=sub['id']))
                        raise ValueError('Remote job cancelled')
                    res=remote(w,dict(op='result',id=sub['id']))
                    progress(res['progress'])
                    if res['status']=='done':
                        out.write_bytes(base64.b64decode(res['data'],validate=True))
                        metrics=res['metrics']
                        break
                    require(res['status'] in ('running','queued'),'Remote job failed')
            progress('saving')
            metrics.update(total_s=time.monotonic()-started,bytes=out.stat().st_size)
            asset=dict(id=aid,job=j['id'],created=time.time(),file=out.name,request=r,revision=m['revision'],worker=w['id'],engine=k,version=w['engines'][k]['version'],metrics=metrics)
            save('asset',asset)
            j['asset']=aid
            last=out
        j.update(status='done',progress='complete')
    except Exception as ex:
        unload()
        j.update(status='cancelled' if get('job',j['id']).get('cancel') else 'failed',progress='Timeout or cancellation' if stop.is_set() else (str(ex)[:200] if isinstance(ex,ValueError) else type(ex).__name__))
    finally:
        stop.set()
        watcher.join(4)
        save('job',j)

def loop():
    global current
    while True:
        with lock:
            j=next_job()
            if j:current=j['id']
            elif time.monotonic()-idle>C['residencySeconds']:unload()
        if j:
            try:execute(j)
            finally:current=None
        else:time.sleep(.35)
def cancel(i):
    with lock:
        j=get('job',i)
        require(j and j['status'] in ('queued','running'),'Job already finished')
        if j['status']=='queued':j.update(status='cancelled',progress='cancelled')
        else:j['cancel']=True
        return save('job',j)
def download(m):
    i=m['id']
    try:
        fetch(m,path(m),lambda n:downloads.update({i:n}))
        downloads.pop(i,None)
    except Exception as ex:downloads[i]=str(ex)[:100] if isinstance(ex,ValueError) else type(ex).__name__+' — check network, license and disk'

def manage(d):
    op=d['op'];i=d.get('id','')
    require(not current and not any(j['status']=='queued' for j in items('job')),'Wait for queue to drain')
    require(not any(type(v)==int for v in downloads.values()),'Download in progress')
    if op=='unload':unload();return {}
    if op=='worker':
        require(re.fullmatch('[a-z][a-z0-9_-]{0,31}',i) and i!=C['worker'],'Invalid worker ID')
        require(re.fullmatch(r'http://127\.0\.0\.1:[0-9]{4,5}',d['endpoint']),'Use a dedicated authenticated SSH tunnel')
        require((KEYS/('worker-'+i)).is_file(),'Provision worker secret first')
        return save('worker',dict(id=i,name=i,endpoint=d['endpoint'],enabled=bool(d['enabled'])))
    m=get('model',i)
    if op in ('register','rollback'):
        new=validate(d['manifest'] if op=='register' else get('previous',i))
        require(new['id']==i and new.get('approved') is True,'Review and approve manifest')
        require(not m or d.get('confirm')==i,'Confirm replacement with model ID')
        if m:
            unload()
            save('previous',m)
            sql("DELETE FROM data WHERE kind='active' AND id=?",i)
        return save('model',new)
    require(m,'Unknown model')
    if op=='download':
        require(not installed(m) and m.get('approved') is True,'Already installed or awaiting approval')
        downloads[i]=0
        threading.Thread(target=download,args=(m,),daemon=True).start()
    elif op=='activate':
        require(installed(m) and m.get('approved') is True,'Install approved model first')
        with path(m).open('rb') as f:require(hashlib.file_digest(f,'sha256').hexdigest()==m['sha256'],'Integrity mismatch')
        save('active',dict(id=i,digest=m['sha256']))
    elif op in ('deactivate','remove'):
        if op=='remove':
            require(d.get('confirm')==i,'Confirm removal with model ID')
            require(not any(x['id']!=i and x['sha256']==m['sha256'] for x in items('model')),'Artifact shared with another model')
            path(m).unlink(missing_ok=True)
        unload()
        sql("DELETE FROM data WHERE kind='active' AND id=?",i)
    else:raise ValueError('Unknown management operation')
    return {}

def api(d,role):
    op=d['op'];i=d.get('id')
    if op not in ('state','advertise','asset','result'):
        logging.info('%s %s %s',role,op if re.fullmatch('[a-z]{1,16}',op) else 'invalid',i if isinstance(i,str) and re.fullmatch('[a-z0-9_-]{1,40}',i) else '-')
    if role=='worker':
        if op=='advertise':return local()
        if op=='delegate':
            r=d['request']
            require(r['worker']==C['worker'] and 'workflow' not in r,'Local task required')
            require(not r.get('model','').startswith('magnitude:'), 'Magnitude cannot be delegated')
            with lock:
                j=submit(r)
                save('delegated',dict(id=j['id']))
                return j
        require(get('delegated',i),'Unknown delegated job')
        if op=='abort':return cancel(i)
        if op=='result':
            j=get('job',i)
            if j['status']=='done':j.update(payload(j['asset']))
            return j
        raise ValueError('Worker operation denied')
    if op == 'recommend':
        require(get('integration', 'magnitude'), 'Connect Magnitude first')
        return dict(text=magnitude.recommendations())
    if op == 'magnitude':
        if d.get('enabled') is False:
            sql("DELETE FROM data WHERE kind='integration' AND id='magnitude'")
        else:
            if d.get('start') is True:
                magnitude.start_service()
            magnitude.discover(force=True)
            require(not magnitude.error, magnitude.error)
            save('integration', dict(id='magnitude'))
        return {}
    if op=='state':
        ws=list(workers())
        models=[]
        enabled = bool(get('integration', 'magnitude'))
        catalog = magnitude_models()
        for w in ws:
            if w['endpoint'] == 'local' and w['healthy']:
                w['engines'] = {**w['engines'], 'magnitude': dict(magnitude.engine, healthy=enabled and not magnitude.error)}
                for m in catalog.values():
                    w['available'].append(m['sha256'])
                    models.append(dict(m, choices=[[w['id'], 'magnitude', 'language']]))
        for m in items('model'):
            choices=[]
            for w in ws:
                if not w['healthy']:continue
                for k in m['engines']:
                    for t in m['tasks']:
                        try:plan(m,w['engines'].get(k),t,{},dict(w,free=w['total']),C['reserveMiB'])
                        except ValueError:continue
                        choices.append([w['id'],k,t])
            models.append(dict(m,installed=installed(m),active=active(m),progress=downloads.get(m['id']),choices=choices,previous=bool(get('previous',m['id']))))
        return dict(magnitude=dict(enabled=enabled, cli=bool(magnitude.cli), error=magnitude.error if enabled else None,
                                   diskMiB=shutil.disk_usage(MODELS).free // 2**20),
                    models=models,workers=ws,jobs=items('job')[:100],assets=items('asset'),flows=flows)
    if op=='submit':
        with lock:
            require(not any(type(v)==int for v in downloads.values()),'Wait for the current download')
            return submit(d['request'])
    if op=='cancel':return cancel(i)
    if op=='asset':return payload(i)
    if op=='discover':return discover(d['repo'])
    with lock:return manage(d)

def payload(i):
    a=get('asset',i)
    require(a,'Missing asset')
    return dict(data=base64.b64encode((ASSETS/a['file']).read_bytes()).decode(),metrics=a['metrics'])

class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*a):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(30)
    def send(self,status,b,mime='application/json'):
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(b)))
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; img-src 'self' blob:; media-src blob:; frame-ancestors 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(b)
    def local_session(self):
        token = getattr(self.server, 'local_session', None)
        if not token or self.server.server_address[0] != '127.0.0.1' or self.client_address[0] != '127.0.0.1':
            return None
        port = self.server.server_port
        suffix = '' if port == 80 else f':{port}'
        host = self.headers.get('Host')
        if host not in ('127.0.0.1' + suffix, 'localhost' + suffix):
            return None
        if any(h.lower() == 'forwarded' or h.lower().startswith('x-forwarded-') for h in self.headers):
            return None
        if self.command == 'POST' and self.headers.get_all('Origin') != ['http://' + host]:
            return None
        return token
    def do_GET(self):
        types = {'/':'text/html; charset=utf-8','/ui.js':'text/javascript','/style.css':'text/css'}
        if self.path not in types:return self.send(404,b'{}')
        content = (ROOT/'redesign'/'dist'/(self.path[1:] or 'index.html')).read_bytes()
        if self.path == '/' and (token := self.local_session()):
            meta = f'<meta name="studio-session" content="{token}">'.encode()
            content = content.replace(b'<head>', b'<head>' + meta, 1)
        self.send(200, content, types[self.path])
    def do_POST(self):
        try:
            self.close_connection=True
            auth=self.headers.get('Authorization','')
            if hmac.compare_digest(auth,'Bearer '+ADMIN):role='admin'
            elif (token := self.local_session()) and hmac.compare_digest(auth, 'Bearer '+token):role='admin'
            elif (KEYS/'inbound').exists() and hmac.compare_digest(auth,'Bearer '+(KEYS/'inbound').read_text().strip()) and len(auth)>=39:role='worker'
            else:
                time.sleep(.25)
                return self.send(401,b'{"error":"Authentication required"}')
            n=int(self.headers.get('Content-Length',0))
            require(self.path=='/api' and 0<n<=65536 and self.headers.get_content_type()=='application/json','Invalid API request')
            body=json.loads(self.rfile.read(n))
            self.close_connection=self.headers.get('Connection','').lower()=='close'
            return self.send(200,json.dumps(api(body,role)).encode())
        except Exception as ex:
            msg=str(ex)[:200] if isinstance(ex,(ValueError,KeyError)) else type(ex).__name__
            self.send(400,json.dumps({'error':msg}).encode())

def serve(server):
    logging.basicConfig(level=logging.INFO)
    # Only the instance holding the data lock and bound port may recover jobs.
    for j in items('job'):
        if j['status'] in ('running','queued'):save('job',dict(j,status='failed',progress='Interrupted by service stop'))
    threading.Thread(target=loop,daemon=True).start()
    try:server.serve_forever()
    finally:
        unload()
        magnitude.shutdown()
