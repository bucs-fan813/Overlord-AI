import { createPref, createSignal } from "@/lib/prefs";

/** The project new work is filed under. null means "no project". */
export const activeProjectPref = createPref<string | null>("overwatch.active-project", "p-nocturne", (raw) =>
  typeof raw === "string" ? raw : null,
);

/** Asset shown in the inspector overlay, from any route. */
export const inspectedAsset = createSignal<string | null>(null);

/** Asset picked with "Use as reference", consumed by Images and Video. */
export const referenceAsset = createSignal<string | null>(null);

export type TelemetryDisplay = "hidden" | "summary" | "expanded";
export const telemetryPref = createPref<TelemetryDisplay>("overwatch.telemetry-display", "summary",
  (raw) => raw === "hidden" || raw === "expanded" ? raw : "summary");
