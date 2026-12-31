"""Two ephemeral loopback controllers. The adapter is a test fixture only."""
import unittest,subprocess,sys,os,json,socket,urllib.request,time,hashlib
from pathlib import Path
from tests.process_support import worker_directory
ROOT=Path(__file__).resolve().parents[1]
code="""
from app.server import *
class Fake:
    loaded=None
    def stop(self):pass
    def run(self,e,m,path,prompt,a,out,progress):
        progress('fixture')
        out.write_text('fixture')
        return {'fixture':True}
C.update(worker='peer')
sql("delete from data where kind='worker'")
save('worker',dict(id='peer',endpoint='local',name='test',enabled=True))
adapters['llama']=Fake()
engines['llama']['healthy']=True
m=get('model','qwen')
m.update(size=1,sha256=hashlib.sha256(b'x').hexdigest(),runtimeMiB=512)
save('model',m)
path(m).write_bytes(b'x')
manage(dict(op='activate',id='qwen'))
threading.Thread(target=loop,daemon=True).start()
ThreadingHTTPServer(('127.0.0.1',int(os.environ['TEST_PORT'])),Handler).serve_forever()
"""

class Peer(unittest.TestCase):
    def test_peer(self):
        with worker_directory() as tmp:
            import secrets
            key=secrets.token_urlsafe(32)
            for f in ('admin','inbound','worker-peer'):
                Path(tmp,f).write_text(secrets.token_urlsafe(32) if f=='admin' else key)
            with socket.socket() as s:
                s.bind(('127.0.0.1',0))
                port=s.getsockname()[1]
            env=dict(os.environ,PYTHONPATH=str(ROOT),STUDIO_KEYS=tmp,TEST_PORT=str(port))
            p=subprocess.Popen([sys.executable,'-c',code],cwd=tmp,env=env)
            try:
                for i in range(60):
                    try:
                        with socket.create_connection(('127.0.0.1',port),timeout=.2):break
                    except OSError:time.sleep(.05)
                with worker_directory() as other:
                    subprocess.run([sys.executable,'-c',"""
from app.server import *
m=get('model','qwen')
m.update(size=1,sha256=hashlib.sha256(b'x').hexdigest(),runtimeMiB=512)
save('model',m)
w=manage(dict(op='worker',id='peer',enabled=True,endpoint='http://127.0.0.1:'+os.environ['TEST_PORT']))
try:remote(w,dict(op='remove',id='qwen'))
except urllib.error.HTTPError:pass
else:raise AssertionError('Worker was allowed to manage models')
j=submit(dict(task='language',model='qwen',prompt='fixture'))
execute(next_job())
result=get('job',j['id'])
assert result['status']=='done',result
assert result['worker']=='peer'
assert get('asset',result['asset'])['metrics']['fixture']
"""],cwd=other,env=env,timeout=15,check=True)
            finally:
                p.terminate()
                p.wait(timeout=4)
