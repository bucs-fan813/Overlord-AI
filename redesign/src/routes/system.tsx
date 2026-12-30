import { createFileRoute } from "@tanstack/react-router";
import { SystemView } from "@/features/system/SystemView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/system")({
  head: () => pageHead("System", "Sample hardware readings and engine health."),
  component: SystemView,
});
