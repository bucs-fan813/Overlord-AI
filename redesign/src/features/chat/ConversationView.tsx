import { PerformanceInspector } from "@/features/telemetry/PerformanceInspector";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Copy, FileText, MessageSquareDashed, RefreshCw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApertureMark } from "@/components/shell/Wordmark";
import { EmptyState } from "@/components/studio/EmptyState";
import { PromptComposer, type ComposerAttachment } from "@/components/studio/PromptComposer";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ratioToCss } from "@/lib/format";
import { inspectedAsset } from "@/lib/studio-ui";
import { cn } from "@/lib/utils";
import { studio } from "@/services";
import { useConversation, useModelDefaults, useModels } from "@/services/queries";
import { AUTO_MODEL, type ChatMessage, type ToolMode } from "@/services/types";
import { ChatControls } from "./ChatControls";

const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");

function AssistantTurn({ message, conversationId, modelName }: { message: ChatMessage; conversationId: string; modelName: string }) {
  const retry = (modelId?: string) => studio.chat.retryMessage(conversationId, message.id, modelId).catch(fail);

  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
      <ApertureMark className="mt-0.5 size-6" />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">
          {modelName} · <span>local output</span>
        </p>

        {message.status === "pending" ? (
          <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <span className="flex gap-1" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-1.5 rounded-full bg-primary"
                  style={{ animation: "pulse-dot 1.2s infinite", animationDelay: `${i * 0.18}s` }}
                />
              ))}
            </span>
            {message.text} <Button size="sm" variant="ghost" onClick={()=>studio.jobs.cancel(message.id).catch(fail)}>Cancel</Button>
          </div>
        ) : message.status === "error" ? (
          <div role="alert" className="mt-2 rounded-lg border border-destructive/40 bg-destructive/8 p-3.5">
            <p className="flex items-start gap-2 text-sm">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
              <span>{message.error ?? "Generation failed."}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2 pl-6">
              <Button size="sm" variant="secondary" onClick={() => void retry(AUTO_MODEL)}>
                <RefreshCw />
                Retry with Auto
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void retry()}>
                Retry same model
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed">{message.text}</p>
            {message.assets.length > 0 ? (
              <div className={cn("mt-3 grid gap-2", message.assets.length > 1 ? "sm:grid-cols-2" : "max-w-md")}>
                {message.assets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => inspectedAsset.set(asset.id)}
                    aria-label={`Open ${asset.title}`}
                    className="group overflow-hidden rounded-lg bg-muted ring-1 ring-border"
                    style={{ aspectRatio: ratioToCss(asset.aspectRatio) }}
                  >
                    <img
                      src={asset.url}
                      alt={asset.title}
                      className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </button>
                ))}
              </div>
            ) : null}
            <div className="mt-2 flex gap-1 text-muted-foreground">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  navigator.clipboard?.writeText(message.text).then(
                    () => toast("Copied"),
                    () => toast.error("Copying is blocked in this browser"),
                  );
                }}
              >
                <Copy />
                Copy
              </Button>
              <Button variant="ghost" size="xs" onClick={() => void retry()}>
                <RefreshCw />
                Regenerate
              </Button>
              {message.assets.length > 0 ? (
                <Button variant="ghost" size="xs" asChild>
                  <Link to="/images">Open Images</Link>
                </Button>
              ) : null}
            </div>
          </>
        )}
        <PerformanceInspector jobId={message.id} duration={message.durationSec} tps={message.generationTps} active={message.status==="pending"}/>
      </div>
    </div>
  );
}

function UserTurn({ message }: { message: ChatMessage }) {
  return (
    <div className="flex flex-col items-end gap-1.5">
      {message.attachments.length > 0 ? (
        <div className="flex flex-wrap justify-end gap-1.5">
          {message.attachments.map((a, i) => (
            <span key={`${a.name}-${i}`} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs text-muted-foreground">
              <FileText className="size-3.5" aria-hidden />
              <span className="max-w-40 truncate">{a.name}</span>
            </span>
          ))}
        </div>
      ) : null}
      <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-secondary px-4 py-2.5 text-[15px] leading-relaxed text-secondary-foreground">
        {message.text}
      </p>
    </div>
  );
}

export function ConversationView({ conversationId }: { conversationId: string }) {
  const { data: conversation, isPending } = useConversation(conversationId);
  const { data: defaults } = useModelDefaults();
  const { data: models = [] } = useModels();
  const [text, setText] = useState("");
  const [toolMode, setToolMode] = useState<ToolMode>("converse");
  const [pickedModel, setPickedModel] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const endRef = useRef<HTMLDivElement>(null);
  const modelId = pickedModel ?? defaults?.chat ?? AUTO_MODEL;
  const messages = conversation?.messages ?? [];
  const last = messages[messages.length - 1];
  const waiting = last?.status === "pending";
  const scrollKey = `${messages.length}:${last?.status ?? ""}`;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [scrollKey]);

  if (isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-6" aria-busy="true">
        <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
      </div>
    );
  }

  if (!conversation) {
    return (
      <EmptyState
        className="h-full"
        icon={MessageSquareDashed}
        title="This session isn't here"
        description="This chat is no longer visible here."
        action={
          <Button asChild size="sm">
            <Link to="/">Start a new session</Link>
          </Button>
        }
      />
    );
  }

  const send = () => {
    const input = { text, modelId, toolMode, attachments: attachments.map(({ name, kind }) => ({ name, kind })) };
    setText("");
    setAttachments([]);
    studio.chat.sendMessage(conversation.id, input).catch(e=>{setText(t=>t||input.text);fail(e)});
  };

  const nameOf = (id: string) => (id === AUTO_MODEL ? "Auto" : (models.find((m) => m.id === id)?.name ?? (id.startsWith("magnitude:") ? "Magnitude" : id)));

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-6 pt-6 sm:px-6">
          <div className="flex items-center justify-between gap-3 border-b pb-4">
            <h2 className="truncate font-display text-xl">{conversation.title}</h2>
            <Button
              variant="ghost"
              size="icon-sm"
              asChild
              aria-label="Hide chat in this browser"
              className="shrink-0 text-muted-foreground"
              onClick={() => {
                studio.chat.deleteConversation(conversation.id).then(() => toast("Chat hidden in this browser"), fail);
              }}
            >
              <Link to="/">
                <Trash2 />
              </Link>
            </Button>
          </div>
          <div className="mt-6 space-y-7" aria-live="polite">
            {messages.map((m) =>
              m.role === "user" ? (
                <UserTurn key={m.id} message={m} />
              ) : (
                <AssistantTurn key={m.id} message={m} conversationId={conversation.id} modelName={nameOf(m.modelId)} />
              ),
            )}
          </div>
          <div ref={endRef} />
        </div>
      </div>

      <div className="shrink-0 bg-background px-4 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <PromptComposer
            value={text}
            onChange={setText}
            onSubmit={send}
            busy={waiting}
            placeholder="Reply, refine, or ask for another direction…"
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            controls={
              <ChatControls modelId={modelId} onModelChange={setPickedModel} toolMode={toolMode} onToolModeChange={setToolMode} />
            }
          />
          <p className="mt-2 text-center text-xs text-muted-foreground">
            Each prompt runs independently. Chat grouping is local to this browser.
          </p>
        </div>
      </div>
    </div>
  );
}
