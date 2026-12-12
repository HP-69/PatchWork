"use client";

import { useEffect, useState } from "react";

const EVENT = "patchwork:toast";
const SHOW_MS = 3000;

/** Show a short confirmation at the bottom of the screen. */
export function toast(message: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Toaster() {
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);

  useEffect(() => {
    let nextId = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const show = (event: Event) => {
      const id = nextId++;
      setToasts((list) => [...list, { id, message: (event as CustomEvent<string>).detail }]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setToasts((list) => list.filter((t) => t.id !== id));
      }, SHOW_MS);
      timers.add(timer);
    };
    window.addEventListener(EVENT, show);
    return () => {
      window.removeEventListener(EVENT, show);
      timers.forEach(clearTimeout);
    };
  }, []);

  return (
    <div
      aria-live="polite"
      data-testid="toasts"
      className="pointer-events-none fixed inset-x-0 bottom-12 z-50 flex flex-col items-center gap-2"
    >
      {toasts.map(({ id, message }) => (
        <p key={id} className="rounded-md bg-ink px-3.5 py-2 text-sm text-paper shadow-lg">
          {message}
        </p>
      ))}
    </div>
  );
}
