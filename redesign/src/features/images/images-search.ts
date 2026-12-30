import { ASPECT_RATIOS, type AspectRatio } from "@/services/types";

export const IMAGE_VIEWS = ["favorites", "saved"] as const;
export type ImageView = (typeof IMAGE_VIEWS)[number];

export interface ImagesSearch {
  view?: ImageView;
  ratio?: AspectRatio;
  /** "project" limits the gallery to the active project. */
  scope?: "project";
}

export function parseImagesSearch(search: Record<string, unknown>): ImagesSearch {
  const out: ImagesSearch = {};
  const view = search["view"];
  const ratio = search["ratio"];
  if (IMAGE_VIEWS.includes(view as ImageView)) out.view = view as ImageView;
  if (ASPECT_RATIOS.includes(ratio as AspectRatio)) out.ratio = ratio as AspectRatio;
  if (search["scope"] === "project") out.scope = "project";
  return out;
}
