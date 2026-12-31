"""Isolated working directories for tests that launch child processes."""
from contextlib import contextmanager
import shutil
import tempfile
import time


@contextmanager
def worker_directory():
    # Windows can briefly retain the worker's current directory after exit.
    tmp = tempfile.mkdtemp()
    try:
        yield tmp
    finally:
        for attempt in range(20):
            try:
                shutil.rmtree(tmp)
                break
            except PermissionError as exc:
                if getattr(exc, 'winerror', None) not in (5, 32) or attempt == 19:
                    raise
                time.sleep(.05)
