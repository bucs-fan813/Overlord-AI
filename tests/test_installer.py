import argparse
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from scripts import reconcile


class BuildChecks(unittest.TestCase):
    @patch('builtins.print')
    def test_retry_repair_and_preview(self, _print):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            ui = base / 'redesign'
            state = base / '.tools/build.json'
            for name in ('package.json', 'package-lock.json', 'src/ui.ts', 'dist/index.html',
                         'dist/ui.js', 'dist/style.css', 'node_modules/.bin/vite', 'node_modules/.bin/vite.cmd'):
                path = ui / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text('test')

            with patch.multiple(reconcile, UI=ui, STATE=state), patch.object(reconcile.subprocess, 'run') as run:
                def check(**flags):
                    run.reset_mock()
                    opts = dict(dry_run=False, test=False, rebuild=False, repair=False)
                    reconcile.reconcile(argparse.Namespace(**(opts | flags)))
                    return [call.args[0][1] for call in run.call_args_list]

                self.assertEqual(check(dry_run=True), [])
                self.assertFalse(state.exists())
                self.assertEqual(check(), ['ci', 'run'])
                self.assertEqual(check(), [])
                self.assertEqual(check(rebuild=True), ['run'])
                (ui / 'src/ui.ts').write_text('edit')
                self.assertEqual(check(), ['run'])
                (ui / 'dist/ui.js').write_text('damaged')
                self.assertEqual(check(), ['run'])
                self.assertEqual(check(repair=True), ['ci', 'run'])
                run.side_effect = RuntimeError('interrupted')
                with self.assertRaises(RuntimeError):
                    check(repair=True)
                self.assertFalse(state.exists())
                run.side_effect = None
                self.assertEqual(check(), ['ci', 'run'])
