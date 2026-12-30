import { ChevronDown, Shuffle } from "lucide-react";
import { ModelSelect } from "@/components/studio/ModelSelect";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ASPECT_RATIOS, type AspectRatio } from "@/services/types";

export interface ImageSettingsValue {
  modelId: string;
  aspectRatio: AspectRatio;
  count: number;
  seed: string;
  steps: number;
  guidance: number;
  negativePrompt: string;
}

export const DEFAULT_IMAGE_SETTINGS: Omit<ImageSettingsValue, "modelId"> = {
  aspectRatio: "1:1",
  count: 1,
  seed: "",
  steps: 1,
  guidance: 1,
  negativePrompt: "",
};

const itemClass =
  "h-8 flex-1 rounded-md border border-transparent px-0 text-xs text-muted-foreground data-[state=on]:border-ring/60 data-[state=on]:bg-accent data-[state=on]:text-foreground";

export function ImageSettings({
  value,
  onChange,
}: {
  value: ImageSettingsValue;
  onChange: (patch: Partial<ImageSettingsValue>) => void;
}) {
  return (
    <div className="space-y-6 p-4">
      <div className="space-y-2">
        <Label htmlFor="image-model">Model</Label>
        <ModelSelect id="image-model" task="image" value={value.modelId} onChange={(modelId) => onChange({ modelId })} className="h-9 w-full text-sm" />
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">One 512 × 512 image · guidance 1 · about five minutes per step on CPU</p><Label htmlFor="image-seed">Seed</Label>
        <div className="flex gap-2">
          <Input
            id="image-seed"
            inputMode="numeric"
            placeholder="Random"
            value={value.seed}
            onChange={(e) => onChange({ seed: e.target.value.replace(/\D/g, "").slice(0, 9) })}
            className="font-mono text-sm"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Randomize seed"
            onClick={() => onChange({ seed: String(Math.floor(Math.random() * 900_000) + 100_000) })}
          >
            <Shuffle />
          </Button>
        </div>
      </div>

      <Label htmlFor="steps">Steps</Label>
      <select id="steps" className="rounded border bg-background p-2" value={value.steps} onChange={e=>onChange({steps:Number(e.target.value)})}>
      {[1,2,3,4].map(i=><option key={i}>{i}</option>)}</select>
      <p className="text-xs text-muted-foreground">Start with one step. Longer runs may time out.</p>
    </div>
  );
}
