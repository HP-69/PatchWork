"use client";

import type { Session } from "@patchwork/sync";
import Link from "next/link";
import { useDeferredValue, useEffect, useRef, useState, type CSSProperties } from "react";
import { createEditor } from "@/lib/editor";
import { LANGUAGES, loadLanguage } from "@/lib/languages";
import { rememberDoc, titleOf } from "@/lib/local";
import { useSettings } from "@/lib/settings";
import { useSession, useSessionText } from "@/lib/use-session";
import { Compartment } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { History } from "./history";
import { Logo } from "./logo";
import { People } from "./people";
import { Preview } from "./preview";
import { StatusBar, type CursorInfo } from "./status-bar";
import { toast } from "./toast";

export function Workspace({ docId, initialLanguage }: { docId: string; initialLanguage: string }) {
  const session = useSession(docId);
  if (!session) return <p className="p-6 text-muted">Opening document…</p>;
  return <OpenDocument key={docId} docId={docId} session={session} initialLanguage={initialLanguage} />;
}

function OpenDocument({
  docId,
  session,
  initialLanguage,
}: {
  docId: string;
  session: Session;
  initialLanguage: string;
}) {
  const text = useSessionText(session);
  const previewText = useDeferredValue(text);
  const [language, setLanguage] = useState(initialLanguage);
  const [showHistory, setShowHistory] = useState(false);
  const [mobilePane, setMobilePane] = useState<"write" | "preview">("write");
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, column: 1, selected: "" });
  const isMarkdown = language === "Markdown";
  const title = titleOf(text);

  useEffect(() => {
    document.title = `${title} · Patchwork`;
    rememberDoc({ id: docId, title, lang: language });
  }, [docId, title, language]);

  const changeLanguage = (next: string) => {
    setLanguage(next);
    // Keep it in the address, so a shared link opens the same way.
    const query = next === "Markdown" ? "" : `?lang=${encodeURIComponent(next.toLowerCase())}`;
    window.history.replaceState(null, "", window.location.pathname + query);
  };

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-sheet px-4 py-2">
        <Link href="/" aria-label="All documents" className="rounded-sm">
          <Logo />
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-semibold">{title}</h1>
        <SyncStatus session={session} />
        <People session={session} />
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto">
          <select
            className="field"
            aria-label="Language"
            value={language}
            onChange={(event) => changeLanguage(event.target.value)}
          >
            {LANGUAGES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button className="btn" disabled={!session.canUndo} onClick={() => session.undo()}>
            Undo
          </button>
          <button className="btn" disabled={!session.canRedo} onClick={() => session.redo()}>
            Redo
          </button>
          <button
            className="btn"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
          >
            Versions
          </button>
          <CopyLink />
          {isMarkdown && (
            <button
              className="btn md:hidden"
              onClick={() => setMobilePane(mobilePane === "write" ? "preview" : "write")}
            >
              {mobilePane === "write" ? "Preview" : "Write"}
            </button>
          )}
        </div>
      </header>

      {session.storageError && (
        <p role="alert" className="border-b border-line bg-madder/12 px-4 py-2 text-sm text-madder">
          This browser is not saving an offline copy ({session.storageError}). Stay connected and
          keep this tab open until your changes are synced.
        </p>
      )}

      <main className="relative flex min-h-0 flex-1">
        <div
          className={`min-w-0 flex-1 bg-sheet ${isMarkdown && mobilePane === "preview" ? "hidden md:block" : ""}`}
        >
          <Editor session={session} language={language} onCursor={setCursor} />
        </div>
        {isMarkdown && (
          <section
            aria-label="Preview"
            className={`min-w-0 flex-1 overflow-y-auto border-line bg-sheet px-6 py-5 md:block md:border-l md:px-10 ${mobilePane === "write" ? "hidden" : ""}`}
          >
            <div className="mx-auto max-w-[68ch] pb-[30vh]">
              <Preview text={previewText} />
            </div>
          </section>
        )}
        {showHistory && (
          <History session={session} text={text} onClose={() => setShowHistory(false)} />
        )}
      </main>
      <StatusBar text={previewText} cursor={cursor} />
    </div>
  );
}

function Editor({
  session,
  language,
  onCursor,
}: {
  session: Session;
  language: string;
  onCursor: (cursor: CursorInfo) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<ReturnType<typeof createEditor> | null>(null);
  const [slot] = useState(() => new Compartment());
  const [wrapSlot] = useState(() => new Compartment());
  const { fontSize, wrapLines } = useSettings();

  useEffect(() => {
    const reportCursor = EditorView.updateListener.of(({ state, selectionSet, docChanged }) => {
      if (!selectionSet && !docChanged) return;
      const { head, from, to } = state.selection.main;
      const line = state.doc.lineAt(head);
      const selected = state.sliceDoc(from, to);
      onCursor({ line: line.number, column: head - line.from + 1, selected });
    });
    const extensions = [wrapSlot.of([]), reportCursor];
    editor.current = createEditor(host.current!, session, slot.of([]), extensions);
    editor.current.view.focus();
    return () => {
      editor.current?.destroy();
      editor.current = null;
    };
  }, [session, slot, wrapSlot, onCursor]);

  useEffect(() => {
    editor.current?.view.dispatch({
      effects: wrapSlot.reconfigure(wrapLines ? EditorView.lineWrapping : []),
    });
  }, [session, wrapSlot, wrapLines]);

  useEffect(() => {
    let current = true;
    loadLanguage(language)
      .then((extension) => {
        if (current) editor.current?.view.dispatch({ effects: slot.reconfigure(extension) });
      })
      .catch((error) => console.warn(`No highlighting for ${language}:`, error));
    return () => void (current = false);
  }, [session, slot, language]);

  const style = { "--editor-size": `${fontSize}px` } as CSSProperties;
  return <div ref={host} className="h-full" style={style} />;
}

function SyncStatus({ session }: { session: Session }) {
  const { status, pending, paused } = session;
  const changes = `${pending.toLocaleString()} unsynced ${pending === 1 ? "change" : "changes"}`;
  const label =
    status === "online"
      ? pending
        ? "Syncing…"
        : "Synced"
      : `${status === "connecting" ? "Connecting…" : "Offline"}${pending ? `, ${changes}` : ""}`;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span
        className={`size-2 rounded-full ${status === "online" ? "bg-moss" : "bg-madder"}`}
        aria-hidden="true"
      />
      <span role="status" className="text-muted">
        {label}
      </span>
      <button className="btn" onClick={() => session.setPaused(!paused)}>
        {paused ? "Go online" : "Work offline"}
      </button>
    </div>
  );
}

function CopyLink() {
  return (
    <button className="btn btn-primary" onClick={copyLink}>
      Copy link
    </button>
  );
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(window.location.href);
    toast("Link copied. Anyone who has it can edit.");
  } catch {
    toast("Could not copy. Copy the address from the address bar instead.");
  }
}
