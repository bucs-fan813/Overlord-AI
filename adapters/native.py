import sys, secrets, re, json, subprocess, time, os, urllib.request, tempfile, signal
from pathlib import Path
from app.registry import require

class Native:
    version=1
    proc=None
    loaded=None
    def __init__(self,cfg):
        self.cfg=cfg
    def health(self,e):
        try:
            r=subprocess.run([e['binary'],'--help'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=8)
            return r.returncode==0
        except (OSError,subprocess.TimeoutExpired):return False
    def stop(self):
        p=self.proc
        if p and p.poll() is None:
            try:
                if os.name == 'nt':
                    p.terminate()
                else:
                    os.killpg(p.pid,signal.SIGTERM)
            except ProcessLookupError:pass
            try:p.wait(timeout=3)
            except subprocess.TimeoutExpired:p.kill();p.wait()
        self.loaded=None
        self.proc=None
    def start(self,e,argv):
        self.stop()
        self.log=tempfile.TemporaryFile()
        self.proc=subprocess.Popen([e['binary'],*map(str,argv)],stdin=subprocess.DEVNULL,stdout=self.log,stderr=subprocess.STDOUT,start_new_session=os.name != "nt")
    def rss(self):
        if sys.platform in ('win32', 'darwin'):
            import psutil
            try:
                memory = psutil.Process(self.proc.pid).memory_info()
                return getattr(memory, 'peak_wset', memory.rss) / 2**20
            except (psutil.Error, AttributeError):
                return 0
        try:
            return int(next(x.split()[1] for x in Path(f'/proc/{self.proc.pid}/status').read_text().splitlines() if x.startswith('VmHWM:')))/1024
        except (OSError,StopIteration,AttributeError):return 0

class Chat(Native):
    def run(self,e,m,path,prompt,a,out,progress):
        start=time.monotonic()
        base='http://127.0.0.1:'+str(e['port'])
        warm=self.loaded==m['sha256'] and self.proc.poll() is None
        if not warm:
            self.key=secrets.token_urlsafe(32)
            with tempfile.NamedTemporaryFile(mode='w', delete_on_close=False) as keyfile:
                keyfile.write(self.key+'\n')
                keyfile.flush()
                self.start(e,['--api-key-file',keyfile.name,'-m',path,'-c',a['context'],'-t',self.cfg['threads'],'-np',1,'-ngl',0,'--host','127.0.0.1','--port',e['port'],'--jinja'])
                for _ in range(600):
                    require(self.proc and self.proc.poll() is None,'Language engine exited while loading')
                    try:
                        with urllib.request.urlopen(base+'/health',timeout=1):break
                    except OSError:time.sleep(.2)
                else:raise ValueError('Model loading timeout')
            self.loaded=m['sha256']
        loaded=time.monotonic()
        body=dict(messages=[dict(role='user',content=prompt+' /no_think')],max_tokens=a['max_tokens'],temperature=0,seed=a['seed'],stream=True,chat_template_kwargs={'enable_thinking':False})
        if a['json']:body['response_format']={'type':'json_object'}
        req=urllib.request.Request(base+'/v1/chat/completions',json.dumps(body).encode(),{'Content-Type':'application/json','Authorization':'Bearer '+self.key})
        chunks=[];first=None;timings={}
        progress('generating')
        with urllib.request.urlopen(req,timeout=240) as s:
            for line in s:
                if not line.startswith(b'data: ') or b'[DONE]' in line:continue
                d=json.loads(line[6:])
                timings=d.get('timings',timings)
                for choice in d.get('choices',[]):
                    if token:=choice['delta'].get('content'):
                        first=first or time.monotonic()
                        chunks.append(token)
                        if len(chunks)%8==0:progress(f'{len(chunks)} chunks')
        result=''.join(chunks).strip()
        require(result,'Empty engine output')
        if a['json']:require(isinstance(json.loads(result),dict),'Expected JSON object')
        out.write_text(result,encoding='utf-8')
        return dict(load_s=loaded-start,warm=warm,ttft_s=first-start,prompt_tps=timings.get('prompt_per_second'),generation_tps=timings.get('predicted_per_second'),rssMiB=self.rss(),input_tokens=timings.get('prompt_n'),output_tokens=timings.get('predicted_n'))

class Diffusion(Native):
    def run(self,e,m,path,prompt,a,out,progress):
        self.start(e,['--mmap','--vae-tiling','-m',path,'-p',prompt,'-o',out,'-W',a['width'],'-H',a['height'],'--steps',a['steps'],'--cfg-scale',a['guidance'],'--seed',a['seed'],'--sampling-method','euler_a','-t',self.cfg['threads']])
        peak=0
        progress('loading and sampling')
        while self.proc and self.proc.poll() is None:
            peak=max(peak,self.rss())
            if int(time.monotonic())%10==0 and not getattr(self,'reported',False):
                progress(f'Sampling · {peak:.0f} MiB peak')
                self.reported=True
            if int(time.monotonic())%10:self.reported=False
            time.sleep(.1)
        self.log.seek(0)
        log=self.log.read(1000000).decode('utf8','replace')
        timings=re.findall(r'load model[^\n]*?([0-9]+\.[0-9]+)s',log,re.I)
        if not self.proc or self.proc.returncode:
            print('SD exit',self.proc and self.proc.returncode,'peak MiB',peak,flush=True)
        require(self.proc and self.proc.returncode==0 and out.exists() and out.read_bytes()[:8]==b'\x89PNG\r\n\x1a\n','Image engine failed or produced no PNG')
        return dict(peakMiB=peak,load_s=float(timings[0]) if timings else None)

ADAPTERS={'chat':Chat,'diffusion':Diffusion}
