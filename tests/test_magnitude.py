"""Use an ephemeral loopback API and an isolated Studio data directory."""
import os
from pathlib import Path
import subprocess
import sys
import unittest

from tests.process_support import worker_directory
from tests.test_release import ROOT


class MagnitudeIntegration(unittest.TestCase):
    def test_local_chat(self):
        with worker_directory() as data:
            Path(data, 'admin').write_text('a' * 40)
            subprocess.run([sys.executable, '-c', FIXTURE], cwd=data, timeout=20,
                           env=dict(os.environ, PYTHONPATH=str(ROOT), STUDIO_KEYS=data),
                           check=True)


FIXTURE = """
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from app.server import *

class Handler(BaseHTTPRequestHandler):
    def reply(self, body):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def do_GET(self):
        assert self.path == '/inference/v1/models'
        self.reply({'data':[{'id':'org/Model:Q4','name':'Friendly Model (Q4)'}]})

    def do_POST(self):
        assert self.path == '/inference/v1/chat/completions'
        assert not self.headers.get('Authorization')
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        assert body['model'] == 'org/Model:Q4'
        assert body['messages'] == [{'role':'user','content':'Hello'}]
        self.reply({'choices':[{'message':{'content':'Hello back'}}]})

with ThreadingHTTPServer(('127.0.0.1',0), Handler) as server:
    magnitude.port = server.server_port
    threading.Thread(target=server.serve_forever, daemon=True).start()
    assert not api(dict(op='state'),'admin')['magnitude']['enabled']
    api(dict(op='magnitude',enabled=True),'admin')
    state = api(dict(op='state'),'admin')
    m = state['models'][0]
    assert m['name']=='Friendly Model (Q4)'
    assert m['choices'] == [[C['worker'],'magnitude','language']]
    assert m['sha256'] in state['workers'][0]['available']
    assert 'magnitude' not in api(dict(op='advertise'),'worker')['engines']
    auto = prepare(dict(task='language',prompt='Hello'))
    assert auto['model']==m['id'] and auto['worker']==C['worker']
    assert auto['digest']==m['sha256']
    r = dict(task='language',model=m['id'],prompt='Hello')
    for bad in [dict(task='image'),dict(worker='remote'),dict(params={'max_tokens':True})]:
        try: submit(dict(r,**bad))
        except ValueError: pass
        else: raise AssertionError(bad)
    j = submit(r)
    execute(next_job())
    result = get('job',j['id'])
    assert result['status']=='done', result
    asset = get('asset',result['asset'])
    assert asset['engine']=='magnitude'
    assert (ASSETS/asset['file']).read_text()=='Hello back'
    server.shutdown()
assert not magnitude.discover(force=True)
assert magnitude.error
api(dict(op='magnitude',enabled=False),'admin')
assert not magnitude_models()
try: select(auto)
except ValueError: pass
else: raise AssertionError('Pinned request rerouted after disconnect')
assert get('model','qwen')
"""


class MagnitudeCLI(unittest.TestCase):
    @unittest.skipUnless(os.name == 'posix', 'Unix CLI layout')
    def test_noninteractive_cli_path(self):
        from unittest.mock import patch
        from adapters.magnitude import Magnitude
        with worker_directory() as home, patch.dict(os.environ, HOME=home, PATH='/missing'):
            cli = Path(home, '.magnitude', 'bin', 'magnitude')
            cli.parent.mkdir(parents=True)
            cli.touch()
            self.assertIsNone(Magnitude().cli)
            cli.chmod(0o700)
            self.assertEqual(Magnitude().cli, str(cli))

    def test_service_and_recommendations(self):
        from unittest.mock import patch
        from adapters.magnitude import Magnitude
        adapter = Magnitude()
        adapter.cli = '/fixture/magnitude'
        with patch.object(adapter, 'discover') as probe, patch('subprocess.Popen') as start, patch('time.sleep'):
            adapter.error = 'offline'
            def check(force):
                if start.called:
                    adapter.error = None
            probe.side_effect = check
            start.return_value.poll.return_value = None
            adapter.start_service()
            adapter.start_service()
            self.assertEqual(start.call_count, 1)
            self.assertEqual(start.call_args.args[0], [adapter.cli, 'serve'])
            adapter.shutdown()
            start.return_value.terminate.assert_called_once()
        with patch('subprocess.run') as run:
            run.return_value.returncode = 0
            run.return_value.stdout = b'Model recommendation'
            self.assertEqual(adapter.recommendations(), 'Model recommendation')
            self.assertEqual(run.call_args.args[0], [adapter.cli, 'models', 'recommend', '--limit', '3'])
