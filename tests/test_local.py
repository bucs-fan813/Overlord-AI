import json,unittest,tempfile,pathlib,hashlib,os,subprocess,sys
from unittest.mock import patch
from app.registry import validate,fetch
from workers.scheduler import plan
from adapters.native import ADAPTERS
root=pathlib.Path(__file__).resolve().parents[1]
def read(name):return json.loads((root/name).read_text())
m=read('models/registry.json')[0]
e=dict(read('config/platform.json')['engines']['llama'],healthy=True)
class Test(unittest.TestCase):
    def test_admission(self):
        w=dict(free=8100,accelerator='cpu')
        self.assertEqual(plan(m,e,'language',{},w,1024)[0]['context'],4096)
        for p in [dict(seed=-1),dict(context=8192),dict(untrusted='arg'),dict(seed=True)]:
            with self.assertRaises(ValueError):plan(m,e,'language',p,w,1024)
        with self.assertRaises(ValueError):plan(m,e,'language',{},dict(w,free=4000),1024)
    def test_manifest(self):
        for model in read('models/registry.json'):validate(model)
        for x in [dict(file='../bad.gguf'),dict(revision='main'),dict(id='../../')]:
            with self.assertRaises(ValueError):validate(dict(m,**x))
    def test_fetch(self):
        import io
        with tempfile.TemporaryDirectory() as tmp:
            p=pathlib.Path(tmp)/'fixture'
            with patch('urllib.request.urlopen',return_value=io.BytesIO(b'bad')):
                with self.assertRaises(ValueError):fetch(dict(m,size=3),p,lambda n:None)
            self.assertFalse(p.exists())
    def test_contract(self):
        for a in ADAPTERS.values():
            self.assertEqual(a.version,1)
            for name in ('health','run','stop','rss'):self.assertTrue(callable(getattr(a,name)))
    def test_lifecycle(self):
        with tempfile.TemporaryDirectory() as tmp:
            pathlib.Path(tmp,'admin').write_text('a'*40)
            subprocess.run([sys.executable,'-c',"""
from app.server import *
m=get('model','qwen')
new=dict(m,id='test',name='fixture')
manage(dict(op='register',id='test',manifest=new))
manage(dict(op='register',id='test',manifest=dict(new,name='replacement'),confirm='test'))
manage(dict(op='rollback',id='test',confirm='test'))
assert get('model','test')==new
enqueue([],0)
enqueue([],4)
assert next_job()['priority']==4
assert next_job()['priority']==0
"""],cwd=tmp,env=dict(os.environ,PYTHONPATH=str(root),STUDIO_KEYS=tmp),check=True)
