"use client";

import { useEffect } from "react";
import { SETTINGS_KEY, useSettings } from "@/lib/settings";

/** Runs before the first paint, so a chosen theme does not flash the other one first. */
const script = `try{var t=JSON.parse(localStorage.getItem("${SETTINGS_KEY}")).theme;if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export const ThemeScript = () => <script dangerouslySetInnerHTML={{ __html: script }} />;

export function ThemeSync() {
  const { theme } = useSettings();
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (theme === "system") delete dataset.theme;
    else dataset.theme = theme;
  }, [theme]);
  return null;
}
