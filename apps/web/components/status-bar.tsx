"use client";

import { useMemo } from "react";
import { textStats } from "@/lib/text-stats";

export interface CursorInfo {
  line: number;
  column: number;
  /** Selected text, or an empty string. */
  selected: string;
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

/** `text` may lag behind the editor slightly, because counting is not urgent. */
export function StatusBar({ text, cursor }: { text: string; cursor: CursorInfo }) {
  const total = useMemo(() => textStats(text), [text]);
  const selection = useMemo(() => textStats(cursor.selected), [cursor.selected]);
  return (
    <footer className="no-print flex h-7 shrink-0 items-center gap-4 overflow-hidden border-t border-line bg-sheet px-4 text-xs whitespace-nowrap text-muted tabular-nums">
      <span>
        Line {cursor.line}, column {cursor.column}
      </span>
      <span className="flex-1">{selection.words > 0 && `${plural(selection.words, "word")} selected`}</span>
      <span>{plural(total.words, "word")}</span>
      <span className="hidden sm:inline">{plural(total.characters, "character")}</span>
      {total.minutes > 0 && <span className="hidden sm:inline">{total.minutes} min read</span>}
    </footer>
  );
}
