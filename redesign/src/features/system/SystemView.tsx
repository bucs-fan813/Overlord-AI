import { PageHeader } from "@/components/studio/EmptyState";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useEngines, useSystemStatus } from "@/services/queries";

export function SystemView() {
  const { data: status, isPending } = useSystemStatus();
  const { data: engines = [] } = useEngines();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <PageHeader
          title="System"
          description="Resources reported by connected workers."
        />
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {isPending || !status
            ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-lg" />)
            : status.resources.map((r) => (
                <div key={r.id} className="rounded-lg border bg-surface p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-medium">{r.label}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {r.used}
                      {r.unit === "%" ? "%" : ` / ${r.total} ${r.unit}`}
                    </p>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{r.detail}</p>
                  <Progress value={(r.used / r.total) * 100} className="mt-3 h-1" />
                </div>
              ))}
        </div>

        <h3 className="label-caps mt-10">Engine health</h3>
        <ul className="mt-3 divide-y rounded-lg border">
          {engines.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-medium">{e.name}</p>
                <p className="truncate text-xs text-muted-foreground">{e.note}</p>
              </div>
              <span className="flex items-center gap-1.5 text-xs">
                <span className={cn("size-1.5 rounded-full", e.health === "not-connected" ? "bg-muted-foreground/50" : "bg-success")} />
                {e.health === "not-connected" ? "Not connected" : "Ready"}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
