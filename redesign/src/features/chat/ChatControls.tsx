import { Image, MessageSquare, ScanSearch } from "lucide-react";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ToolMode } from "@/services/types";

const MODES: { id: ToolMode; label: string; icon: typeof Image }[] = [
  { id: "converse", label: "Converse", icon: MessageSquare },
  { id: "image", label: "Image", icon: Image },
  { id: "analyze", label: "Analyze", icon: ScanSearch },
];

export function ChatControls({
  modelId,
  onModelChange,
  toolMode,
  onToolModeChange,
}: {
  modelId: string;
  onModelChange: (id: string) => void;
  toolMode: ToolMode;
  onToolModeChange: (mode: ToolMode) => void;
}) {
  return (
    <>
      <ModelSelect task={toolMode==="image"?"image":"chat"} includeAuto value={modelId} onChange={onModelChange} className="w-auto max-w-44 border-0 bg-transparent shadow-none hover:bg-accent" />
      <ToggleGroup
        type="single"
        size="sm"
        value={toolMode}
        onValueChange={(v) => {
          if (v) {onModelChange("auto");onToolModeChange(v as ToolMode);}
        }}
        aria-label="Tool"
        className="gap-0.5 rounded-md bg-muted/60 p-0.5"
      >
        {MODES.map((m) => (
          <ToggleGroupItem
            key={m.id} disabled={m.id==="analyze"}
            value={m.id}
            aria-label={m.label}
            className="h-7 gap-1.5 px-2 text-xs text-muted-foreground data-[state=on]:bg-background data-[state=on]:text-foreground data-[state=on]:shadow-xs"
          >
            <m.icon className="size-3.5" />
            <span className="hidden sm:inline">{m.label}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </>
  );
}
