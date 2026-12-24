"use client";

import { useEffect } from "react";

/** Lets a document you have opened before load again without a network. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(({ active }) => {
        // On a first visit, these loaded before the worker existed to see them.
        const files = performance.getEntriesByType("resource").map((entry) => entry.name);
        const urls = files.filter((url) => url.startsWith(`${location.origin}/_next/static/`));
        active?.postMessage({ type: "cache", urls: [location.href, ...urls] });
      })
      .catch((error) => console.warn("Offline page loading is unavailable:", error));
  }, []);
  return null;
}
