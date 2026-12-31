import http.client
from pathlib import Path
import re
import socket
import subprocess
import sys
import time
import unittest
from contextlib import contextmanager

from tests.process_support import worker_directory
from tests.test_release import CHILD_ENV, ROOT


class LocalSession(unittest.TestCase):
    def test_loopback_only(self):
        with worker_directory() as data:
            p = subprocess.run([sys.executable, '-m', 'app', '--no-login'], cwd=ROOT,
                env=dict(CHILD_ENV, STUDIO_DATA=data, STUDIO_BIND='0.0.0.0', STUDIO_PORT='0'),
                capture_output=True, timeout=10)
            self.assertNotEqual(p.returncode, 0)
            self.assertIn(b'requires STUDIO_BIND=127.0.0.1', p.stderr)
            self.assertFalse(Path(data, 'studio.db').exists())

    @contextmanager
    def launch(self, data, *args):
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            self.port = sock.getsockname()[1]
        self.host = f'127.0.0.1:{self.port}'
        self.origin = 'http://' + self.host
        proc = subprocess.Popen([sys.executable, '-m', 'app', *args], cwd=ROOT,
            env=dict(CHILD_ENV, STUDIO_DATA=data, STUDIO_PORT=str(self.port)))
        try:
            for _ in range(80):
                self.assertIsNone(proc.poll())
                try:
                    status, page = self.request()
                    break
                except OSError:
                    time.sleep(.05)
            else:
                self.fail('Studio did not start')
            self.assertEqual(status, 200)
            yield page
        finally:
            proc.terminate()
            proc.wait(timeout=5)

    def request(self, token=None, **headers):
        client = http.client.HTTPConnection('127.0.0.1', self.port, timeout=4)
        try:
            if token is None:
                client.request('GET', '/', headers=headers)
            else:
                headers.update({'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
                client.request('POST', '/api', b'{"op":"state"}', headers)
            response = client.getresponse()
            return response.status, response.read()
        finally:
            client.close()

    def test_key_free_launch_and_restore(self):
        with worker_directory() as data:
            key = Path(data, 'keys/admin')
            with self.launch(data, '--no-login') as page:
                admin = key.read_text().strip()
                self.assertNotIn(admin.encode(), page)
                token = re.search(rb'name="studio-session" content="([^"]+)"', page)[1].decode()
                self.assertEqual(self.request(token, Origin=self.origin)[0], 200)
                self.assertEqual(self.request(token)[0], 401)
                self.assertEqual(self.request(token, Origin='https://example.org')[0], 401)
                for headers in [{'Host':'example.org'}, {'X-Forwarded-For':'127.0.0.1'}]:
                    self.assertNotIn(token.encode(), self.request(**headers)[1])
                    self.assertEqual(self.request(token, Origin=self.origin, **headers)[0], 401)
            with self.launch(data) as page:
                self.assertNotIn(b'studio-session', page)
                self.assertEqual(key.read_text().strip(), admin)
                self.assertEqual(self.request(token, Origin=self.origin)[0], 401)
                self.assertEqual(self.request(admin)[0], 200)
