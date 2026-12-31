import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useModels } from "@/services/queries";
import { AUTO_MODEL, modelSupportsTask, type Availability, type TaskKind } from "@/services/types";

export const AVAILABILITY_LABEL: Record<Availability, string> = {
  ready: "Ready",
  standby: "Downloaded · inactive",
  offline: "Active · no compatible worker",
  unsupported: "Not downloaded",
};

export function AvailabilityDot({ availability }: { availability: Availability }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-1.5 shrink-0 rounded-full",
        availability === "ready" && "bg-success",
        availability === "standby" && "bg-warning",
        availability === "offline" && "bg-destructive",
        availability === "unsupported" && "bg-muted-foreground/50",
      )}
    />
  );
}

export function ModelSelect({
  task,
  value,
  onChange,
  includeAuto = false,
  className,
  id,
}: {
  task: TaskKind;
  value: string;
  onChange: (modelId: string) => void;
  includeAuto?: boolean;
  className?: string;
  id?: string;
}) {
  const { data: models = [] } = useModels();
  const options = models.filter((m) => m.availability === "ready" && modelSupportsTask(m, task));
  return (
    <Select disabled={!options.length} value={options.some(m => m.id === value) ? value : includeAuto && options.length ? AUTO_MODEL : ""} onValueChange={onChange}>
      <SelectTrigger {...(id ? { id } : {})} aria-label="Model" className={cn("h-8 gap-1.5 text-xs", className)}>
        <SelectValue placeholder={options.length ? "Choose a model" : "No ready models"} />
      </SelectTrigger>
      <SelectContent>
        {includeAuto ? <SelectItem value={AUTO_MODEL}>Auto</SelectItem> : null}
        {options.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            <span className="flex items-center gap-2">
              <AvailabilityDot availability={m.availability} />
              {m.name}
              {m.availability !== "ready" ? (
                <span className="text-muted-foreground">· {AVAILABILITY_LABEL[m.availability]}</span>
              ) : null}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
