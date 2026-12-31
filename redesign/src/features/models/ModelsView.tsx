import { MagnitudeSetup } from "./MagnitudeSetup";
import { toast } from "sonner";
import { PageHeader } from "@/components/studio/EmptyState";
import { AVAILABILITY_LABEL, AvailabilityDot, ModelSelect } from "@/components/studio/ModelSelect";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { studio } from "@/services";
import { useEngines, useModelDefaults, useModels } from "@/services/queries";
import { AUTO_MODEL, CAPABILITY_LABEL, type TaskKind } from "@/services/types";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
const TASKS: [TaskKind, string][] = [
  ["chat", "Chat"],
  ["image", "Images"],
  ["video", "Video"],
];

export function ModelsView() {
  const { data: models, isPending } = useModels();
  const { data: engines = [] } = useEngines();
  const { data: defaults } = useModelDefaults();
  const setDefault = (task: TaskKind, id: string) =>
    studio.models.setDefault(task, id).then(() => toast("Default updated"), fail);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Models"
          description="Choose defaults from models active on a compatible worker."
        />

        <MagnitudeSetup />

        <section className="mt-8 grid gap-4 rounded-lg border bg-surface p-4 sm:grid-cols-3" aria-label="Default models">
          {TASKS.map(([task, label]) => (
            <div key={task} className="space-y-2">
              <Label htmlFor={`default-${task}`}>Default for {label}</Label>
              <ModelSelect
                id={`default-${task}`}
                task={task}
                includeAuto={task === "chat"}
                value={defaults?.[task] ?? AUTO_MODEL}
                onChange={(id) => void setDefault(task, id)}
                className="h-9 w-full text-sm"
              />
            </div>
          ))}
        </section>

        {isPending ? (
          <Skeleton className="mt-8 h-64 w-full rounded-lg" />
        ) : (
          engines.map((engine) => (
            <section key={engine.id} className="mt-10">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-medium">{engine.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {engine.planned ? "Planned" : engine.health === "not-connected" ? "Engine unavailable" : "Ready"} · {engine.note}
                </p>
              </div>
              <ul className="mt-3 divide-y rounded-lg border">
                {(models ?? [])
                  .filter((m) => m.engineId === engine.id)
                  .map((m) => {
                    const isDefault = defaults?.[engine.kind] === m.id;
                    return (
                      <li key={m.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className="text-sm font-medium">{m.name}</span>
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <AvailabilityDot availability={m.availability} />
                              {AVAILABILITY_LABEL[m.availability]}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">{m.footprint}</span>
                          </p>
                          <p className="mt-1 text-sm text-muted-foreground">{m.summary}</p>
                          <p className="mt-2 text-xs text-muted-foreground">
                            {m.capabilities.map((c) => CAPABILITY_LABEL[c]).join(" · ")}
                            <span className="mx-2">|</span>
                            {m.input.join(", ")} → {m.output.join(", ")}
                          </p>
                        </div>
                        {engine.planned ? <span className="text-xs text-muted-foreground">Planned engine</span> : m.availability !== "ready" ? (
                          <Button asChild variant="outline" size="sm">
                            <a href="/#control" target="_blank" rel="noopener">Open Controls ↗</a>
                          </Button>
                        ) : (
                        <Button
                          variant={isDefault ? "secondary" : "outline"}
                          size="sm"
                          disabled={isDefault} onClick={() => void setDefault(engine.kind, m.id)}
                        >
                          {isDefault ? "Selected" : "Select"}
                        </Button>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
