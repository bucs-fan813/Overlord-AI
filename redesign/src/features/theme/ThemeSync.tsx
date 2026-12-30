import { useEffect } from "react";
import { applyTheme, reduceMotionPref, resolveTheme, themePref } from "./theme";

/** Keeps <html> in step with the saved appearance preferences on every route. */
export function ThemeSync() {
  const preference = themePref.use();
  const reduceMotion = reduceMotionPref.use();

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyTheme(resolveTheme(preference, media.matches));
    update();
    if (preference !== "system") return undefined;
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [preference]);

  useEffect(() => {
    if (reduceMotion) document.documentElement.dataset["motion"] = "reduced";
    else delete document.documentElement.dataset["motion"];
  }, [reduceMotion]);

  return null;
}
