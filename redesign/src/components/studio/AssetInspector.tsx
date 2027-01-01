import { PerformanceInspector } from "@/features/telemetry/PerformanceInspector";
import { useNavigate } from "@tanstack/react-router";
import { Bookmark, BookmarkCheck, Copy, Download, Heart, ImagePlus, Layers, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { timeAgo } from "@/lib/format";
import { inspectedAsset, referenceAsset } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import { useAssets, useJobs, useModels, useProjects } from "@/services/queries";
import { isJobActive, type AssetPatch } from "@/services/types";

const NO_PROJECT = "none";

function fail(e: unknown) {
  toast.error(e instanceof Error ? e.message : "Something went wrong");
}

/** One overlay for the whole app; open it with inspectedAsset.set(id). */
export function AssetInspector() {
  const id = inspectedAsset.use();
  const navigate = useNavigate();
  const { data: assets = [] } = useAssets();
  const { data: projects = [] } = useProjects();
  const { data: models = [] } = useModels();
  const { data: jobs = [] } = useJobs();
  const asset = assets.find((a) => a.id === id) ?? null;
  const close = () => inspectedAsset.set(null);

  if (!asset) return null;

  const variations = assets.filter((a) => a.parentId === asset.id);
  const parent = asset.parentId ? assets.find((a) => a.id === asset.parentId) : undefined;
  const variationPending = jobs.some(
    (j) => j.kind === "variation" && isJobActive(j) && j.title === `Variations of ${asset.title}`,
  );
  const modelName = models.find((m) => m.id === asset.modelId)?.name ?? asset.modelId;
  const update = (patch: AssetPatch) => studio.library.updateAsset(asset.id, patch).catch(fail);
  const fileName = `${asset.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;

  const details: [string, string][] = [
    ["Model", modelName],
    ["Aspect ratio", asset.aspectRatio],
    ["Seed", String(asset.seed)],
    ["Created", timeAgo(asset.createdAt)],
    ["Collection", asset.collection],
    ...(asset.durationSec ? ([["Duration", `${asset.durationSec}s`]] as [string, string][]) : []),
  ];

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent className="grid max-h-[92svh] max-w-5xl gap-0 overflow-hidden p-0 md:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-h-48 items-center justify-center bg-surface p-4 md:p-6">
          <img
            src={asset.url}
            alt={asset.title}
            className="max-h-[42svh] w-auto max-w-full rounded-md object-contain md:max-h-[80svh]"
          />
        </div>

        <div className="flex min-h-0 flex-col gap-5 overflow-y-auto border-t p-5 md:border-l md:border-t-0">
          <div className="pr-8">
            <DialogTitle className="font-display text-xl leading-snug">{asset.title}</DialogTitle>
            <DialogDescription className="mt-1 text-xs">
              Local generation
            </DialogDescription>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button variant={asset.favorite ? "secondary" : "outline"} size="sm" onClick={() => update({ favorite: !asset.favorite })}>
              <Heart className={cn(asset.favorite && "fill-current text-primary")} />
              {asset.favorite ? "Favorited" : "Favorite"}
            </Button>
            <Button
              variant={asset.saved ? "secondary" : "outline"}
              size="sm"
              onClick={() => {
                void update({ saved: !asset.saved });
                toast(asset.saved ? "Removed from Library" : "Saved to Library");
              }}
            >
              {asset.saved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
              {asset.saved ? "Saved" : "Save"}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={asset.url} download={fileName}>
                <Download />
                Download
              </a>
            </Button>

          </div>

          <section>
            <div className="flex items-center justify-between">
              <h3 className="label-caps">Prompt</h3>
              <Button
                variant="ghost"
                size="xs"
                className="text-muted-foreground"
                onClick={() => {
                  navigator.clipboard?.writeText(asset.prompt).then(
                    () => toast("Prompt copied"),
                    () => toast.error("Copying is blocked in this browser"),
                  );
                }}
              >
                <Copy />
                Copy
              </Button>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed">{asset.prompt}</p>
          </section>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="label-caps">{label}</dt>
                <dd className="mt-0.5 truncate">{value}</dd>
              </div>
            ))}
          </dl>

          {asset.jobId?<PerformanceInspector jobId={asset.jobId} duration={asset.durationSec}/>:null}
          <section>
            <h3 className="label-caps" id="inspector-project">
              Project
            </h3>
            <Select
              value={asset.projectId ?? NO_PROJECT}
              onValueChange={(v) => void update({ projectId: v === NO_PROJECT ? null : v })}
            >
              <SelectTrigger aria-labelledby="inspector-project" className="mt-1.5 h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PROJECT}>No project</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </section>

          <section>
            <div className="flex items-center justify-between">
              <h3 className="label-caps">Variations</h3>
              <Button
                variant="ghost"
                size="xs"
                disabled={variationPending}
                onClick={() => {
                  studio.images
                    .createVariations(asset.id)
                    .then(() => toast("New seed queued", { description: "Same prompt with a new seed." }))
                    .catch(fail);
                }}
              >
                {variationPending ? <Loader2 className="animate-spin" /> : <Layers />}
                {variationPending ? "In queue" : "Create"}
              </Button>
            </div>
            {parent ? (
              <button
                type="button"
                onClick={() => inspectedAsset.set(parent.id)}
                className="mt-1.5 text-left text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                Variation of {parent.title}
              </button>
            ) : null}
            {variations.length > 0 ? (
              <div className="mt-2 grid grid-cols-4 gap-2">
                {variations.slice(0, 8).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => inspectedAsset.set(v.id)}
                    aria-label={`Open ${v.title}`}
                    className="aspect-square overflow-hidden rounded-md ring-1 ring-border"
                  >
                    <img src={v.url} alt="" className="size-full object-cover" />
                  </button>
                ))}
              </div>
            ) : !parent ? (
              <p className="mt-1.5 text-xs text-muted-foreground">
                A new seed will generate another image in the library.
              </p>
            ) : null}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
