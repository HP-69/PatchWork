"use client";

import type { Session, User } from "@patchwork/sync";
import { useState } from "react";
import { COLORS, saveUser } from "@/lib/local";

const MAX_SHOWN = 4;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => [...word][0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();

function Avatar({ user }: { user: User }) {
  return (
    <span
      className="grid size-7 place-items-center rounded-full border-2 border-sheet text-[11px] font-semibold text-white"
      style={{ backgroundColor: user.color }}
    >
      {initials(user.name)}
    </span>
  );
}

export function People({
  session,
  following,
  onFollow,
}: {
  session: Session;
  /** Client id of the person being followed. */
  following: string | null;
  onFollow: (clientId: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const peers = [...session.peers.values()];
  const { user } = session;

  const update = (change: Partial<User>) => {
    const next = { ...user, ...change };
    session.setUser(next);
    if (next.name.trim()) saveUser(next);
  };

  return (
    <div className="relative flex items-center">
      <ul className="flex -space-x-1.5" aria-label="Also here">
        {peers.slice(0, MAX_SHOWN).map((peer) => (
          <li key={peer.clientId}>
            <button
              className="block rounded-full aria-pressed:ring-2 aria-pressed:ring-ink"
              aria-pressed={peer.clientId === following}
              aria-label={`Follow ${peer.name}`}
              title={`Follow ${peer.name}`}
              onClick={() => onFollow(peer.clientId === following ? null : peer.clientId)}
            >
              <Avatar user={peer} />
            </button>
          </li>
        ))}
      </ul>
      {peers.length > MAX_SHOWN && (
        <span className="ml-1 text-xs text-muted">+{peers.length - MAX_SHOWN}</span>
      )}
      <button
        className="ml-1 rounded-full"
        onClick={() => setEditing(!editing)}
        aria-expanded={editing}
        aria-label={`You are ${user.name}. Change name or color`}
        title={`${user.name} (you)`}
      >
        <Avatar user={user} />
      </button>
      {editing && (
        <form
          className="absolute top-full right-0 z-20 mt-2 w-60 rounded-lg border border-line bg-sheet p-3 shadow-lg"
          onSubmit={(event) => {
            event.preventDefault();
            setEditing(false);
          }}
          onKeyDown={(event) => event.key === "Escape" && setEditing(false)}
        >
          <label className="block text-sm">
            Your name
            <input
              className="field mt-1 w-full"
              value={user.name}
              maxLength={40}
              autoFocus
              onChange={(event) => update({ name: event.target.value })}
            />
          </label>
          <div className="mt-3 flex justify-between" role="group" aria-label="Your color">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className="size-5 rounded-full ring-offset-2 ring-offset-sheet aria-pressed:ring-2 aria-pressed:ring-ink"
                style={{ backgroundColor: color }}
                aria-label={`Color ${color}`}
                aria-pressed={color === user.color}
                onClick={() => update({ color })}
              />
            ))}
          </div>
        </form>
      )}
    </div>
  );
}
