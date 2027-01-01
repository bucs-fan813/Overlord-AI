import { telemetryPref, type TelemetryDisplay } from "@/lib/studio-ui";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/studio/EmptyState";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { THEME_OPTIONS, reduceMotionPref, themePref, type ThemeOption } from "@/features/theme/theme";
import { cn } from "@/lib/utils";
import { studio } from "@/services";

function Swatch({ colors, className }: { colors: ThemeOption["swatch"]; className?: string }) {
  const [bg, panel, border, accent, text] = colors;
  return (
    <span className={cn("flex h-full gap-1.5 p-2", className)} style={{ backgroundColor: bg }}>
      <span className="w-1/4 rounded-sm" style={{ backgroundColor: panel, border: `1px solid ${border}` }} />
      <span className="flex flex-1 flex-col justify-between rounded-sm p-1.5" style={{ backgroundColor: panel, border: `1px solid ${border}` }}>
        <span className="h-1 w-2/3 rounded-full" style={{ backgroundColor: text }} />
        <span className="h-1 w-1/2 rounded-full" style={{ backgroundColor: border }} />
        <span className="h-2 w-1/3 self-end rounded-sm" style={{ backgroundColor: accent }} />
      </span>
    </span>
  );
}

export function SettingsView() {
  const theme = themePref.use();
  const reduceMotion = reduceMotionPref.use();
  const telemetry = telemetryPref.use();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
        <PageHeader title="Settings" description="Preferences are saved in this browser and apply on every screen." />

        <section className="mt-8" aria-labelledby="appearance-heading">
          <h3 id="appearance-heading" className="text-sm font-medium">
            Appearance
          </h3>
          <div role="radiogroup" aria-labelledby="appearance-heading" className="mt-3 grid gap-3 sm:grid-cols-2">
            {THEME_OPTIONS.map((option) => {
              const selected = option.id === theme;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "relative cursor-pointer rounded-lg border bg-surface p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                    selected ? "border-primary" : "hover:border-ring/50",
                  )}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={option.id}
                    checked={selected}
                    onChange={() => themePref.set(option.id)}
                    className="sr-only"
                  />
                  <span className="flex h-20 overflow-hidden rounded-md ring-1 ring-border">
                    <Swatch colors={option.swatch} className="flex-1" />
                    {option.altSwatch ? <Swatch colors={option.altSwatch} className="flex-1" /> : null}
                  </span>
                  <span className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{option.name}</span>
                    {selected ? <Check className="size-4 text-primary" aria-hidden /> : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
                </label>
              );
            })}
          </div>
        </section>

        <section className="mt-10 flex items-center justify-between gap-6 border-t pt-6">
          <div>
            <Label htmlFor="reduce-motion" className="text-sm font-medium">
              Reduce motion
            </Label>
            <p className="mt-0.5 text-xs text-muted-foreground">Turns off transitions and preview animation.</p>
          </div>
          <Switch id="reduce-motion" checked={reduceMotion} onCheckedChange={(v) => reduceMotionPref.set(v)} />
        </section>

        <section className="mt-6 border-t pt-6">
          <h3 className="text-sm font-medium">Performance telemetry</h3>
          <p className="mt-1 text-xs text-muted-foreground">Default per-run display. Local recording continues regardless of this setting.</p>
          <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-label="Performance display">
            {(["hidden","summary","expanded"] as TelemetryDisplay[]).map(mode=>
              <label key={mode} className="flex items-center gap-2 text-sm capitalize">
                <input type="radio" name="telemetry" value={mode} checked={telemetry===mode} onChange={()=>telemetryPref.set(mode)}/>{mode}
              </label>)}
          </div>
        </section>
        <section className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-6">
          <div className="min-w-0">
            <h3 className="text-sm font-medium">Private workspace</h3>
<p className="text-sm text-muted-foreground">Project names, favorites, model defaults and chat groupings are stored in this browser. Use Controls for advanced generation, workflows and administration.</p></div>
<a href="/#control" target="_blank" rel="noopener">Open controls</a></section>
      </div>
    </div>
  );
}
