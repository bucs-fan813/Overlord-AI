import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/studio/EmptyState";
import { Button } from "@/components/ui/button";
import { useModels } from "@/services/queries";
import { getTelemetrySummary, getTelemetryPage } from "@/services/http/http-adapter";
import { RunDetails, value } from "./PerformanceInspector";

const ranges = [{label:"Lifetime",days:0},{label:"7 days",days:7},{label:"30 days",days:30}];

export function LabView() {
  const [days,setDays]=useState(0);
  const [offset,setOffset]=useState(0);
  const [selected,setSelected]=useState<string|null>(null);
  const since=useMemo(()=>days?Date.now()/1000-days*86400:0,[days]);
  const summary=useQuery({queryKey:["telemetry","summary",since],queryFn:()=>getTelemetrySummary(since),refetchInterval:10000,retry:false});
  const page=useQuery({queryKey:["telemetry","page",since,offset],queryFn:()=>getTelemetryPage(since,offset),refetchInterval:10000,retry:false});
  const {data:models=[]}=useModels();
  const names=new Map(models.map(m=>[m.id,m.name]));
  const groups=summary.data?.models??[];
  const jobs=summary.data?.jobs??{};
  const total=Object.values(jobs).reduce((a,b)=>a+b,0);
  const cards=[
    ["Total jobs",summary.data?String(total):"—"],
    ["Completed",summary.data?String(jobs.done??0):"—"],
    ["Failed",summary.data?String(jobs.failed??0):"—"],
    ["Cancelled",summary.data?String(jobs.cancelled??0):"—"],
    ["Measured run time",groups.some(g=>g.measured_duration)?value(groups.reduce((a,g)=>a+g.seconds,0)/3600," h",2):"Unavailable"],
    ["Run records",summary.data?String(groups.reduce((a,g)=>a+g.runs,0)):"—"],
  ];
  const unused=models.filter(m=>m.availability!=="unsupported"&&!groups.some(g=>g.model===m.id));
  function exportMetrics() {
    if(!summary.data)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(summary.data,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=url;a.download="overlord-model-telemetry.json";a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="h-full overflow-y-auto">
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <PageHeader title="Overwatch Lab" description="Persistent local model usage, timing, reliability and run history." actions={
        <Button size="sm" variant="outline" disabled={!summary.data} onClick={exportMetrics}>Export metrics</Button>}/>
      <div className="flex flex-wrap gap-2" aria-label="Time range">
        {ranges.map(r=><Button key={r.days} size="sm" variant={days===r.days?"default":"outline"} onClick={()=>{setDays(r.days);setOffset(0);setSelected(null)}}>{r.label}</Button>)}
      </div>
      {summary.isError?<p role="alert" className="text-sm text-muted-foreground">Local telemetry unavailable. <button className="underline" onClick={()=>void summary.refetch()}>Retry</button></p>:null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {cards.map(([label,v])=><div key={label} className="rounded-xl border bg-surface p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-medium tabular-nums">{v}</p></div>)}
      </div>
      <section className="space-y-3">
        <h2 className="font-display text-lg">Lifetime model analytics</h2>
        <p className="text-xs text-muted-foreground">Model revisions and engines are kept separate. Historical records survive model removal and browser history changes. Unknown values are not counted as zero.</p>
        {groups.length===0 && summary.data?<div className="flex items-center gap-2 rounded-lg border p-4 text-sm text-muted-foreground"><FlaskConical className="size-5"/>No runs in this period.</div>:null}
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted text-xs text-muted-foreground"><tr>{["Model / revision","Runs","Done / failed","Runtime","Tokens in / out","Decode tok/s","Median / p95"].map(h=><th key={h} className="whitespace-nowrap p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y">
              {groups.map((g,i)=><tr key={i} className="align-top">
                <td className="min-w-48 p-3"><p className="font-medium">{names.get(g.model)??g.model??"Unknown model"}</p><p className="break-all text-xs text-muted-foreground">{g.revision??g.digest?.slice(0,12)??"Unknown revision"} · {g.engine??"Unknown engine"}</p></td>
                <td className="p-3 tabular-nums">{g.runs}</td><td className="p-3 tabular-nums">{g.completed} / {g.failed+g.interrupted}</td>
                <td className="whitespace-nowrap p-3 tabular-nums">{g.measured_duration?value(g.seconds," s"):"—"}<p className="text-xs text-muted-foreground">{g.measured_duration}/{g.runs} measured</p></td>
                <td className="whitespace-nowrap p-3 tabular-nums">{g.measured_input?g.input_tokens:"—"} / {g.measured_output?g.output_tokens:"—"}</td>
                <td className="p-3 tabular-nums">{value(g.avg_tps,"",2)}<p className="text-xs text-muted-foreground">{g.measured_tps} measured</p></td>
                <td className="whitespace-nowrap p-3 tabular-nums">{value(g.median_s," s")} / {value(g.p95_s," s")}</td>
              </tr>)}
              {unused.map(m=><tr key={m.id}><td className="p-3">{m.name}<p className="text-xs text-muted-foreground">No runs in selected period</p></td><td colSpan={6} className="p-3 text-muted-foreground">—</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-lg">Historical runs</h2>
        {page.isError?<p className="text-sm text-muted-foreground">Run history unavailable.</p>:null}
        {page.data?.runs.map(r=><div key={r.id} className="rounded-lg border p-3">
          <button type="button" aria-expanded={selected===r.id} onClick={()=>setSelected(selected===r.id?null:r.id)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left text-sm">
            <span className="font-medium">{names.get(r.model)??r.model??"Unknown model"}</span>
            <span className="capitalize text-muted-foreground">{r.status} · {r.task}</span>
            <span className="ml-auto text-xs text-muted-foreground">{new Date(r.created*1000).toLocaleString()} · {value(r.elapsed_s??r.metrics.total_s," s")}</span>
          </button>
          {selected===r.id?<div className="mt-3"><RunDetails run={r}/></div>:null}
        </div>)}
        <div className="flex items-center justify-between">
          <Button size="sm" variant="outline" disabled={!offset} onClick={()=>{setOffset(Math.max(0,offset-50));setSelected(null)}}>Previous</Button>
          <span className="text-xs text-muted-foreground">{page.data?.total??0} records</span>
          <Button size="sm" variant="outline" disabled={!page.data||offset+50>=page.data.total} onClick={()=>{setOffset(offset+50);setSelected(null)}}>Next</Button>
        </div>
      </section>
    </div>
  </div>;
}
