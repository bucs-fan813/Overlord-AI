import { createFileRoute } from "@tanstack/react-router";
import { VideoWorkspace } from "@/features/video/VideoWorkspace";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/video")({
  head: () => pageHead("Video", "Plan shots and queue simulated motion previews."),
  component: VideoWorkspace,
});
