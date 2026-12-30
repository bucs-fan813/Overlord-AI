import json, re, hashlib, shutil, urllib.request
from pathlib import Path

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def validate(m):
    require(type(m['approved']) is bool and (m['parameters'] is None or type(m['parameters']) in (str,int)),'Approval and parameter metadata required')
    require(m['version']==1 and re.fullmatch('[a-z][a-z0-9_-]{0,39}',m['id']), 'Invalid ID or schema version')
    for k in ('name','repo','revision','license','type','architecture','precision','hardware','file'):
        require(isinstance(m[k],str) and 0<len(m[k])<=180, 'Invalid '+k)
    require('parameters' in m and all(isinstance(m[k],list) and m[k] and all(type(x)==str for x in m[k]) for k in ('engines','tasks')), 'Supply tasks, engines and parameter metadata')
    require(m['repo']=='local' or re.fullmatch(r'[\w-]+/[\w.-]+',m['repo']) and re.fullmatch('[a-f0-9]{40}',m['revision']), 'Pin a Hugging Face repository commit')
    require(re.fullmatch(r'[\w.-]+\.(gguf|safetensors)',m['file']) and re.fullmatch('[a-f0-9]{64}',m['sha256']), 'Use a safe basename and SHA-256')
    require(type(m['size'])==int and 0<m['size']<100*2**30 and type(m['runtimeMiB'])==int and m['runtimeMiB']>=512,'Invalid byte size or memory allowance')
    return m

def discover(repo):
    require(re.fullmatch(r'[\w-]+/[\w.-]+',repo),'Expected owner/repository')
    with urllib.request.urlopen('https://huggingface.co/api/models/'+repo+'?blobs=true',timeout=15) as r:
        d=json.loads(r.read(4000000))
    return [dict(repo=repo,revision=d['sha'],license=d.get('cardData',{}).get('license','Review required'),file=x['rfilename'],size=x['size'],sha256=x['lfs']['sha256']) for x in d['siblings'] if '/' not in x['rfilename'] and x['rfilename'].endswith(('.gguf','.safetensors')) and 'lfs' in x][:100]

def fetch(m,path,progress):
    require(m.get('approved') is True,'Administrator manifest approval required')
    require(shutil.disk_usage(path.parent).free>m['size']+3*2**30,'Insufficient disk reserve')
    tmp=path.with_suffix('.part')
    digest=hashlib.sha256()
    n=0
    try:
        src=(Path('import')/m['file']).open('rb') if m['repo']=='local' else urllib.request.urlopen('https://huggingface.co/{repo}/resolve/{revision}/{file}'.format(**m),timeout=60)
        with src,tmp.open('wb') as f:
            while b:=src.read(2**20):
                n+=len(b)
                require(n<=m['size'],'Artifact larger than manifest')
                digest.update(b)
                f.write(b)
                progress(n)
        require(n==m['size'] and digest.hexdigest()==m['sha256'],'Size or SHA-256 mismatch')
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
