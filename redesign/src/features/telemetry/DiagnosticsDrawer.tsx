import { useQuery } from "@tanstack/react-query";
import { Activity, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { getDiagnostics } from "@/services/http/http-adapter";
import { useSystemStatus } from "@/services/queries";
import { RunDetails, value } from "./PerformanceInspector";

export function DiagnosticsDrawer({onClose}:{onClose:()=>void}) {
  const [paused,setPaused]=useState(false);
  const q=useQuery({queryKey:["telemetry","diagnostics"],queryFn:getDiagnostics,
    enabled:!paused,refetchInterval:paused?false:3000,retry:false});
  const {data:system}=useSystemStatus();
  const data=q.data;
  const reading=data?.active?.resource.latest??data?.capacity;
  return <aside aria-label="Overwatch Diagnostics" className="fixed inset-y-12 right-0 z-40 flex w-full max-w-sm flex-col border-l bg-background shadow-xl">
    <header className="flex items-center gap-2 border-b p-3">
      <Activity className="size-4"/><h2 className="text-sm font-medium">Overwatch Diagnostics</h2>
      <Button className="ml-auto" size="sm" variant="ghost" onClick={()=>setPaused(!paused)}>{paused?"Resume":"Pause"}</Button>
      <Button size="icon-sm" variant="ghost" aria-label="Close diagnostics" onClick={onClose}><X/></Button>
    </header>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 text-sm">
      <p className="text-xs text-muted-foreground">{paused?"Display paused":q.isError?"Connection or telemetry unavailable":data?"Observed "+new Date(data.at*1000).toLocaleTimeString():"Connecting…"}{q.isError&&data?" (last known reading)":""}</p>
      <div className="space-y-2 rounded-lg border p-3">
        <p className="font-medium">Local worker · {data?.worker??"Unavailable"}</p>
        <dl className="grid grid-cols-2 gap-2 text-xs">
          {[[ "CPU usage",value(reading?.cpu_pct," %")],["RAM usage",value(reading?.ram_pct," %")],
            ["RAM available",value(reading?.ram_available_mib," MiB",0)],["Model disk free",value(reading?.disk_free_mib," MiB",0)],
            ["GPU utilization","Unavailable"],["VRAM utilization","Unavailable"]].map(([l,v])=><div key={l}><dt className="text-muted-foreground">{l}</dt><dd className="tabular-nums">{v}</dd></div>)}
        </dl>
        <p className="text-xs text-muted-foreground">CPU scope: {reading?.cpu_scope??"Unavailable"}. Memory is scheduler capacity usage. Hardware predictions are not benchmark results.</p>
      </div>
      <section className="space-y-2">
        <h3 className="font-medium">Workers and engines</h3>
        {(system?.resources??[]).map(r=><p key={r.id} className="text-xs text-muted-foreground">{r.label} · {r.detail} · {r.used} / {r.total} {r.unit}</p>)}
        {(data?.engines??[]).map(e=><div key={e.id} className="flex justify-between text-xs"><span>{e.id}</span><span className={e.healthy?"text-success":"text-muted-foreground"}>{e.healthy?"Ready":"Unavailable"}</span></div>)}
      </section>
      <section className="space-y-2">
        <h3 className="font-medium">Active execution</h3>
        {data?.active?<RunDetails run={data.active}/>:<p className="text-xs text-muted-foreground">No active execution reported.</p>}
      </section>
      <p className="text-xs text-muted-foreground">Read-only diagnostics. Closing or pausing this panel does not stop generation or background run recording.</p>
    </div>
  </aside>;
}
