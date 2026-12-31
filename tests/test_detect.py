"""Shared synthetic assessments for the two standalone installer entry points."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def fixture(count=1, total=5, host=0, disk=0, speed=30, complete=True, duplicate=False):
    rows = []
    for i in range(count):
        ident = f'model-{i}'
        sample = dict(contextTokens=25000, estimatedTokensPerSecond=speed)
        placement = dict(hostBytes=host, diskBytes=disk, lookupDiskBytes=100)
        residency = dict(_tag='Streamed' if host or disk else 'Resident',
                         performance=dict(samples=[sample]))
        assessment = dict(_tag='Fits', placement=placement, residency=residency)
        model = dict(modelId=ident, storageBytes=100, servingState=dict(assessment=assessment))
        rows.append(dict(base='same' if duplicate else ident, rungs=[ident], model=model))
    progress = dict(totalModels=total, settledModels=total, complete=complete)
    return dict(hardware=dict(hardware=dict(totalSystemMemoryBytes=32*2**30,
                                            modelStorage=dict(freeBytes=256*10**9))),
                listing=dict(preparation=dict(assessment=progress), models=[]),
                recommendations=dict(models=rows))


CASES = [
    (fixture(count=0), '0.00'),
    (fixture(), '1.40'), (fixture(host=1), '1.28'), (fixture(disk=1), '1.14'),
    (fixture(speed=10), '1.30'), (fixture(count=2), '1.80'),
    (fixture(count=2, duplicate=True), '1.40'), (fixture(total=1), '10.00'),
]


class Detection(unittest.TestCase):
    def test_catalog_parity(self):
        def catalog(path):
            return [line for line in (ROOT/path).read_text(encoding='utf8').splitlines()
                    if len(line.split()) == 4 and all(x.isdigit() for x in line.split()[1:])]
        self.assertEqual(len(catalog('install.sh')), 15)
        self.assertEqual(catalog('install.sh'), catalog('install.ps1'))

    @unittest.skipUnless(os.name == 'posix' and shutil.which('bash'), 'Bash installer')
    def test_offline(self):
        # A deterministic home volume and memory size, with no CLI or Python.
        with tempfile.TemporaryDirectory() as folder:
            Path(folder,'awk').symlink_to(shutil.which('awk'))
            script = """
source ./install.sh
uname() { echo Darwin; }
sysctl() { echo 34359738368; }
df() { echo "home 0 0 250000000"; }
main --start --detect
sysctl() { echo 1073741824; }
main --detect
df() { return 1; }
main --detect
"""
            run = subprocess.run([shutil.which('bash'),'-c',script], cwd=ROOT, text=True,
                                 env=dict(HOME=folder, PATH=folder), capture_output=True, check=True)
            self.assertEqual([line.split('⭐ ')[1] for line in run.stdout.splitlines()],
                             ['3.94 (Estimated)', '0.00 (Estimated)', '0.00 (Error)'])

    @unittest.skipUnless(os.name == 'posix' and shutil.which('bash'), 'Bash installer')
    def test_bash(self):
        with tempfile.TemporaryDirectory() as folder:
            cli = Path(folder, 'magnitude')
            cli.write_text("""#!/usr/bin/env python3
import os, sys, json
key = 'hardware' if sys.argv[1]=='hardware' else 'listing' if sys.argv[2]=='list' else 'recommendations'
print(json.dumps(json.loads(os.environ['FIXTURE'])[key]))
""")
            cli.chmod(0o700)
            for data, score in CASES:
                env = dict(os.environ, PATH=folder+os.pathsep+os.environ['PATH'], FIXTURE=json.dumps(data))
                run = subprocess.run(['bash', '-s', '--', '--invalid', '--detect', '--start'],
                                     input=(ROOT/'install.sh').read_text(), env=env, text=True,
                                     capture_output=True, check=True, timeout=15)
                self.assertEqual(run.stdout.strip(), f'🧠 32 GB memory // 💾 256 GB free disk // ⭐ {score} (Verified)')

    @unittest.skipUnless(os.name == 'nt', 'PowerShell installer')
    def test_powershell(self):
        script = """
$ErrorActionPreference = 'Stop'
Get-Content -Raw .\\install.ps1 | Invoke-Expression
function Get-Command { [pscustomobject]@{ Source='Test-Magnitude' } }
function Test-Magnitude {
    $global:LASTEXITCODE=0
    $key = if ($args[0] -eq 'hardware') {'hardware'} elseif ($args[1] -eq 'list') {'listing'} else {'recommendations'}
    $data.$key | ConvertTo-Json -Depth 20 -Compress
}
foreach ($case in ($env:FIXTURE | ConvertFrom-Json)) {
    $data = $case[0]
    $result = Install-Overlord --invalid --detect --start
    if ($result -notlike "* 32 GB memory // * 256 GB free disk // * $($case[1]) (Verified)") { throw "Unexpected $result" }
}
function Get-Command { throw 'Missing CLI' }
function Get-CimInstance { [pscustomobject]@{Capacity=1GB} }
$result = Install-Overlord --detect
if ($result -notlike '* 0.00 (Estimated)') { throw "Unexpected $result" }
"""
        subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command', script],
                       cwd=ROOT, env=dict(os.environ, FIXTURE=json.dumps(CASES)), check=True, timeout=30)
