import { getRouteApi } from "@tanstack/react-router";
import { Heart, Search, SearchX } from "lucide-react";
import { AssetGrid, AssetGridSkeleton } from "@/components/studio/AssetGrid";
import { EmptyState, PageHeader } from "@/components/studio/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { withParam } from "@/lib/search";
import { cn } from "@/lib/utils";
import { useAssets } from "@/services/queries";
import { COLLECTIONS, type AssetKind, type Collection } from "@/services/types";

const route = getRouteApi("/library");

export function LibraryView() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const { data: assets, isPending } = useAssets();
  const saved = (assets ?? []).filter((a) => a.saved);
  const query = (search.q ?? "").trim().toLowerCase();

  const results = saved.filter(
    (a) =>
      (!search.kind || a.kind === search.kind) &&
      (!search.collection || a.collection === search.collection) &&
      (!search.fav || a.favorite) &&
      (!query || a.title.toLowerCase().includes(query) || a.prompt.toLowerCase().includes(query)),
  );
  const filtered = Boolean(search.q || search.kind || search.collection || search.fav);
  const collections: { id: Collection | undefined; label: string; count: number }[] = [
    { id: undefined, label: "Everything", count: saved.length },
    ...COLLECTIONS.map((c) => ({ id: c, label: c, count: saved.filter((a) => a.collection === c).length })),
  ];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <PageHeader
          title="Library"
          description="Everything you've saved, kept in this browser. Open an item for its prompt, project and actions."
        />

        <div className="mt-6 flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Search the library"
              placeholder="Search titles and prompts"
              value={search.q ?? ""}
              onChange={(e) =>
                void navigate({ to: ".", replace: true, search: (prev) => withParam(prev, "q", e.target.value || undefined) })
              }
              className="h-9 pl-8"
            />
          </div>
          <ToggleGroup
            type="single"
            size="sm"
            aria-label="Type"
            value={search.kind ?? "all"}
            onValueChange={(v) => {
              if (!v) return;
              void navigate({
                to: ".",
                replace: true,
                search: (prev) => withParam(prev, "kind", v === "all" ? undefined : (v as AssetKind)),
              });
            }}
            className="gap-0.5 rounded-md bg-muted/60 p-0.5"
          >
            {[
              ["all", "All"],
              ["image", "Images"],
              ["video", "Clips"],
            ].map(([id, label]) => (
              <ToggleGroupItem
                key={id}
                value={id ?? ""}
                className="h-8 px-2.5 text-xs text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
              >
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button
            variant={search.fav ? "secondary" : "outline"}
            size="sm"
            className="h-9"
            aria-pressed={Boolean(search.fav)}
            onClick={() =>
              void navigate({ to: ".", replace: true, search: (prev) => withParam(prev, "fav", prev.fav ? undefined : true) })
            }
          >
            <Heart className={cn(search.fav && "fill-current text-primary")} />
            Favorites
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-b" role="tablist" aria-label="Collections">
          {collections.map((c) => {
            const selected = search.collection === c.id;
            return (
              <button
                key={c.label}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => void navigate({ to: ".", replace: true, search: (prev) => withParam(prev, "collection", c.id) })}
                className={cn(
                  "-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-sm transition-colors",
                  selected
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {c.label} <span className="ml-1 font-mono text-xs text-muted-foreground">{c.count}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {isPending ? (
            <AssetGridSkeleton />
          ) : results.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={filtered ? "No saved items match" : "Your library is empty"}
              description={
                filtered
                  ? "Try another search or clear the filters."
                  : "Open any image and choose Save to keep it here."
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
            <AssetGrid assets={results} />
          )}
        </div>
      </div>
    </div>
  );
}
