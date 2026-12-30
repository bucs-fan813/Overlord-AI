import { createFileRoute } from "@tanstack/react-router";
import { ConversationView } from "@/features/chat/ConversationView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/chat/$conversationId")({
  head: () => pageHead("Session", "A chat session with inline image results."),
  component: ConversationRoute,
});

function ConversationRoute() {
  const { conversationId } = Route.useParams();
  return <ConversationView key={conversationId} conversationId={conversationId} />;
}
