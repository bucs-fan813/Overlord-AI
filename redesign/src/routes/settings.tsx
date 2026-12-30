import { createFileRoute } from "@tanstack/react-router";
import { SettingsView } from "@/features/settings/SettingsView";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/settings")({
  head: () => pageHead("Settings", "Appearance and local data preferences."),
  component: SettingsView,
});
