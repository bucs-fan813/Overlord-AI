import { createFileRoute } from "@tanstack/react-router";
import { LabView } from "@/features/telemetry/LabView";
import { pageHead } from "@/lib/head";
export const Route = createFileRoute("/lab")({
  head: () => pageHead("Lab", "Local historical model analytics and run metrics."),
  component: LabView,
});
