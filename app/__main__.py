import os
import secrets
from pathlib import Path

os.umask(0o077)
data = Path(os.getenv('STUDIO_DATA', Path.home() / '.overwatch-studio')).resolve()
data.mkdir(mode=0o700, parents=True, exist_ok=True)
os.chdir(data)
keys = Path(os.getenv('STUDIO_KEYS', 'keys'))
keys.mkdir(mode=0o700, parents=True, exist_ok=True)
try:
    with (keys / 'admin').open('x') as key:
        key.write(secrets.token_urlsafe(36) + '\n')
except FileExistsError:
    pass

from app.server import serve
serve()
