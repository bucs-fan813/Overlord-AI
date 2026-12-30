import { Film, Heart } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { ratioToCss } from "@/lib/format";
import { inspectedAsset } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import type { Asset } from "@/services/types";

export function toggleFavorite(asset: Asset) {
  studio.library
    .updateAsset(asset.id, { favorite: !asset.favorite })
    .catch((e: unknown) => toast.error(e instanceof Error ? e.message : "Could not update favorite"));
}

export function AssetTile({ asset, eager = false }: { asset: Asset; eager?: boolean }) {
  return (
    <div
      className="group relative overflow-hidden rounded-lg bg-muted ring-1 ring-border"
      style={{ aspectRatio: ratioToCss(asset.aspectRatio) }}
    >
      <button
        type="button"
        onClick={() => inspectedAsset.set(asset.id)}
        className="block size-full cursor-zoom-in"
        aria-label={`Open ${asset.title}`}
      >
        <img
          src={asset.url}
          alt={asset.title}
          loading={eager ? "eager" : "lazy"}
          className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </button>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-linear-to-t from-media-scrim to-transparent p-2.5 pt-8 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
        <span className="truncate text-xs font-medium text-on-media">{asset.title}</span>
      </div>
      {asset.kind === "video" ? (
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-background/85 px-1.5 py-0.5 text-[11px] font-medium backdrop-blur-sm">
          <Film className="size-3" aria-hidden />
          {asset.durationSec ?? 0}s
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => toggleFavorite(asset)}
        aria-label={asset.favorite ? `Remove ${asset.title} from favorites` : `Add ${asset.title} to favorites`}
        aria-pressed={asset.favorite}
        className={cn(
          "absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-background/85 backdrop-blur-sm transition-opacity",
          asset.favorite
            ? "text-primary"
            : "text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100",
        )}
      >
        <Heart className={cn("size-3.5", asset.favorite && "fill-current")} />
      </button>
    </div>
  );
}

const COLUMNS = {
  dense: "columns-2 sm:columns-3 xl:columns-4 2xl:columns-5",
  regular: "columns-2 md:columns-3 xl:columns-4",
};

export function AssetGrid({
  assets,
  density = "regular",
  leading,
}: {
  assets: Asset[];
  density?: keyof typeof COLUMNS;
  leading?: React.ReactNode;
}) {
  return (
    <div className={cn("gap-3 [&>*]:mb-3 [&>*]:break-inside-avoid", COLUMNS[density])}>
      {leading}
      {assets.map((asset, index) => (
        <AssetTile key={asset.id} asset={asset} eager={index < 6} />
      ))}
    </div>
  );
}

export function AssetGridSkeleton({ count = 8 }: { count?: number }) {
  const ratios = ["16 / 9", "4 / 5", "1 / 1", "3 / 4"];
  return (
    <div className={cn("gap-3 [&>*]:mb-3 [&>*]:break-inside-avoid", COLUMNS.regular)} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="w-full rounded-lg" style={{ aspectRatio: ratios[i % ratios.length] }} />
      ))}
    </div>
  );
}
