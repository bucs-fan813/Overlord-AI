"""Isolated HTTP startup and persistence, plus scheduler tests with fixture engines."""
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
from tests.process_support import worker_directory
import time
import unittest
from urllib import request, error

ROOT = Path(__file__).resolve().parents[1]


# Windows needs SystemRoot to locate system DLLs. Keep Studio overrides out.
CHILD_ENV = {key: os.environ[key] for key in ('PATH', 'SystemRoot', 'USERPROFILE', 'HOME', 'TEMP', 'TMP')
             if key in os.environ}


class Release(unittest.TestCase):
    def test_http(self):
        with worker_directory() as data:
            with socket.socket() as sock:
                sock.bind(('127.0.0.1', 0))
                port = sock.getsockname()[1]
            url = f'http://127.0.0.1:{port}'
            env = dict(CHILD_ENV, STUDIO_DATA=data, STUDIO_PORT=str(port))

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
                        duplicate = subprocess.run([sys.executable, '-m', 'app'], cwd=ROOT,
                            env=env, capture_output=True, timeout=10)
                        self.assertEqual(duplicate.returncode, 0, duplicate.stderr)
                        self.assertIn(b'already running', duplicate.stdout)
                        other = subprocess.run([sys.executable, '-m', 'app'], cwd=ROOT,
                            env=dict(env, STUDIO_PORT='0'), capture_output=True, timeout=10)
                        self.assertIn(b'in use', other.stderr)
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

    def test_busy_port_preserves_jobs(self):
        with worker_directory() as data, socket.socket() as busy:
            busy.bind(('127.0.0.1', 0))
            busy.listen()
            db = Path(data, 'studio.db')
            with sqlite3.connect(db) as conn:
                conn.execute('CREATE TABLE data(kind TEXT,id TEXT,value TEXT,PRIMARY KEY(kind,id))')
                conn.execute('INSERT INTO data VALUES(?,?,?)', ('job','j','{"id":"j","status":"running"}'))
            conn.close()
            before = db.read_bytes()
            result = subprocess.run([sys.executable, '-m', 'app'], cwd=ROOT,
                env=dict(CHILD_ENV, STUDIO_DATA=data, STUDIO_PORT=str(busy.getsockname()[1])),
                capture_output=True, timeout=10)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b'Cannot listen', result.stderr)
            self.assertEqual(before, db.read_bytes())
            self.assertFalse(Path(data, 'keys/admin').exists())

    def test_jobs(self):
        with worker_directory() as data:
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
j=submit(dict(workflow='enhance',prompt='a lighthouse'))
assert [step['model'] for step in j['request']]==['qwen','turbo']
assert j['request'][0]['worker']==C['worker']
execute(next_job())
result=get('job',j['id'])
assert result['status']=='done', result
assert get('asset',result['asset'])['request']['prompt']=='fixture'
"""], cwd=data, env=dict(CHILD_ENV, PYTHONPATH=str(ROOT), STUDIO_KEYS=data),
                           check=True, timeout=20)
