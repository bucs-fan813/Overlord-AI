import os
import sys
import time
import unittest
from adapters.native import Native
from workers.scheduler import capacity


class PlatformTests(unittest.TestCase):
    def test_capacity(self):
        values = capacity()
        self.assertGreater(values['cpu'], 0)
        self.assertGreater(values['total'], 0)
        self.assertLessEqual(values['free'], values['total'])

    def test_native_stop(self):
        engine = Native({})
        # Use the interpreter directly so Windows doesn't spawn a venv redirector.
        binary = sys._base_executable if os.name == 'nt' else sys.executable
        engine.start({'binary': binary}, ['-c', 'import time; time.sleep(20)'])
        proc = engine.proc
        try:
            for _ in range(50):
                if engine.rss() > 0:
                    break
                time.sleep(.02)
            self.assertGreater(engine.rss(), 0)
            self.assertIsNone(proc.poll())
        finally:
            engine.stop()
            engine.log.close()
        self.assertIsNotNone(proc.poll())
