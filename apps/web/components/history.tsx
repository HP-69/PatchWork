"use client";

import { diffLines, type DiffPart } from "@patchwork/crdt";
import type { Session, VersionInfo } from "@patchwork/sync";
import { useMemo, useState } from "react";
import { toast } from "./toast";

const time = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function History({
  session,
  text,
  onClose,
}: {
  session: Session;
  text: string;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [open, setOpen] = useState<{ version: VersionInfo; text: string | null } | null>(null);
  const online = session.status === "online";

  return (
    <aside
      className="absolute inset-y-0 right-0 z-10 flex w-full max-w-md flex-col border-l border-line bg-sheet shadow-xl"
      aria-label="Version history"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 className="font-semibold">{open ? versionName(open.version) : "Versions"}</h2>
        <button className="btn" onClick={open ? () => setOpen(null) : onClose}>
          {open ? "Back" : "Close"}
        </button>
      </div>

      {open ? (
        <VersionDetail
          saved={open.text}
          current={text}
          onRestore={(saved) => {
            session.saveVersion("Before restoring");
            session.restore(saved);
            toast("Version restored. Undo to go back.");
            onClose();
          }}
        />
      ) : (
        <>
          <form
            className="flex gap-2 border-b border-line p-4"
            onSubmit={(event) => {
              event.preventDefault();
              session.saveVersion(name);
              setName("");
              toast("Version saved");
            }}
          >
            <input
              className="field flex-1"
              placeholder="Name (optional)"
              aria-label="Version name"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <button className="btn btn-primary" disabled={!online || !text}>
              Save version
            </button>
          </form>
          {!online && (
            <p className="px-4 pt-3 text-sm text-muted">
              Versions are stored on the server. Reconnect to save or open one.
            </p>
          )}
          {online && !session.versions.length && (
            <p className="px-4 pt-3 text-sm text-muted">
              No versions yet. Save one now, or let Patchwork save them as you write.
            </p>
          )}
          <ul className="flex-1 overflow-y-auto p-2">
            {session.versions.map((version) => (
              <li key={version.id}>
                <button
                  className="w-full rounded-md px-2 py-2 text-left hover:bg-paper disabled:opacity-50"
                  disabled={!online}
                  onClick={async () =>
                    setOpen({ version, text: await session.getVersion(version.id) })
                  }
                >
                  <span className="block text-sm font-medium">{versionName(version)}</span>
                  <span className="block text-xs text-muted">
                    {time.format(new Date(version.createdAt))}
                    {version.author && `, ${version.author}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}

const versionName = (version: VersionInfo) =>
  version.name ?? (version.kind === "auto" ? "Autosaved" : "Saved version");

const DIFF_STYLE: Record<DiffPart["kind"], { mark: string; className: string }> = {
  same: { mark: " ", className: "text-muted" },
  add: { mark: "+", className: "bg-moss/12 text-moss" },
  remove: { mark: "−", className: "bg-madder/12 text-madder" },
};

function VersionDetail({
  saved,
  current,
  onRestore,
}: {
  saved: string | null;
  current: string;
  onRestore: (text: string) => void;
}) {
  const parts = useMemo(() => (saved === null ? [] : diffLines(current, saved)), [saved, current]);
  if (saved === null) {
    return <p className="p-4 text-sm text-muted">This version could not be loaded. Try again.</p>;
  }
  const changed = saved !== current;
  return (
    <>
      <p className="px-4 py-3 text-sm text-muted">
        {changed ? "What restoring this version would change:" : "Same as the current text."}
      </p>
      <pre className="flex-1 overflow-auto border-y border-line font-mono text-[13px] leading-6">
        {parts.map(({ kind, lines }, i) => (
          <div key={i} className={`w-max min-w-full px-4 ${DIFF_STYLE[kind].className}`}>
            {lines.map((line) => `${DIFF_STYLE[kind].mark} ${line}`).join("\n")}
          </div>
        ))}
      </pre>
      <div className="p-4">
        <button className="btn btn-primary" disabled={!changed} onClick={() => onRestore(saved)}>
          Restore this version
        </button>
      </div>
    </>
  );
}
