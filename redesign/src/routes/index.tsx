import { createFileRoute } from "@tanstack/react-router";
import { ChatHome } from "@/features/chat/ChatHome";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/")({
  head: () => pageHead("Chat", "Start a creative session: brief an idea, attach a reference, or begin from a workflow."),
  component: ChatHome,
});
