"use client";

import { REACTIONS, type Session } from "@patchwork/sync";
import { SmilePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { IconButton } from "./icon-button";

interface Floating {
  id: number;
  emoji: string;
  name: string;
  /** Horizontal position, so that several at once do not overlap. */
  offset: number;
}

export function Reactions({ session }: { session: Session }) {
  const [open, setOpen] = useState(false);
  const [floating, setFloating] = useState<Floating[]>([]);
  const nextId = useRef(0);

  useEffect(
    () =>
      session.on("reaction", (emoji, { name }) => {
        const id = nextId.current++;
        setFloating((list) => [...list.slice(-19), { id, emoji, name, offset: (id * 37) % 120 }]);
      }),
    [session],
  );

  return (
    <div className="no-print relative" onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <IconButton icon={SmilePlus} label="React" aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <div
          role="group"
          aria-label="Reactions"
          className="absolute top-full right-0 z-30 mt-1 flex rounded-lg border border-line bg-sheet p-1 shadow-lg"
        >
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              aria-label={`Send ${emoji}`}
              className="size-9 rounded-md text-xl hover:bg-ink/8"
              onClick={() => session.react(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      <div className="pointer-events-none fixed right-10 bottom-10 z-40" aria-live="polite">
        {floating.map(({ id, emoji, name, offset }) => (
          <p
            key={id}
            className="reaction"
            style={{ right: offset }}
            onAnimationEnd={() => setFloating((list) => list.filter((r) => r.id !== id))}
          >
            <span className="text-4xl">{emoji}</span>
            <span className="rounded bg-ink px-1.5 text-xs whitespace-nowrap text-paper">{name}</span>
          </p>
        ))}
      </div>
    </div>
  );
}
