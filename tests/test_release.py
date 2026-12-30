"""Isolated HTTP startup and persistence, plus scheduler tests with fixture engines."""
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from urllib import request, error

ROOT = Path(__file__).resolve().parents[1]


class Release(unittest.TestCase):
    def test_http(self):
        with tempfile.TemporaryDirectory() as data:
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                port = sock.getsockname()[1]
            url = f'http://127.0.0.1:{port}'
            env = dict(PATH=os.environ['PATH'], STUDIO_DATA=data, STUDIO_PORT=str(port))

            def call(body, key):
                req = request.Request(url+'/api', json.dumps(body).encode(),
                                      {'Authorization': 'Bearer '+key, 'Content-Type': 'application/json'})
                with request.urlopen(req, timeout=5) as res:
                    return json.load(res)

            for restart in (False, True):
                child = subprocess.Popen([sys.executable, '-m', 'app'], cwd=ROOT, env=env)
                try:
                    for _ in range(100):
                        if child.poll() is not None:
                            self.fail('startup failed')
                        try:
                            with request.urlopen(url, timeout=1) as res:
                                self.assertIn(b'Overwatch Studio', res.read())
                            break
                        except error.URLError:
                            time.sleep(.1)
                    else:
                        self.fail('startup timeout')
                    for path in ('/style.css', '/ui.js'):
                        with request.urlopen(url+path, timeout=3) as res:
                            self.assertTrue(res.read())
                    if not restart:
                        key = Path(data, 'keys/admin').read_text().strip()
                    for invalid in ('', 'invalid'):
                        with self.assertRaises(error.HTTPError) as err:
                            call({'op':'state'}, invalid)
                        self.assertEqual(err.exception.code, 401)
                        err.exception.close()
                    state = call({'op':'state'}, key)
                    self.assertTrue(state['workers'][0]['healthy'])
                    self.assertIn('llama', state['workers'][0]['engines'])
                    if restart:
                        self.assertIn('fixture', [m['id'] for m in state['models']])
                    else:
                        model = dict(next(m for m in state['models'] if m['id']=='qwen'), id='fixture')
                        call(dict(op='register', id='fixture', manifest=model), key)
                        with self.assertRaises(error.HTTPError) as err:
                            call(dict(op='submit', request=dict(task='language', model='qwen', prompt='test')), key)
                        self.assertEqual(err.exception.code, 400)
                        err.exception.close()
                finally:
                    child.terminate()
                    child.wait(timeout=5)

    def test_jobs(self):
        with tempfile.TemporaryDirectory() as data:
            Path(data, 'admin').write_text('a'*40)
            subprocess.run([sys.executable, '-c', """
from app.server import *
class Fixture:
    loaded=None
    def stop(self): pass
    def run(self,e,m,path,prompt,a,out,progress):
        if prompt=='fail': raise ValueError('fixture failure')
        out.write_bytes(b'fixture')
        return {}
for task,model,engine in [('language','qwen','llama'), ('image','turbo','sd')]:
    engines[engine]['healthy']=True
    adapters[engine]=Fixture()
    m=get('model',model)
    m.update(size=len(model),sha256=hashlib.sha256(model.encode()).hexdigest(),runtimeMiB=1)
    save('model',m)
    path(m).write_bytes(model.encode())
    manage(dict(op='activate',id=model))
    for prompt,status in [('cancel','cancelled'),('fail','failed'),('test','done')]:
        j=submit(dict(task=task,model=model,prompt=prompt))
        if prompt=='cancel':cancel(j['id'])
        else:execute(next_job())
        result=get('job',j['id'])
        assert result['status']==status,result
        if status=='done':assert base64.b64decode(payload(result['asset'])['data'])==b'fixture'
state=api(dict(op='state'),'admin')
assert len(state['assets'])==2 and len(state['jobs'])==6
"""], cwd=data, env=dict(PATH=os.environ['PATH'], PYTHONPATH=str(ROOT), STUDIO_KEYS=data),
                           check=True, timeout=20)
