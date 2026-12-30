import { createFileRoute } from "@tanstack/react-router";
import { ImagesWorkspace } from "@/features/images/ImagesWorkspace";
import { parseImagesSearch } from "@/features/images/images-search";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/images")({
  validateSearch: parseImagesSearch,
  head: () => pageHead("Images", "A gallery-first image workspace with prompt, settings and a detail inspector."),
  component: ImagesWorkspace,
});
