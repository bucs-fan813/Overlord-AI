import { useQuery } from "@tanstack/react-query";
import { Activity, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import { telemetryPref } from "@/lib/studio-ui";
import { getRunTelemetry } from "@/services/http/http-adapter";
import type { Run } from "@/services/telemetry";

export const value = (n: number | null | undefined, suffix = "", digits = 1) =>
  typeof n === "number" && Number.isFinite(n) ? n.toFixed(digits) + suffix : "Unavailable";

const warningLabels: Record<string,string> = {
  LOW_GENERATION_TPS: "Measured generation below 1 token/sec",
  POSSIBLE_CPU_PRESSURE: "Possible CPU pressure (sustained samples)",
  POSSIBLE_MEMORY_PRESSURE: "Possible memory pressure (sustained samples)",
  CANCELLED: "Cancelled", TIMEOUT: "Execution timed out",
  SERVICE_STOP: "Interrupted by service stop", ENGINE_OR_ADMISSION_FAILURE: "Engine or admission failure",
};

export function RunDetails({ run }: {run: Run}) {
  const { metrics:m, resource:r } = run;
  const rows = [
    ["Elapsed execution",value(run.elapsed_s ?? m.total_s," s")],
    ["Initial queue",value(run.queue_s," s")],
    ["Model load",value(m.load_s," s")],
    ["First output incl. load",value(m.ttft_s," s")],
    ["Decode throughput",value(m.generation_tps," tok/s",2)],
    ["Prompt throughput",value(m.prompt_tps," tok/s",2)],
    ["Input tokens",value(m.input_tokens,"",0)],
    ["Output tokens",value(m.output_tokens,"",0)],
    ["Sampled CPU peak",value(r.peak_cpu_pct," %")],
    ["Sampled RAM usage peak",value(r.peak_ram_pct," %")],
    ["Process RSS (end)",value(m.rssMiB," MiB")],
    ["Engine RSS (reported peak*)",value(m.peakMiB," MiB")],
  ];
  return <section className="space-y-2 rounded-md border p-3 text-xs">
    <div className="flex flex-wrap justify-between gap-2">
      <span className="font-medium">{run.model ?? "Unknown model"} · {run.engine ?? "Unknown engine"}</span>
      <span className="capitalize text-muted-foreground">{run.status}</span>
    </div>
    <p className="break-all text-muted-foreground">{[run.revision,run.version,run.worker,m.warm===undefined?null:m.warm?"Warm":"Cold"].filter(Boolean).join(" · ") || "Identity unavailable"}</p>
    {run.legacy ? <p className="text-muted-foreground">Imported historical data. No unrecorded timing was reconstructed.</p> : null}
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
      {rows.map(([label,v])=><div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{v}</dd></div>)}
    </dl>
    {r.latest ? <p className="text-muted-foreground">{r.samples} local worker samples · CPU scope: {r.latest.cpu_scope ?? "unavailable"} · GPU/VRAM unavailable</p> : null}
    {m.peakMiB!==undefined && run.legacy ? <p className="text-muted-foreground">* Legacy RSS may be an end reading rather than a sampled peak.</p> : null}
    {run.warnings.map(w=><p key={w} className="text-amber-500">{warningLabels[w] ?? "Diagnostic event"}</p>)}
    {run.events.length>0 ? <details><summary className="cursor-pointer text-muted-foreground">Execution events</summary>
      <ul className="mt-1 space-y-1">{run.events.map((e,i)=><li key={i}>{new Date(e.at*1000).toLocaleTimeString()} · {e.stage}</li>)}</ul>
    </details>:null}
  </section>;
}

export function PerformanceInspector({jobId, duration, tps, active=false}:{
  jobId:string; duration?:number|null; tps?:number|null; active?:boolean;
}) {
  const pref=telemetryPref.use();
  const [override,setOverride]=useState<boolean|null>(null);
  const expanded=override??pref==="expanded";
  const q=useQuery({queryKey:["telemetry","run",jobId,active],queryFn:()=>getRunTelemetry(jobId),
    enabled:expanded,refetchInterval:expanded&&active?3000:false,retry:false});
  return <div className="mt-2 space-y-2">
    <button type="button" aria-expanded={expanded} aria-label="Toggle performance telemetry"
      onClick={()=>setOverride(!expanded)} className="flex max-w-full items-center gap-1.5 rounded py-1 text-xs text-muted-foreground hover:text-foreground">
      <Activity className="size-3.5"/><span>Performance</span>
      {pref!=="hidden" && !expanded ? <span className="tabular-nums">· {duration==null?active?"Running":"Timing unavailable":value(duration," s")}{tps!=null?" · "+value(tps," tok/s",2):""}</span>:null}
      {expanded?<ChevronUp className="size-3"/>:<ChevronDown className="size-3"/>}
    </button>
    {expanded && (q.isPending?<p className="text-xs text-muted-foreground">Loading telemetry…</p>:
      q.isError?<p className="text-xs text-muted-foreground">Telemetry unavailable. <button className="underline" onClick={()=>void q.refetch()}>Retry</button></p>:
      q.data?.runs.length?q.data.runs.map(r=><RunDetails key={r.id} run={r}/>):
        <p className="text-xs text-muted-foreground">{active?"Waiting for execution to begin.":"No historical telemetry was recorded."}</p>)}
  </div>;
}
