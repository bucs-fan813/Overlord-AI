import { createFileRoute } from "@tanstack/react-router";
import { ProjectsView } from "@/features/projects/ProjectsView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/projects")({
  head: () => pageHead("Projects", "Group saved assets and sessions by project."),
  component: ProjectsView,
});
