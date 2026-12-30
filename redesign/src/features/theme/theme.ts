import { createPref } from "@/lib/prefs";

export const THEME_PREFERENCES = ["obsidian", "atelier", "nextgen", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = Exclude<ThemePreference, "system">;

export const THEME_STORAGE_KEY = "overwatch.theme";
export const MOTION_STORAGE_KEY = "overwatch.reduce-motion";
const DARK_THEMES: readonly ResolvedTheme[] = ["obsidian", "nextgen"];

export function parseThemePreference(raw: unknown): ThemePreference {
  return THEME_PREFERENCES.includes(raw as ThemePreference) ? (raw as ThemePreference) : "obsidian";
}

/** "System" follows the device: Obsidian when it prefers dark, Modern Atelier when light. */
export function resolveTheme(preference: ThemePreference, deviceIsDark: boolean): ResolvedTheme {
  if (preference === "system") return deviceIsDark ? "obsidian" : "atelier";
  return preference;
}

export function applyTheme(theme: ResolvedTheme, root: HTMLElement = document.documentElement) {
  root.dataset["theme"] = theme;
  root.classList.toggle("dark", DARK_THEMES.includes(theme));
}

export const themePref = createPref<ThemePreference>(
  THEME_STORAGE_KEY,
  "obsidian",
  parseThemePreference,
);
export const reduceMotionPref = createPref<boolean>(MOTION_STORAGE_KEY, false, (raw) => raw === true);

/**
 * Runs before first paint (inlined in <head>) so a reload on any route shows the saved
 * theme without a flash. Mirrors resolveTheme/applyTheme above.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var p="obsidian";var r=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(r){p=JSON.parse(r)}if(["obsidian","atelier","nextgen","system"].indexOf(p)<0){p="obsidian"}var t=p==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"obsidian":"atelier"):p;d.dataset.theme=t;d.classList.toggle("dark",t!=="atelier");if(localStorage.getItem(${JSON.stringify(
  MOTION_STORAGE_KEY,
)})==="true"){d.dataset.motion="reduced"}}catch(e){}})();`;

export interface ThemeOption {
  id: ThemePreference;
  name: string;
  description: string;
  /** Preview swatches: background, panel, border, accent, text. */
  swatch: [string, string, string, string, string];
  /** Second half of the preview, used by System. */
  altSwatch?: [string, string, string, string, string];
}

const OBSIDIAN: ThemeOption["swatch"] = ["#101114", "#1C1E24", "#30343E", "#8B9DFF", "#F1F3F5"];
const ATELIER: ThemeOption["swatch"] = ["#F6F3EE", "#FFFDF9", "#DDD6CB", "#8A4F36", "#2B2926"];
const NEXTGEN: ThemeOption["swatch"] = ["#070B14", "#111A2B", "#22304A", "#5FD4E6", "#E6EEF7"];

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: "obsidian",
    name: "Obsidian",
    description: "Graphite surfaces with a muted periwinkle accent. The default.",
    swatch: OBSIDIAN,
  },
  {
    id: "atelier",
    name: "Modern Atelier",
    description: "Warm off-white paper, clay accent and a serif display face.",
    swatch: ATELIER,
  },
  {
    id: "nextgen",
    name: "Next-Gen",
    description: "Deep midnight with restrained cyan and crisper corners.",
    swatch: NEXTGEN,
  },
  {
    id: "system",
    name: "System",
    description: "Follows this device: Obsidian in dark mode, Modern Atelier in light.",
    swatch: OBSIDIAN,
    altSwatch: ATELIER,
  },
];
