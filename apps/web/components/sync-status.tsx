"use client";

import type { Session } from "@patchwork/sync";
import { Cloud, CloudOff } from "lucide-react";
import { IconButton } from "./icon-button";

export function SyncStatus({ session }: { session: Session }) {
  const { status, pending, paused } = session;
  const online = status === "online";
  const changes = `${pending.toLocaleString()} unsynced ${pending === 1 ? "change" : "changes"}`;
  const label = online
    ? pending
      ? "Syncing…"
      : "Synced"
    : `${status === "connecting" ? "Connecting…" : "Offline"}${pending ? `, ${changes}` : ""}`;
  return (
    <div className="flex items-center gap-1 text-sm">
      <span className={`size-2 rounded-full ${online ? "bg-moss" : "bg-madder"}`} aria-hidden="true" />
      <span role="status" className="ml-1 whitespace-nowrap text-muted">
        {label}
      </span>
      <IconButton
        icon={paused ? CloudOff : Cloud}
        label={paused ? "Go online" : "Work offline"}
        aria-pressed={paused}
        onClick={() => session.setPaused(!paused)}
      />
    </div>
  );
}
