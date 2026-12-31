"""Shared build checks for both installers. Run with the project's own Python."""
import argparse
import hashlib
import json
from pathlib import Path
import os
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
UI = ROOT / 'redesign'
STATE = ROOT / '.tools' / 'build.json'


def fingerprint(files):
    digest = hashlib.sha256()
    for path in sorted(files):
        if path.is_file():
            digest.update(path.relative_to(UI).as_posix().encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def reconcile(args):
    try:
        state = json.loads(STATE.read_text())
        if not isinstance(state, dict):
            state = {}
    except (OSError, ValueError):
        state = {}
    npm = 'npm.cmd' if os.name == 'nt' else 'npm'
    deps = fingerprint([UI / 'package.json', UI / 'package-lock.json'])
    sources = fingerprint([*UI.glob('*.*'), *UI.glob('src/**/*'), *UI.glob('legacy/**/*')])
    outputs = [UI / 'dist' / name for name in ('index.html', 'ui.js', 'style.css')]
    vite = UI / 'node_modules' / '.bin' / ('vite.cmd' if os.name == 'nt' else 'vite')
    install = args.repair or state.get('deps') != deps or not vite.is_file()
    build = (install or args.rebuild or state.get('sources') != sources
             or not all(path.is_file() for path in outputs)
             or state.get('outputs') != fingerprint(outputs))
    if install:
        print('Install frontend dependencies', flush=True)
    if build:
        print('Build interface', flush=True)
    else:
        print('Interface is up to date.', flush=True)
    if args.dry_run:
        return
    if install:
        # An interrupted npm ci must never leave the previous build marked valid.
        STATE.unlink(missing_ok=True)
        subprocess.run([npm, 'ci', '--legacy-peer-deps', '--no-audit', '--no-fund'], cwd=UI, check=True)
    if build:
        subprocess.run([npm, 'run', 'build'], cwd=UI, check=True)
        if not all(p.is_file() for p in outputs):
            raise SystemExit('Incomplete frontend build')
        STATE.parent.mkdir(exist_ok=True)
        tmp = STATE.with_suffix('.tmp')
        tmp.write_text(json.dumps(dict(deps=deps, sources=sources, outputs=fingerprint(outputs))))
        tmp.replace(STATE)
    if args.test:
        subprocess.run([npm, 'test'], cwd=UI, check=True)
        subprocess.run([sys.executable, '-m', 'unittest', 'discover', '-s', 'tests', '-v'], cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for flag in ('repair', 'rebuild', 'test', 'dry-run'):
        parser.add_argument('--' + flag, action='store_true')
    reconcile(parser.parse_args())
