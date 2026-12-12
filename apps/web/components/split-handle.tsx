"use client";

import type { KeyboardEvent, PointerEvent } from "react";
import { updateSettings, useSettings } from "@/lib/settings";

const MIN = 25;
const MAX = 75;
const clamp = (value: number) => Math.min(MAX, Math.max(MIN, Math.round(value * 10) / 10));

/** Divider between editor and preview. Drag it, use the arrow keys, or double-click to reset. */
export function SplitHandle() {
  const { split } = useSettings();

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { left, width } = event.currentTarget.parentElement!.getBoundingClientRect();
    updateSettings({ split: clamp(((event.clientX - left) / width) * 100) });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -2, ArrowRight: 2 }[event.key];
    if (!step) return;
    event.preventDefault();
    updateSettings({ split: clamp(split + step) });
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize editor and preview"
      aria-valuenow={Math.round(split)}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      tabIndex={0}
      className="no-print relative z-[5] w-px shrink-0 cursor-col-resize touch-none bg-line transition-colors after:absolute after:inset-y-0 after:-inset-x-1.5 hover:bg-indigo focus-visible:bg-indigo max-md:hidden"
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      onDoubleClick={() => updateSettings({ split: 50 })}
    />
  );
}
