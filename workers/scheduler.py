import platform, os, math
from pathlib import Path
from app.registry import require

def capacity():
    if platform.system() in ('Windows', 'Darwin'):
        import psutil
        memory = psutil.virtual_memory()
        return dict(total=memory.total // 2**20, free=memory.available // 2**20,
                    cpu=os.process_cpu_count() or 1, arch=platform.machine(),
                    accelerator='cpu', gpu=None, vram=None, freeVram=None,
                    load=psutil.getloadavg()[0])
    base=Path('/sys/fs/cgroup')
    def read(k,default):
        try:return int((base/k).read_text())
        except (OSError,ValueError):return default
    mem={l.split(':')[0]:int(l.split()[1])//1024 for l in Path('/proc/meminfo').read_text().splitlines() if l.startswith(('MemAvailable:','MemTotal:'))}
    total=min(mem['MemTotal'],read('memory.max',2**60)//2**20)
    free=min(mem['MemAvailable'],total-read('memory.current',0)//2**20+file_cache(base))
    return dict(total=total,free=free,cpu=len(os.sched_getaffinity(0)),arch=platform.machine(),accelerator='cpu',gpu=None,vram=None,freeVram=None,load=os.getloadavg()[0])

def file_cache(base):
    try:
        stat={k:int(v) for k,v in (x.split() for x in (base/'memory.stat').read_text().splitlines())}
        # Discount only clean, unmapped file pages. MemAvailable is a separate ceiling.
        return max(0,stat['file']-sum(stat.get(k,0) for k in ('shmem','file_mapped','file_dirty','file_writeback')))//2**20
    except (OSError,KeyError):return 0

def plan(m,e,t,p,w,reserve):
    require(e and e.get('healthy'),'Engine unavailable')
    require(t in m['tasks'] and t in e['tasks'],'Unsupported task')
    require(m['hardware']==w['accelerator'] and m['architecture'] in e['architectures'] and m['file'].split('.')[-1] in e['formats'] and m['precision'] in e['precision'],'Hardware, architecture, precision or format mismatch')
    spec=e['tasks'][t]
    require(isinstance(p,dict) and p.keys()<=spec.keys(),'Unknown parameter')
    args={}
    for k,(lo,hi,default) in spec.items():
        v=p.get(k,default)
        require(type(v)==int and lo<=v<=hi,f'{k} must be {lo}–{hi}')
        args[k]=v
    pixels=args.get('width',0)*args.get('height',0)*args.get('frames',1)
    need=math.ceil(m['size']/2**20)+m['runtimeMiB']+math.ceil(args.get('context',0)/8+pixels/1024)
    require(need+reserve<=w['free'],f'Need {need} MiB plus {reserve} MiB reserve')
    return args,need
