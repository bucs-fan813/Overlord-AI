import { COLLECTIONS, type AssetKind, type Collection } from "@/services/types";

export interface LibrarySearch {
  q?: string;
  kind?: AssetKind;
  collection?: Collection;
  fav?: true;
}

export function parseLibrarySearch(search: Record<string, unknown>): LibrarySearch {
  const out: LibrarySearch = {};
  const q = search["q"];
  const kind = search["kind"];
  const collection = search["collection"];
  if (typeof q === "string" && q) out.q = q;
  else if (typeof q === "number") out.q = String(q);
  if (kind === "image" || kind === "video") out.kind = kind;
  if (COLLECTIONS.includes(collection as Collection)) out.collection = collection as Collection;
  if (search["fav"] === true || search["fav"] === "true") out.fav = true;
  return out;
}
