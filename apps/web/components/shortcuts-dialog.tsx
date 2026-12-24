"use client";

import { useEffect, useState } from "react";
import { Dialog } from "./dialog";

const SHORTCUTS: [keys: string, action: string][] = [
  ["Mod+K", "Find a command"],
  ["Mod+Z", "Undo your last change"],
  ["Mod+Shift+Z", "Redo"],
  ["Mod+F", "Find and replace"],
  ["Mod+B", "Bold"],
  ["Mod+I", "Italic"],
  ["Mod+E", "Inline code"],
  ["Mod+Shift+X", "Strikethrough"],
  ["Mod+Alt+1", "Large heading (2 and 3 for smaller ones)"],
  ["/", "Insert a block, at the start of a line"],
  [":", "Insert an emoji, followed by its name"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.userAgent)), []);
  const show = (keys: string) =>
    mac ? keys.replace("Mod", "⌘").replace("Shift", "⇧").replace("Alt", "⌥") : keys.replace("Mod", "Ctrl");
  return (
    <Dialog title="Keyboard shortcuts" onClose={onClose}>
      <dl className="divide-y divide-line px-4 py-1 text-sm">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="flex items-center justify-between gap-4 py-2">
            <dt>{action}</dt>
            <dd className="flex gap-1">
              {show(keys)
                .split("+")
                .map((key) => (
                  <kbd
                    key={key}
                    className="min-w-6 rounded border border-line bg-paper px-1.5 py-0.5 text-center font-mono text-xs"
                  >
                    {key}
                  </kbd>
                ))}
            </dd>
          </div>
        ))}
      </dl>
    </Dialog>
  );
}
