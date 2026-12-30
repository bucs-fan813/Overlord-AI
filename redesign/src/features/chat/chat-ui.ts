import { createSignal } from "@/lib/prefs";

/** Bumped by "New session" so the welcome composer clears and takes focus. */
export const newSessionSignal = createSignal(0);
