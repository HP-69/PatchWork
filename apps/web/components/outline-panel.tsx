"use client";

import { useMemo } from "react";
import { outline } from "@/lib/outline";
import { SidePanel } from "./side-panel";

export function OutlinePanel({
  text,
  currentLine,
  onSelect,
  onClose,
}: {
  text: string;
  currentLine: number;
  onSelect: (line: number) => void;
  onClose: () => void;
}) {
  const headings = useMemo(() => outline(text), [text]);
  const top = Math.min(...headings.map((h) => h.level));
  const current = headings.findLast((h) => h.line <= currentLine);
  return (
    <SidePanel title="Outline" onClose={onClose} className="max-w-72">
      {headings.length ? (
        <ul className="flex-1 overflow-y-auto p-2">
          {headings.map((heading) => (
            <li key={heading.line}>
              <button
                className="w-full truncate rounded-md py-1 pr-2 text-left text-sm hover:bg-ink/8 aria-[current]:font-semibold aria-[current]:text-indigo"
                style={{ paddingLeft: `${(heading.level - top) * 14 + 10}px` }}
                aria-current={heading === current || undefined}
                onClick={() => onSelect(heading.line)}
              >
                {heading.title}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-4 text-sm text-muted">Start a line with # to add a heading.</p>
      )}
    </SidePanel>
  );
}
