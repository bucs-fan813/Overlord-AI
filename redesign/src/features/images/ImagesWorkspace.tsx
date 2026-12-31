import { ImageSetup } from "../models/ModelsView";
import { getRouteApi } from "@tanstack/react-router";
import { ImageOff, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { AssetGrid, AssetGridSkeleton } from "@/components/studio/AssetGrid";
import { EmptyState } from "@/components/studio/EmptyState";
import { PromptComposer, type ComposerAttachment } from "@/components/studio/PromptComposer";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ratioToCss } from "@/lib/format";
import { withParam } from "@/lib/search";
import { activeProjectPref, referenceAsset } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import { useAssets, useJobs, useModelDefaults, useProjects } from "@/services/queries";
import { ASPECT_RATIOS, isJobActive, type AspectRatio, type Job } from "@/services/types";
import { DEFAULT_IMAGE_SETTINGS, ImageSettings, type ImageSettingsValue } from "./ImageSettings";
import type { ImageView } from "./images-search";

const route = getRouteApi("/images");
const ANY = "any";
const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");

function PendingTiles({ job }: { job: Job }) {
  return (
    <>
      {Array.from({ length: job.count }, (_, i) => (
        <div
          key={`${job.id}-${i}`}
          role="status"
          className="relative flex flex-col justify-end overflow-hidden rounded-lg bg-muted p-3 ring-1 ring-border"
          style={{ aspectRatio: ratioToCss(job.aspectRatio) }}
        >
          <div className="shimmer absolute inset-0" aria-hidden />
          <div className="relative">
            <p className="text-xs font-medium">
              {job.status === "queued" ? "Queued" : job.note || "Rendering"}
            </p>
            <p className="truncate text-xs text-muted-foreground">{job.title}</p>

            {i === 0 ? (
              <Button variant="ghost" size="xs" className="-ml-2 mt-1" onClick={() => studio.jobs.cancel(job.id).catch(fail)}>
                Cancel
              </Button>
            ) : null}
          </div>
        </div>
      ))}
    </>
  );
}

export function ImagesWorkspace() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const isWide = useMediaQuery("(min-width: 1024px)");
  const [panelOpen, setPanelOpen] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [picked, setPicked] = useState<Partial<ImageSettingsValue>>({});
  const { data: assets, isPending } = useAssets();
  const { data: jobs = [] } = useJobs();
  const { data: projects = [] } = useProjects();
  const { data: defaults } = useModelDefaults();
  const activeProjectId = activeProjectPref.use();
  const referenceId = referenceAsset.use();

  const settings: ImageSettingsValue = { ...DEFAULT_IMAGE_SETTINGS, modelId: defaults?.image ?? "auto", ...picked };
  const activeProject = projects.find((p) => p.id === activeProjectId);
  const reference = assets?.find((a) => a.id === referenceId);
  const pendingJobs = jobs.filter((j) => j.kind === "image" && isJobActive(j));

  const images = (assets ?? []).filter(
    (a) =>
      a.kind === "image" &&
      (search.view !== "favorites" || a.favorite) &&
      (search.view !== "saved" || a.saved) &&
      (!search.ratio || a.aspectRatio === search.ratio) &&
      (search.scope !== "project" || !activeProject || a.projectId === activeProject.id),
  );
  const filtered = Boolean(search.view || search.ratio || search.scope);

  const generate = () => {
    studio.images
      .generate({
        prompt,
        modelId: settings.modelId,
        aspectRatio: settings.aspectRatio,
        count: settings.count,
        seed: settings.seed ? Number(settings.seed) : null,
        steps: settings.steps,
        guidance: settings.guidance,
        negativePrompt: settings.negativePrompt,
        referenceAssetId: reference?.id ?? null,
        projectId: activeProject?.id ?? null,
      })
      .then(() =>
        toast("Added to the queue", {
          description: "The generated image will appear here when ready.",
        }),
      )
      .catch(fail);
  };

  const canGenerate = !!defaults && defaults.image !== "auto";
  const settingsPanel = <ImageSettings value={settings} onChange={(patch) => setPicked((p) => ({ ...p, ...patch }))} />;

  if (defaults && !canGenerate && !isPending && !assets?.some(a => a.kind === "image") && !pendingJobs.length) {
    return (
      <div className="grid h-full place-items-center overflow-auto p-5">
        <section className="max-w-lg space-y-4 rounded-xl border bg-surface p-6">
          <ImageOff className="size-6 text-primary" />
          <h2 className="font-display text-xl font-semibold">Set up image generation</h2>
          <ImageSetup />
        </section>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2.5">
          <ToggleGroup
            type="single"
            size="sm"
            aria-label="Show"
            value={search.view ?? "all"}
            onValueChange={(v) => {
              if (!v) return;
              void navigate({
                to: ".",
                replace: true,
                search: (prev) => withParam(prev, "view", v === "all" ? undefined : (v as ImageView)),
              });
            }}
            className="gap-0.5 rounded-md bg-muted/60 p-0.5"
          >
            {[
              ["all", "All"],
              ["favorites", "Favorites"],
              ["saved", "Saved"],
            ].map(([id, label]) => (
              <ToggleGroupItem
                key={id}
                value={id ?? ""}
                className="h-7 px-2.5 text-xs text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Select
            value={search.ratio ?? ANY}
            onValueChange={(v) =>
              void navigate({
                to: ".",
                replace: true,
                search: (prev) => withParam(prev, "ratio", v === ANY ? undefined : (v as AspectRatio)),
              })
            }
          >
            <SelectTrigger aria-label="Aspect ratio filter" className="h-8 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>Any ratio</SelectItem>
              {ASPECT_RATIOS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {activeProject ? (
            <Button
              variant={search.scope === "project" ? "secondary" : "outline"}
              size="sm"
              aria-pressed={search.scope === "project"}
              className="max-w-52"
              onClick={() =>
                void navigate({
                  to: ".",
                  replace: true,
                  search: (prev) => withParam(prev, "scope", prev.scope === "project" ? undefined : "project"),
                })
              }
            >
              <span className="truncate">Only {activeProject.name}</span>
            </Button>
          ) : null}

          <span className="ml-auto text-xs text-muted-foreground">
            {images.length} {images.length === 1 ? "image" : "images"}
          </span>
          {canGenerate && <Button
            variant="ghost"
            size="sm"
            aria-expanded={isWide ? panelOpen : sheetOpen}
            onClick={() => (isWide ? setPanelOpen((o) => !o) : setSheetOpen(true))}
          >
            <SlidersHorizontal />
            Settings
          </Button>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {isPending ? (
            <AssetGridSkeleton />
          ) : images.length === 0 && pendingJobs.length === 0 ? (
            <EmptyState
              icon={ImageOff}
              title={filtered ? "Nothing matches these filters" : "No images yet"}
              description={
                filtered
                  ? "Try a different ratio or view, or show every project."
                  : "Write a prompt below and choose Generate to create a local image."
              }
              action={
                filtered ? (
                  <Button variant="outline" size="sm" onClick={() => void navigate({ to: ".", replace: true, search: {} })}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <AssetGrid
              assets={images}
              density={isWide && !panelOpen ? "dense" : "regular"}
              leading={pendingJobs.map((job) => (
                <PendingTiles key={job.id} job={job} />
              ))}
            />
          )}
        </div>

        <div className="shrink-0 px-4 pb-4">
          {!defaults ? null : !canGenerate ? <ImageSetup /> : <PromptComposer
            className="mx-auto max-w-4xl"
            value={prompt}
            onChange={setPrompt}
            onSubmit={generate}
            placeholder="Describe the image you want to see…"
            attachLabel="Attach a reference image"
            submitText="Generate"
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            leadingChips={
              reference ? (
                <span className="flex items-center gap-2 rounded-md border border-ring/40 bg-background py-1 pl-1 pr-1.5 text-xs">
                  <img src={reference.url} alt="" className="size-6 rounded-sm object-cover" />
                  <span className="max-w-48 truncate">Reference: {reference.title}</span>
                  <button
                    type="button"
                    aria-label="Remove reference"
                    onClick={() => referenceAsset.set(null)}
                    className="rounded-sm text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ) : undefined
            }
            controls={
              <span className={cn("px-1 text-xs text-muted-foreground")}>
                {settings.aspectRatio} · {settings.count} {settings.count === 1 ? "image" : "images"}
              </span>
            }
          />}
        </div>
      </div>

      {canGenerate && panelOpen ? (
        <aside aria-label="Image settings" className="hidden w-80 shrink-0 overflow-y-auto border-l bg-surface lg:block">
          {settingsPanel}
        </aside>
      ) : null}

      <Sheet open={canGenerate && sheetOpen && !isWide} onOpenChange={setSheetOpen}>
        <SheetContent className="overflow-y-auto p-0">
          <SheetHeader className="p-4 pb-0">
            <SheetTitle>Image settings</SheetTitle>
            <SheetDescription>Applied to the next Generate.</SheetDescription>
          </SheetHeader>
          {settingsPanel}
        </SheetContent>
      </Sheet>
    </div>
  );
}
