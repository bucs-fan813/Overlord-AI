import { createFileRoute } from "@tanstack/react-router";
import { JobsView } from "@/features/jobs/JobsView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/jobs")({
  head: () => pageHead("Jobs", "Queued, running and finished generation jobs."),
  component: JobsView,
});
