import threading, time, sqlite3, json, uuid
from contextlib import closing

def sql(stmt,*args):
    with closing(sqlite3.connect('studio.db',timeout=15)) as db:
        rows=db.execute(stmt,args).fetchall()
        db.commit()
        return rows

sql('CREATE TABLE IF NOT EXISTS data(kind TEXT,id TEXT,value TEXT,PRIMARY KEY(kind,id))')
lock=threading.RLock()
def get(k,i):
    rows=sql('SELECT value FROM data WHERE kind=? AND id=?',k,i)
    if rows:return json.loads(rows[0][0])
def items(k):
    return [json.loads(x[0]) for x in sql('SELECT value FROM data WHERE kind=? ORDER BY rowid DESC',k)]
def save(k,x):
    sql('INSERT INTO data VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET value=excluded.value',k,x['id'],json.dumps(x))
    return x
def enqueue(request,priority):
    return save('job',dict(id=uuid.uuid4().hex,created=time.time(),request=request,priority=priority,status='queued',progress='waiting'))
def next_job():
    with lock:
        jobs=[x for x in items('job') if x['status']=='queued']
        if jobs:
            j=min(jobs,key=lambda x:(-x['priority'],x['created']))
            j.update(status='running',progress='checking admission',started=time.time())
            return save('job',j)
