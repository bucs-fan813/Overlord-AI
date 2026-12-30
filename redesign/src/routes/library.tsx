import { createFileRoute } from "@tanstack/react-router";
import { LibraryView } from "@/features/library/LibraryView";
import { parseLibrarySearch } from "@/features/library/library-search";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/library")({
  validateSearch: parseLibrarySearch,
  head: () => pageHead("Library", "Saved images and clips, searchable and grouped by collection."),
  component: LibraryView,
});
