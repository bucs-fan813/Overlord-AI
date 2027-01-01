"""Local, versioned run history. Never store prompts, outputs, endpoints or secrets."""
import json
import math
import os
import platform
import shutil
import time
import logging
from pathlib import Path
from collections import Counter
from app.jobs import sql, items

VERSION = 1
METRICS = ('total_s', 'load_s', 'ttft_s', 'prompt_tps', 'generation_tps',
           'input_tokens', 'output_tokens', 'bytes', 'warm', 'peakMiB', 'rssMiB')
STAGES = ('admission', 'loading', 'generating', 'saving', 'remote waiting')
TERMINAL = ('done', 'failed', 'cancelled', 'interrupted')

def safe(fn, *args):
    try:
        return fn(*args)
    except Exception:
        logging.warning('Telemetry operation failed: %s', fn.__name__)
        return None

def init():
    sql('CREATE TABLE IF NOT EXISTS telemetry_runs (id TEXT PRIMARY KEY, job TEXT NOT NULL, created REAL NOT NULL, value TEXT NOT NULL)')
    sql('CREATE INDEX IF NOT EXISTS telemetry_job ON telemetry_runs(job)')
    sql('CREATE INDEX IF NOT EXISTS telemetry_created ON telemetry_runs(created)')

def finite(v):
    return type(v) in (int, float) and math.isfinite(v) and v >= 0

def clean_metrics(metrics):
    if not isinstance(metrics, dict):
        return {}
    return {k: v for k, v in metrics.items() if k in METRICS and
            (finite(v) or k == 'warm' and type(v) is bool)}

def persist(run):
    sql('INSERT INTO telemetry_runs VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value',
        run['id'], run['job'], run['created'], json.dumps(run, allow_nan=False))

def all_runs(job=None):
    rows = sql('SELECT value FROM telemetry_runs WHERE job=? ORDER BY created,id', job) if job is not None else sql('SELECT value FROM telemetry_runs ORDER BY created DESC,id')
    return [json.loads(row[0]) for row in rows]

def make_run(job, request, step, started=None):
    return dict(schema=VERSION, id=f"{job['id']}:{step}", job=job['id'], step=step,
                created=job['created'], started=started, ended=None, status='running' if started is not None else 'queued',
                task=request.get('task'), model=request.get('model'), digest=request.get('digest'),
                revision=None, engine=None, worker=None, version=None, metrics={}, resource={}, events=[],
                queue_s=max(0, started-job['created']) if started is not None and step == 0 else None,
                elapsed_s=None, failure=None, legacy=False)

def stage(run, name):
    if name not in STAGES or run['events'] and run['events'][-1]['stage'] == name:
        return
    run['events'] = (run['events'] + [dict(stage=name, at=time.time())])[-24:]
    persist(run)

def finish(run, status, elapsed=None, metrics=None, failure=None):
    run.update(status=status, ended=time.time(), elapsed_s=elapsed, metrics=clean_metrics(metrics),
               failure=failure)
    persist(run)

def migrate():
    """Idempotent import of historical assets. Historical timing is not reconstructed."""
    jobs = {j['id']: j for j in items('job')}
    existing = all_runs()
    known = {r['job'] for r in existing if not r.get('legacy')}
    existing_ids = {r['id'] for r in existing}
    asset_jobs = set()
    for a in items('asset'):
        jid = a['job']
        asset_jobs.add(jid)
        rid = 'legacy:' + a['id']
        if jid in known or rid in existing_ids:
            continue
        j = jobs.get(jid, dict(id=jid, created=a['created']))
        r = make_run(j, a.get('request', {}), None)
        r.update(id=rid, ended=a['created'], status='done', legacy=True, asset=a['id'],
                 revision=a.get('revision'), worker=a.get('worker'), engine=a.get('engine'),
                 version=a.get('version'), metrics=clean_metrics(a.get('metrics')))
        persist(r)
    for jid, j in jobs.items():
        rid = 'legacy-job:' + jid
        if jid in known or jid in asset_jobs or rid in existing_ids or j['status'] not in TERMINAL:
            continue
        r = make_run(j, (j.get('request') or [{}])[0], None)
        r.update(id=rid, status=j['status'], legacy=True)
        persist(r)

def recover():
    for run in all_runs():
        if run['status'] in ('running', 'queued'):
            run.update(status='interrupted', failure='SERVICE_STOP')
            persist(run)

def _cpu():
    """Counter and scope; never call load average a percentage."""
    if platform.system() == 'Linux':
        try:
            rel = next(line.split(':', 2)[2] for line in Path('/proc/self/cgroup').read_text().splitlines() if line.startswith('0::'))
            path = Path('/sys/fs/cgroup') / rel.lstrip('/')
            usage = dict(line.split() for line in (path/'cpu.stat').read_text().splitlines())
            quota, period = (path/'cpu.max').read_text().split()
            cores = float(len(os.sched_getaffinity(0)))
            if quota != 'max':
                cores = min(cores, float(quota)/float(period))
            if cores > 0:
                return ('cgroup', int(usage['usage_usec'])/1e6, time.monotonic(), cores)
        except (OSError, ValueError, KeyError, StopIteration):
            pass
        try:
            ticks = [int(x) for x in Path('/proc/stat').read_text().splitlines()[0].split()[1:9]]
            return ('host', sum(ticks)-ticks[3]-ticks[4], sum(ticks), 1)
        except (OSError, ValueError, IndexError):
            return None
    try:
        import psutil
        t = psutil.cpu_times()
        total = sum(t._asdict().values())
        idle = t.idle + getattr(t, 'iowait', 0)
        return ('host', total-idle, total, 1)
    except (ImportError, OSError):
        return None

def sample(previous, capacity, storage):
    """Point-in-time local worker data, with explicit CPU measurement scope."""
    now = _cpu()
    cpu = None
    if now and previous and now[0] == previous[0] and now[3] == previous[3]:
        denominator = (now[2]-previous[2])*now[3]
        if denominator > 0 and now[1] >= previous[1]:
            cpu = min(100, round(100*(now[1]-previous[1])/denominator, 1))
    cap = capacity()
    total, free = cap.get('total'), cap.get('free')
    memory = round(100*max(0,min(total,total-free))/total,1) if finite(total) and finite(free) and total else None
    disk = shutil.disk_usage(storage)
    return now, dict(at=time.time(), cpu_pct=cpu, cpu_scope=now[0] if now else None,
                     ram_pct=memory, ram_total_mib=total, ram_available_mib=free,
                     disk_free_mib=disk.free//2**20, gpu_pct=None, vram_pct=None)

def update_sample(run, reading):
    res = run['resource']
    res['latest'] = reading
    res['samples'] = res.get('samples',0)+1
    for key in ('cpu_pct','ram_pct'):
        v = reading.get(key)
        if finite(v):
            peak = 'peak_'+key
            res[peak] = max(v, res.get(peak,0))
            count = 'sustained_'+key
            threshold = 95 if key == 'cpu_pct' else 90
            res[count] = res.get(count,0)+1 if v >= threshold else 0
            if res[count] >= 3:
                res['pressure_'+key] = True
    persist(run)

def warnings(run):
    result = []
    m, r = run.get('metrics',{}), run.get('resource',{})
    if finite(m.get('generation_tps')) and m['generation_tps'] < 1:
        result.append('LOW_GENERATION_TPS')
    if r.get('pressure_cpu_pct'):
        result.append('POSSIBLE_CPU_PRESSURE')
    if r.get('pressure_ram_pct'):
        result.append('POSSIBLE_MEMORY_PRESSURE')
    if run.get('failure'):
        result.append(run['failure'])
    return result

def public(run):
    return dict(run, warnings=warnings(run))

def summary(since=0):
    groups = {}
    jobs = Counter(j['status'] for j in items('job') if j['created'] >= since)
    for r in all_runs():
        if r['created'] < since:
            continue
        key = (r.get('model'), r.get('digest'), r.get('revision'), r.get('engine'))
        g = groups.setdefault(key, dict(model=key[0], digest=key[1], revision=key[2], engine=key[3],
            runs=0, completed=0, failed=0, cancelled=0, interrupted=0, active=0, seconds=0,
            measured_duration=0, input_tokens=0, output_tokens=0, measured_input=0, measured_output=0,
            images=0, tps=[], latencies=[]))
        g['runs'] += 1
        status = {'done':'completed', 'queued':'active', 'running':'active'}.get(r['status'],r['status'])
        if status in g:
            g[status] += 1
        m = r['metrics']
        elapsed = r.get('elapsed_s') if finite(r.get('elapsed_s')) else m.get('total_s')
        if finite(elapsed):
            g['seconds'] += elapsed
            g['measured_duration'] += 1
            g['latencies'].append(elapsed)
        for token, count in [('input_tokens','measured_input'),('output_tokens','measured_output')]:
            if finite(m.get(token)):
                g[token] += m[token]
                g[count] += 1
        if r['status']=='done' and r['task']=='image':
            g['images'] += 1
        if finite(m.get('generation_tps')):
            g['tps'].append(m['generation_tps'])
    for g in groups.values():
        tps, lat = g.pop('tps'), sorted(g.pop('latencies'))
        g.update(avg_tps=sum(tps)/len(tps) if tps else None, measured_tps=len(tps),
                 median_s=(lat[(len(lat)-1)//2]+lat[len(lat)//2])/2 if lat else None,
                 p95_s=lat[math.ceil(.95*len(lat))-1] if lat else None)
    return dict(schema=VERSION, jobs=dict(jobs), models=sorted(groups.values(),key=lambda g:-g['runs']))

def page(since=0, offset=0, limit=50):
    runs = [r for r in all_runs() if r['created'] >= since]
    return dict(runs=[public(r) for r in runs[offset:offset+limit]], total=len(runs))
