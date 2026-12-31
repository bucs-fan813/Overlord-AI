import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import harborRaw from "@/assets/samples/harbor-dusk.jpg";
import amberRaw from "@/assets/samples/amber-bottle.jpg";
import ceramicistRaw from "@/assets/samples/ceramicist-portrait.jpg";
import cabinRaw from "@/assets/samples/snow-cabin.jpg";
import { ApertureMark } from "@/components/shell/Wordmark";
import { PromptComposer, type ComposerAttachment } from "@/components/studio/PromptComposer";
import { Skeleton } from "@/components/ui/skeleton";
import { timeAgo } from "@/lib/format";
import { activeProjectPref } from "@/lib/studio-ui";
import { studio } from "@/services";
import { useConversations, useModelDefaults } from "@/services/queries";
import { AUTO_MODEL, type ToolMode } from "@/services/types";
import { MagnitudeSetup } from "../models/MagnitudeSetup";
import { ChatControls } from "./ChatControls";
import { newSessionSignal } from "./chat-ui";

const [amber,cabin,ceramicist,harbor]=[amberRaw,cabinRaw,ceramicistRaw,harborRaw].map(data=>{
 if (!data.startsWith("data:")) return data
 const bytes=Uint8Array.from(atob(data.split(",")[1]!),c=>c.charCodeAt(0))
 return URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}))
}) as [string,string,string,string]
const WORKFLOWS: { title: string; hint: string; image: string; prompt: string; mode: ToolMode }[] = [
  {
    title: "Storyboard a title sequence",
    hint: "Establishing frames with a consistent mood",
    image: harbor,
    prompt: "Storyboard three establishing frames for a slow, foggy title sequence with one warm light source.",
    mode: "image",
  },
  {
    title: "Explore still-life lighting",
    hint: "Hard light, long shadows, one hero object",
    image: amber,
    prompt: "Explore hard-light still-life setups for an amber glass bottle on stone.",
    mode: "image",
  },
  {
    title: "Develop a portrait series",
    hint: "Keep a subject consistent across frames",
    image: ceramicist,
    prompt: "Plan a five-frame portrait series of a ceramicist at work, from wide to detail.",
    mode: "converse",
  },
];

export function ChatHome() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [toolMode, setToolMode] = useState<ToolMode>("converse");
  const [pickedModel, setPickedModel] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const { data: defaults } = useModelDefaults();
  const { data: conversations, isPending } = useConversations();
  const modelId = pickedModel ?? (toolMode==="image"?defaults?.image:defaults?.chat) ?? AUTO_MODEL;
  const newSession = newSessionSignal.use();

  useEffect(() => {
    if (newSession === 0) return;
    setText("");
    setAttachments([]);
    inputRef.current?.focus();
  }, [newSession]);

  const submit = async () => {
    setBusy(true);
    try {
      const conversation = await studio.chat.createConversation({ projectId: activeProjectPref.get() });
      await studio.chat.sendMessage(conversation.id, {
        text,
        modelId,
        toolMode,
        attachments: attachments.map(({ name, kind }) => ({ name, kind })),
      });
      await navigate({ to: "/chat/$conversationId", params: { conversationId: conversation.id } });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start the session");
      setBusy(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col justify-center px-4 py-10 sm:px-6">
        <div className="flex flex-col items-center text-center">
          <ApertureMark className="size-10 rounded-xl" />
          <h2 className="mt-5 font-display text-3xl">What are we making today?</h2>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            Ask a question or create an image on your local worker.
          </p>
        </div>

        {defaults?.chat === AUTO_MODEL && <MagnitudeSetup firstRun />}
        <PromptComposer
          className="mt-8"
          inputRef={inputRef}
          value={text}
          onChange={setText}
          onSubmit={() => void submit()}
          busy={busy}
          placeholder="Describe a scene, ask a question, or brief a shot…"
          attachments={attachments}
          onAttachmentsChange={setAttachments}
          controls={
            <ChatControls modelId={modelId} onModelChange={setPickedModel} toolMode={toolMode} onToolModeChange={setToolMode} />
          }
        />

        <section className="mt-10" aria-labelledby="workflows-heading">
          <h3 id="workflows-heading" className="label-caps">
            Start from a workflow
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {WORKFLOWS.map((w) => (
              <button
                key={w.title}
                type="button"
                onClick={() => {
                  setText(w.prompt);
                  setToolMode(w.mode); setPickedModel("auto");
                  inputRef.current?.focus();
                }}
                className="group flex items-center gap-3 rounded-lg border bg-surface p-2 text-left transition-colors hover:border-ring/50 hover:bg-accent/40"
              >
                <img src={w.image} alt="" className="size-14 shrink-0 rounded-md object-cover" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{w.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{w.hint}</span>
                </span>
              </button>
            ))}
            <Link
              to="/video"
              className="group flex items-center gap-3 rounded-lg border bg-surface p-2 text-left transition-colors hover:border-ring/50 hover:bg-accent/40"
            >
              <img src={cabin} alt="" className="size-14 shrink-0 rounded-md object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">Turn a still into a motion shot</span>
                <span className="block truncate text-xs text-muted-foreground">Video · unavailable</span>
              </span>
              <ArrowUpRight className="mr-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="recent-heading">
          <h3 id="recent-heading" className="label-caps">
            Recent sessions
          </h3>
          <div className="mt-3 divide-y rounded-lg border">
            {isPending ? (
              [0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 p-3">
                  <Skeleton className="size-10 rounded-md" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                </div>
              ))
            ) : !conversations || conversations.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">Sessions you start will appear here.</p>
            ) : (
              conversations.slice(0, 4).map((c) => (
                <Link
                  key={c.id}
                  to="/chat/$conversationId"
                  params={{ conversationId: c.id }}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3 transition-colors first:rounded-t-lg last:rounded-b-lg hover:bg-accent/40"
                >
                  {c.thumbnailUrl ? (
                    <img src={c.thumbnailUrl} alt="" className="size-10 rounded-md object-cover" />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-md bg-muted text-muted-foreground">
                      <MessageSquare className="size-4" aria-hidden />
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{c.preview}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(c.updatedAt)}</span>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
