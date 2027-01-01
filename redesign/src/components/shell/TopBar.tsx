import { Activity } from "lucide-react";
import { DiagnosticsDrawer } from "@/features/telemetry/DiagnosticsDrawer";
import { lockStudio, localSession } from "@/services/http/http-adapter";
import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { activeProjectPref } from "@/lib/studio-ui";
import { useProjects } from "@/services/queries";

const TITLES: [prefix: string, title: string][] = [
  ["/chat", "Chat"],
  ["/images", "Images"],
  ["/video", "Video"],
  ["/library", "Library"],
  ["/projects", "Projects"],
  ["/models", "Models"],
  ["/jobs", "Jobs"],
  ["/lab", "Lab"],
  ["/system", "System"],
  ["/settings", "Settings"],
];

const NO_PROJECT = "none";

export function TopBar() {
  const [online,setOnline]=useState(true)
  const [diagnostics,setDiagnostics]=useState(false)
  useEffect(()=>{const change=(e:Event)=>setOnline((e as CustomEvent).detail);window.addEventListener("connection",change);return()=>window.removeEventListener("connection",change)},[])
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const title = TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "Chat";
  const { data: projects = [] } = useProjects();
  const activeProject = activeProjectPref.use();
  const known = projects.some((p) => p.id === activeProject);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3">
      <SidebarTrigger aria-label="Toggle sidebar" className="text-muted-foreground" />
      <Separator orientation="vertical" className="mr-1 h-4" />
      <h1 className="truncate text-sm font-medium">{title}</h1>
      <div className="ml-auto flex min-w-0 items-center gap-3">
        <span className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
          <span className="size-1.5 rounded-full bg-success" />
          {online?"Studio connected":"Reconnecting…"}
        </span>
        <button type="button" aria-label="Toggle diagnostics" aria-expanded={diagnostics} title="Diagnostics" onClick={()=>setDiagnostics(v=>!v)} className="flex items-center gap-1 text-xs"><Activity className="size-4"/><span className="hidden sm:inline">Diagnostics</span></button>
        <a className="text-xs underline" href="/#control" target="_blank" rel="noopener">Controls</a>
        {localSession
          ? <span className="text-xs text-amber-500" title="Restart without --no-login to require the administrator key">Login off</span>
          : <button className="text-xs" onClick={lockStudio}>Lock</button>}
        <Select
          value={known && activeProject ? activeProject : NO_PROJECT}
          onValueChange={(v) => activeProjectPref.set(v === NO_PROJECT ? null : v)}
        >
          <SelectTrigger aria-label="Active project" className="h-8 w-40 text-xs sm:w-48">
            <SelectValue placeholder="Project" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value={NO_PROJECT}>No project</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {diagnostics?<DiagnosticsDrawer onClose={()=>setDiagnostics(false)}/>:null}
    </header>
  );
}
