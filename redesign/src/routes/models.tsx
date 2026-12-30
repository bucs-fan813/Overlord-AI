import { createFileRoute } from "@tanstack/react-router";
import { ModelsView } from "@/features/models/ModelsView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/models")({
  head: () => pageHead("Models", "The catalog of sample models and engines."),
  component: ModelsView,
});
