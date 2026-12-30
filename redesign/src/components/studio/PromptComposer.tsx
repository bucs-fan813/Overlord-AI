import { ArrowUp, FileText, Loader2, Paperclip, X } from "lucide-react";
import { useRef, type ReactNode, type Ref } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Attachment } from "@/services/types";

export interface ComposerAttachment extends Attachment {
  id: string;
  /** Object URL for a local preview. Never uploaded. */
  previewUrl: string | null;
}

let attachmentCounter = 0;

export function filesToAttachments(files: FileList | null): ComposerAttachment[] {
  if (!files) return [];
  return Array.from(files).map((file) => {
    const isImage = file.type.startsWith("image/");
    return {
      id: `att-${attachmentCounter++}`,
      name: file.name,
      kind: isImage ? "image" : "file",
      previewUrl: isImage ? URL.createObjectURL(file) : null,
    };
  });
}

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  placeholder,
  busy = false,
  attachments,
  onAttachmentsChange,
  controls,
  leadingChips,
  submitLabel = "Send",
  submitText,
  inputRef,
  attachLabel = "Attach a file",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  busy?: boolean;
  attachments: ComposerAttachment[];
  onAttachmentsChange: (next: ComposerAttachment[]) => void;
  controls?: ReactNode;
  leadingChips?: ReactNode;
  submitLabel?: string;
  /** Shows a text button instead of the round arrow. */
  submitText?: string;
  inputRef?: Ref<HTMLTextAreaElement>;
  attachLabel?: string;
  className?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const canSubmit = value.trim().length > 0 && !busy;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
      className={cn(
        "rounded-xl border bg-card shadow-panel transition-colors focus-within:border-ring/60",
        className,
      )}
    >
      {attachments.length > 0 || leadingChips ? (
        <div className="flex flex-wrap gap-2 px-3 pt-3">
          {leadingChips}
          {attachments.map((a) => (
            <span key={a.id} className="flex items-center gap-2 rounded-md border bg-background py-1 pl-1 pr-1.5 text-xs">
              {a.previewUrl ? (
                <img src={a.previewUrl} alt="" className="size-6 rounded-sm object-cover" />
              ) : (
                <FileText className="ml-1 size-4 text-muted-foreground" aria-hidden />
              )}
              <span className="max-w-40 truncate">{a.name}</span>
              <button
                type="button"
                aria-label={`Remove ${a.name}`}
                onClick={() => onAttachmentsChange(attachments.filter((x) => x.id !== a.id))}
                className="rounded-sm text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <textarea
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (canSubmit) onSubmit();
          }
        }}
        rows={2}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field-sizing-content block max-h-48 min-h-14 w-full resize-none bg-transparent px-4 pt-3.5 text-[15px] leading-relaxed outline-hidden placeholder:text-muted-foreground"
      />

      <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2.5 pt-1">
        <input
          ref={fileRef}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            onAttachmentsChange([...attachments, ...filesToAttachments(e.target.files)]);
            e.target.value = "";
          }}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled aria-label="Attachments unavailable"
              className="text-muted-foreground"
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{attachLabel}. Files stay in this browser.</TooltipContent>
        </Tooltip>
        {controls}
        <div className="ml-auto">
          {submitText ? (
            <Button type="submit" size="sm" disabled={!canSubmit} className="h-8">
              {busy ? <Loader2 className="animate-spin" /> : null}
              {submitText}
            </Button>
          ) : (
            <Button type="submit" size="icon-sm" disabled={!canSubmit} aria-label={submitLabel} className="rounded-full">
              {busy ? <Loader2 className="animate-spin" /> : <ArrowUp />}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
