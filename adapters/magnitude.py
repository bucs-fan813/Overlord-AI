"""Loopback-only client for a separately managed Magnitude Desktop or CLI."""
import hashlib
import http.client
import json
import socket
import subprocess
import shutil
import os
import threading
import time

from app.registry import require


class Magnitude:
    version = 1
    loaded = None
    port = 10100
    engine = dict(adapter='magnitude', version='API v1',
                  tasks={'language': {'max_tokens': [8, 4096, 1024]}})

    def __init__(self):
        paths = [p for p in os.get_exec_path() if os.path.isabs(p)]
        # Noninteractive WSL launches skip the installer's shell profile changes.
        if os.name == 'posix':
            paths.append(os.path.expanduser('~/.magnitude/bin'))
        self.cli = shutil.which('magnitude', path=os.pathsep.join(paths))
        self.service = None
        self.service_lock = threading.Lock()
        self.lock = threading.Lock()
        self.connection = None
        self.expires = 0
        self.catalog = {}
        self.error = None

    def start_service(self):
        with self.service_lock:
            self.discover(force=True)
            if not self.error:
                return
            require(self.cli, 'Install the Magnitude CLI and restart Studio.')
            if not self.service or self.service.poll() is not None:
                self.service = subprocess.Popen([self.cli, 'serve'], stdin=subprocess.DEVNULL,
                                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            for _ in range(40):
                if self.service.poll() is not None:
                    raise ValueError('Magnitude exited. Run magnitude serve in a terminal for details.')
                time.sleep(.25)
                self.discover(force=True)
                if not self.error:
                    return
            raise ValueError('Magnitude is still starting. Try Connect again shortly.')

    def shutdown(self):
        with self.service_lock:
            if self.service and self.service.poll() is None:
                self.service.terminate()
                try:
                    self.service.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    self.service.kill()
                    self.service.wait()

    def recommendations(self):
        require(self.cli, 'Magnitude CLI unavailable')
        try:
            result = subprocess.run([self.cli, 'models', 'recommend', '--limit', '3'],
                                    stdin=subprocess.DEVNULL, capture_output=True, timeout=30)
        except subprocess.TimeoutExpired as exc:
            raise ValueError('Still assessing hardware. Try again later.') from exc
        require(result.returncode == 0, 'Check hardware recommendations in Magnitude.')
        return result.stdout[:16000].decode('utf-8', 'replace')

    def request(self, route, body=None):
        # No redirects, proxy environment variables or caller-supplied hosts.
        conn = http.client.HTTPConnection('127.0.0.1', self.port, timeout=240 if body else 2)
        try:
            if body:
                self.connection = conn
            conn.request('POST' if body else 'GET', '/inference/v1/' + route,
                         json.dumps(body) if body else None, {'Content-Type': 'application/json'})
            with conn.getresponse() as response:
                require(response.status == 200, f'Magnitude returned HTTP {response.status}. Check the model in Magnitude.')
                raw = response.read(2**20 + 1)
                require(len(raw) <= 2**20, 'Magnitude response too large')
                return json.loads(raw)
        except (OSError, http.client.HTTPException) as exc:
            raise ValueError('Start Magnitude Desktop or magnitude serve on localhost port 10100.') from exc
        finally:
            if body:
                self.connection = None
            conn.close()

    def discover(self, force=False):
        with self.lock:
            if not force and time.monotonic() < self.expires:
                return self.catalog
            models = {}
            try:
                data = self.request('models')
                require(isinstance(data, dict) and isinstance(data.get('data'), list), 'Invalid Magnitude model list')
                for entry in data['data']:
                    name = entry.get('id') if isinstance(entry, dict) else None
                    require(isinstance(name, str) and 0 < len(name) <= 512 and name.isprintable(),
                            'Invalid Magnitude model ID')
                    # Identity of the service entry, never a verified file checksum.
                    digest = hashlib.sha256(('magnitude:' + name).encode()).hexdigest()
                    key = 'magnitude:' + digest
                    label = entry.get('name')
                    if not isinstance(label, str) or not label.strip() or not label.isprintable() or label == name:
                        label = name.rsplit('/', 1)[-1].removesuffix('.gguf') or name
                    models[key] = dict(id=key, name=label.strip(), revision=name, sha256=digest,
                                       tasks=['language'], engines=['magnitude'], active=True,
                                       installed=True, architecture='Magnitude', precision='managed', size=0)
                self.error = None
            except ValueError as exc:
                self.error = str(exc)
                models.clear()
            self.catalog = models
            self.expires = time.monotonic() + 5
            return models

    def stop(self):
        conn = self.connection
        if conn and conn.sock:
            try:
                conn.sock.shutdown(socket.SHUT_RDWR)
            except (AttributeError, OSError):
                pass

    def run(self, engine, model, path, prompt, params, out, progress):
        progress('Loading and generating in Magnitude')
        result = self.request('chat/completions', dict(
            model=model['revision'], messages=[dict(role='user', content=prompt)],
            max_tokens=params['max_tokens'], stream=False))
        try:
            text = result['choices'][0]['message']['content']
        except (KeyError, IndexError, TypeError) as exc:
            raise ValueError('Unexpected Magnitude chat response') from exc
        require(isinstance(text, str) and text.strip(), 'No text from Magnitude. Try increasing max_tokens.')
        progress('Saving Magnitude response')
        out.write_text(text.strip(), encoding='utf-8')
        usage=result.get('usage')
        if not isinstance(usage,dict):usage={}
        return dict(input_tokens=usage.get('prompt_tokens'),output_tokens=usage.get('completion_tokens'))
