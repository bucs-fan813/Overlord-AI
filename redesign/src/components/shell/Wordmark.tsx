import { Aperture } from "lucide-react";
import { cn } from "@/lib/utils";

export function ApertureMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-md bg-primary/12 text-primary ring-1 ring-primary/25",
        className,
      )}
    >
      <Aperture className="size-[60%]" strokeWidth={1.6} aria-hidden />
    </span>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <ApertureMark />
      <span className="flex items-baseline gap-1.5 leading-none group-data-[collapsible=icon]:hidden">
        <span className="font-display text-base text-sidebar-accent-foreground">Overwatch</span>
        <span className="label-caps">Studio</span>
      </span>
    </span>
  );
}
