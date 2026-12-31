import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { PageHeader } from "@/components/studio/EmptyState";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { studio } from "@/services";
import { useModelDefaults, useModels } from "@/services/queries";
import { AUTO_MODEL, modelSupportsTask, type TaskKind } from "@/services/types";
import { MagnitudeSetup } from "./MagnitudeSetup";

export function ModelsView() {
  const { data: models } = useModels();
  const { data: defaults } = useModelDefaults();

  function picker(task: TaskKind) {
    if (!models || !defaults) return <Skeleton className="h-10" />;
    if (!models.some(m => m.availability === "ready" && modelSupportsTask(m, task))) return null;
    const title = task === "chat" ? "Chat" : task === "image" ? "Images" : "Video";
    return (
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-56">
          <label className="mb-2 block text-sm font-medium" htmlFor={task}>Default for {title}</label>
          <ModelSelect id={task} task={task} includeAuto={task === "chat"} value={defaults[task] ?? AUTO_MODEL}
            onChange={id => void studio.models.setDefault(task, id).then(
              () => toast("Default updated"), e => toast.error(e.message)
            )} className="h-10 w-full text-sm" />
        </div>
        <Button asChild className="h-10">
          <Link to={task === "chat" ? "/" : task === "image" ? "/images" : "/video"}>Open {title}</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 px-5 py-8">
        <PageHeader title="Models" description="Choose which models Studio uses for new conversations and creations." />
        <section className="space-y-5 rounded-xl border bg-surface p-5">
          <h2 className="font-display text-lg font-semibold">Chat</h2>
          {picker("chat")}
          <MagnitudeSetup />
        </section>
        <section className="space-y-3 rounded-xl border bg-surface p-5">
          <h2 className="font-display text-lg font-semibold">Images</h2>
          {picker("image") ?? <ImageSetup />}
        </section>
        {picker("video")}
        <details className="rounded-xl border p-4 text-sm">
          <summary className="cursor-pointer font-medium">Other engines and workers</summary>
          <p className="mt-3 text-muted-foreground">Use Studio Controls to check engines, configure workers or activate a model for llama.cpp.</p>
          <a className="mt-3 inline-block underline" href="/#control" target="_blank" rel="noopener">Open Studio Controls ↗</a>
        </details>
      </div>
    </div>
  );
}

export function ImageSetup() {
  return (
    <div className="space-y-4 text-sm">
      <p className="text-muted-foreground">Magnitude handles chat. To create images here, set up an image engine in Studio Controls.</p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>Check that the <strong>sd</strong> engine is ready. If it’s missing, install <code>sd-cli</code> and restart Studio.</li>
        <li>In Models, review the SD Turbo license, then choose Download and Activate.</li>
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><a href="/#control/engines" target="_blank" rel="noopener">Check engines ↗</a></Button>
        <Button asChild size="sm" variant="outline"><a href="/#control/models" target="_blank" rel="noopener">Manage image models ↗</a></Button>
      </div>
    </div>
  );
}
