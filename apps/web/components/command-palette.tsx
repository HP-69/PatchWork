"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { filterCommands } from "@/lib/filter-commands";
import { Dialog } from "./dialog";
import type { MenuItem } from "./menu";

export function CommandPalette({ commands, onClose }: { commands: MenuItem[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const matches = filterCommands(commands, query);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (command: MenuItem | undefined) => {
    if (!command) return;
    onClose();
    command.onSelect();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && matches.length) {
      event.preventDefault();
      setActive((active + step + matches.length) % matches.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(matches[active]);
    }
  };

  return (
    <Dialog title="Commands" hideTitle onClose={onClose} className="mt-[12vh] max-w-lg">
      <input
        autoFocus
        role="combobox"
        aria-expanded="true"
        aria-controls="command-list"
        aria-activedescendant={matches[active] && `command-${active}`}
        aria-label="Find a command"
        placeholder="Find a command"
        className="w-full border-b border-line bg-transparent px-4 py-3 outline-none placeholder:text-muted"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <ul ref={list} id="command-list" role="listbox" className="max-h-80 overflow-y-auto p-1.5">
        {matches.map((command, i) => (
          <li
            key={command.label}
            id={`command-${i}`}
            role="option"
            aria-selected={i === active}
            className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm aria-selected:bg-indigo aria-selected:text-on-indigo"
            onPointerMove={() => setActive(i)}
            onClick={() => run(command)}
          >
            <command.icon size={16} aria-hidden="true" />
            {command.label}
          </li>
        ))}
      </ul>
      {!matches.length && <p className="px-4 pb-4 text-sm text-muted">No command matches that.</p>}
    </Dialog>
  );
}
