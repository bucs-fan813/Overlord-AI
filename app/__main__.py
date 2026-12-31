"""Reserve the data directory and listening socket before importing database code."""
import errno
import json
import os
from pathlib import Path
import secrets
import socket
from http.server import ThreadingHTTPServer


class StudioServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR allows another server to hijack an active address.
    allow_reuse_address = os.name != 'nt'

    def server_bind(self):
        if os.name == 'nt':
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def reserve(lock, address):
    # Byte zero is locked on Windows. Metadata starts at byte one on all hosts.
    try:
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as exc:
        if exc.errno not in (errno.EAGAIN, errno.EACCES):
            raise
        lock.seek(1)
        if lock.read() == json.dumps(address).encode():
            print(f'Studio already running at http://{address[0]}:{address[1]}/')
            return False
        raise SystemExit('This data directory is in use by another Studio instance.')
    lock.truncate(0)
    return True


def main():
    os.umask(0o077)
    data = Path(os.getenv('STUDIO_DATA', Path.home() / '.overwatch-studio')).resolve()
    data.mkdir(mode=0o700, parents=True, exist_ok=True)
    os.chdir(data)
    config = Path(os.environ.get('STUDIO_CONFIG', Path(__file__).resolve().parents[1] / 'config/platform.json'))
    address = (os.getenv('STUDIO_BIND', '127.0.0.1'),
               int(os.getenv('STUDIO_PORT', json.loads(config.read_text())['port'])))
    with Path('.studio.lock').open('a+b') as lock:
        lock.seek(0)
        if not reserve(lock, address):
            return
        try:
            server = StudioServer(address, None)
        except OSError as exc:
            raise SystemExit(f'Cannot listen on {address[0]}:{address[1]}: {exc}') from exc
        with server:
            keys = Path(os.getenv('STUDIO_KEYS', 'keys'))
            keys.mkdir(mode=0o700, parents=True, exist_ok=True)
            try:
                with (keys / 'admin').open('x') as key:
                    key.write(secrets.token_urlsafe(36) + '\n')
            except FileExistsError:
                pass
            from app.server import Handler, serve
            server.RequestHandlerClass = Handler
            lock.write(b' ' + json.dumps(address).encode())
            lock.flush()
            serve(server)


if __name__ == '__main__':
    main()
