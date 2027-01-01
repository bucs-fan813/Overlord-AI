import json
import os
import tempfile
import unittest
from pathlib import Path
from app import telemetry
from app.jobs import save

class TelemetryTests(unittest.TestCase):
    def setUp(self):
        self.original=Path.cwd()
        self.temp=tempfile.TemporaryDirectory()
        os.chdir(self.temp.name)
        from app.jobs import sql
        sql('CREATE TABLE IF NOT EXISTS data(kind TEXT,id TEXT,value TEXT,PRIMARY KEY(kind,id))')
        telemetry.init()

    def tearDown(self):
        os.chdir(self.original)
        self.temp.cleanup()

    def test_migration_idempotent_and_missing_values(self):
        save('job',dict(id='a',created=10,status='done',request=[dict(task='language',model='q')]))
        save('asset',dict(id='out',job='a',created=15,request=dict(model='q',task='language',prompt='SECRET'),
                          metrics=dict(total_s=4,generation_tps=None,secret='SECRET')))
        telemetry.migrate()
        telemetry.migrate()
        runs=telemetry.all_runs('a')
        self.assertEqual(len(runs),1)
        self.assertIsNone(runs[0]['started'])
        self.assertNotIn('SECRET',json.dumps(runs))
        g=telemetry.summary()['models'][0]
        self.assertEqual(g['runs'],1)
        self.assertEqual(g['seconds'],4)
        self.assertIsNone(g['avg_tps'])

    def test_steps_retry_and_recovery(self):
        job=dict(id='one',created=10)
        req=dict(task='language',model='q',digest='rev')
        run=telemetry.make_run(job,req,0,11)
        telemetry.persist(run)
        telemetry.stage(run,'loading')
        telemetry.finish(run,'done',2,dict(generation_tps=.5,input_tokens=2,output_tokens=1))
        self.assertIn('LOW_GENERATION_TPS',telemetry.warnings(run))
        second=telemetry.make_run(job,req,1,13)
        telemetry.persist(second)
        telemetry.recover()
        runs=telemetry.all_runs('one')
        self.assertEqual([r['status'] for r in runs],['done','interrupted'])
        self.assertEqual(telemetry.summary()['models'][0]['runs'],2)
        self.assertEqual(telemetry.summary()['models'][0]['measured_tps'],1)
        self.assertEqual(telemetry.page(offset=1,limit=1)['total'],2)

    def test_pressure_requires_sustained_samples(self):
        run=telemetry.make_run(dict(id='p',created=1),dict(task='language',model='q'),0,2)
        for _ in range(2):
            telemetry.update_sample(run,dict(cpu_pct=98,ram_pct=91))
        self.assertEqual(telemetry.warnings(run),[])
        telemetry.update_sample(run,dict(cpu_pct=98,ram_pct=91))
        self.assertIn('POSSIBLE_CPU_PRESSURE',telemetry.warnings(run))
        self.assertIn('POSSIBLE_MEMORY_PRESSURE',telemetry.warnings(run))
        telemetry.update_sample(run,dict(cpu_pct=20,ram_pct=40))
        self.assertEqual(run['resource']['peak_cpu_pct'],98)

if __name__=='__main__':
    unittest.main()
