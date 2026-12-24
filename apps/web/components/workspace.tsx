"use client";

import type { Session } from "@patchwork/sync";
import {
  Clapperboard,
  Cloud,
  CloudOff,
  Columns2,
  Command,
  CopyPlus,
  Download,
  Ellipsis,
  Eye,
  FileCode,
  Focus,
  Highlighter,
  History as HistoryIcon,
  Keyboard,
  Languages,
  Link2,
  ListTree,
  PencilLine,
  Printer,
  Redo2,
  Settings as SettingsIcon,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useRef, useState, type CSSProperties } from "react";
import { hideAuthors, showAuthors } from "@/lib/authorship";
import { copyText } from "@/lib/clipboard";
import { createDraft } from "@/lib/drafts";
import { createEditor } from "@/lib/editor";
import { download, fileName, toHtmlPage } from "@/lib/export";
import { LANGUAGES, loadLanguage } from "@/lib/languages";
import { rememberDoc, titleOf } from "@/lib/local";
import { toggleTask } from "@/lib/preview-plugins";
import { updateSettings, useSettings } from "@/lib/settings";
import { useScrollSync } from "@/lib/use-scroll-sync";
import { useSession, useSessionText } from "@/lib/use-session";
import { Compartment } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { CommandPalette } from "./command-palette";
import { FormatBar } from "./format-bar";
import { History } from "./history";
import { IconButton } from "./icon-button";
import { Menu, type MenuItem } from "./menu";
import { OutlinePanel } from "./outline-panel";
import { People } from "./people";
import { Preview } from "./preview";
import { Quilt } from "./quilt";
import { Reactions } from "./reactions";
import { ReplayDialog } from "./replay-dialog";
import { SettingsDialog } from "./settings-dialog";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { SplitHandle } from "./split-handle";
import { StatusBar, type CursorInfo } from "./status-bar";
import { SyncStatus } from "./sync-status";
import { toast } from "./toast";
import { ViewSwitch } from "./view-switch";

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
  const router = useRouter();
  const text = useSessionText(session);
  const previewText = useDeferredValue(text);
  const [language, setLanguage] = useState(initialLanguage);
  const [panel, setPanel] = useState<"versions" | "outline" | null>(null);
  const togglePanel = (next: typeof panel) => setPanel(panel === next ? null : next);
  const [focusMode, setFocusMode] = useState(false);
  const { split, syncScroll, ...settings } = useSettings();
  const view = focusMode ? "write" : settings.view;
  const previewPane = useRef<HTMLElement>(null);
  const [dialog, setDialog] = useState<"commands" | "replay" | "settings" | "shortcuts" | null>(null);
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, column: 1, selected: "" });
  const [editor, setEditor] = useState<EditorView | null>(null);
  const isMarkdown = language === "Markdown";
  const title = titleOf(text);

  useEffect(() => {
    document.title = `${title} · Patchwork`;
    rememberDoc({ id: docId, title, lang: language });
  }, [docId, title, language]);

  useScrollSync(editor, previewPane, syncScroll);

  const [showsAuthors, setShowsAuthors] = useState(false);
  const peerKey = [...session.peers.values()].map((p) => p.clientId + p.name + p.color).join();
  useEffect(() => {
    if (!editor || !showsAuthors) return;
    showAuthors(editor, session);
    return () => hideAuthors(editor);
  }, [editor, session, showsAuthors, text, peerKey]);

  // Keep the followed person's cursor in view until they leave.
  const [following, setFollowing] = useState<string | null>(null);
  const leader = following ? session.peers.get(following) : undefined;
  const leaderHead = session.peerSelections().find((s) => s.peer === leader)?.head;
  useEffect(() => {
    if (!editor || leaderHead === undefined || leaderHead > editor.state.doc.length) return;
    editor.dispatch({ effects: EditorView.scrollIntoView(leaderHead, { y: "center" }) });
  }, [editor, leaderHead]);
  useEffect(() => {
    if (following && !leader && session.status === "online") setFollowing(null);
  }, [following, leader, session.status]);

  const goToLine = (line: number) => {
    if (!editor || line > editor.state.doc.lines) return;
    const { from } = editor.state.doc.line(line);
    editor.dispatch({
      selection: { anchor: from },
      effects: EditorView.scrollIntoView(from, { y: "start", yMargin: 24 }),
    });
    editor.focus();
  };

  const enterFocusMode = () => {
    setPanel(null);
    setFocusMode(true);
    editor?.focus();
  };

  const exportHtml = () => {
    const rendered = previewPane.current?.querySelector(".prose");
    if (!rendered) return toast("There is nothing to export yet.");
    download(fileName(title, "HTML"), toHtmlPage(title, rendered), "text/html");
  };

  const changeLanguage = (next: string) => {
    setLanguage(next);
    // Keep it in the address, so a shared link opens the same way.
    const query = next === "Markdown" ? "" : `?lang=${encodeURIComponent(next.toLowerCase())}`;
    window.history.replaceState(null, "", window.location.pathname + query);
  };

  const actions: MenuItem[] = [
      {
        label: "Download file",
        icon: Download,
        onSelect: () => download(fileName(title, language), session.text),
      },
      ...(isMarkdown && view !== "write"
        ? [{ label: "Export as web page", icon: FileCode, onSelect: exportHtml }]
        : []),
      { label: "Focus mode", icon: Focus, onSelect: enterFocusMode },
      { label: "Replay history", icon: Clapperboard, onSelect: () => setDialog("replay") },
      {
      label: "Duplicate",
      icon: CopyPlus,
      onSelect: () => router.push(createDraft(session.text, language)),
    },
    { label: "Print", icon: Printer, onSelect: () => window.print() },
      { label: "Keyboard shortcuts", icon: Keyboard, onSelect: () => setDialog("shortcuts") },
      { label: "Settings", icon: SettingsIcon, onSelect: () => setDialog("settings") },
  ];
  const commands: MenuItem[] = [
    { label: "Versions", icon: HistoryIcon, onSelect: () => setPanel("versions") },
    ...(isMarkdown
      ? [
          { label: "Outline", icon: ListTree, onSelect: () => setPanel("outline") },
          { label: "View editor only", icon: PencilLine, onSelect: () => updateSettings({ view: "write" }) },
          { label: "View editor and preview", icon: Columns2, onSelect: () => updateSettings({ view: "split" }) },
          { label: "View preview only", icon: Eye, onSelect: () => updateSettings({ view: "preview" }) },
        ]
      : []),
    {
      label: showsAuthors ? "Hide who wrote what" : "Show who wrote what",
      icon: Highlighter,
      onSelect: () => setShowsAuthors(!showsAuthors),
    },
    {
      label: session.paused ? "Go online" : "Work offline",
      icon: session.paused ? Cloud : CloudOff,
      onSelect: () => session.setPaused(!session.paused),
    },
    ...actions,
    ...LANGUAGES.filter((name) => name !== language).map((name) => ({
      label: `Change language to ${name}`,
      icon: Languages,
      onSelect: () => changeLanguage(name),
    })),
  ];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey)) return;
      if (event.shiftKey || event.altKey) return;
      // On a Mac, Ctrl+K deletes to the end of the line.
      if (event.ctrlKey && /Mac/.test(navigator.userAgent)) return;
      event.preventDefault();
      setDialog((open) => (open ? null : "commands"));
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  const onToggleTask = useCallback(
    (offset: number) => {
      // Checked against the live text, because the preview can be a moment behind it.
      const changes = editor && toggleTask(editor.state.doc.toString(), offset);
      if (changes) editor.dispatch({ changes, userEvent: "input" });
    },
    [editor],
  );

  return (
    <div className="print-flow flex h-dvh flex-col">
      <header
        hidden={focusMode}
        className="no-print flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line bg-sheet px-3 py-1.5 [&[hidden]]:hidden"
      >
        <Link href="/" aria-label="All documents" title="All documents" className="rounded-md">
          <Quilt seed={docId} className="size-7 rounded-md" />
        </Link>
        <h1 className="ml-1 min-w-0 flex-1 truncate font-semibold">{title}</h1>
        <SyncStatus session={session} />
        <Reactions session={session} />
        <People session={session} following={following} onFollow={setFollowing} />
        <div className="flex items-center gap-1 max-md:w-full">
          <IconButton
            icon={Undo2}
            label="Undo"
            disabled={!session.canUndo}
            onClick={() => session.undo()}
          />
          <IconButton
            icon={Redo2}
            label="Redo"
            disabled={!session.canRedo}
            onClick={() => session.redo()}
          />
          <IconButton
            icon={HistoryIcon}
            label="Versions"
            aria-expanded={panel === "versions"}
            onClick={() => togglePanel("versions")}
          />
          {isMarkdown && (
            <IconButton
              icon={ListTree}
              label="Outline"
              className="max-md:hidden"
              aria-expanded={panel === "outline"}
              onClick={() => togglePanel("outline")}
            />
          )}
          <IconButton
            icon={Highlighter}
            label="Show who wrote what"
            className="max-md:hidden"
            aria-pressed={showsAuthors}
            onClick={() => setShowsAuthors(!showsAuthors)}
          />
          {isMarkdown && <ViewSwitch />}
          <select
            className="field mx-1 max-md:w-28"
            aria-label="Language"
            value={language}
            onChange={(event) => changeLanguage(event.target.value)}
          >
            {LANGUAGES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <Menu
            label="More actions"
            icon={Ellipsis}
            items={[
              { label: "Find a command", icon: Command, onSelect: () => setDialog("commands") },
              ...actions,
            ]}
          />
          <button className="btn btn-primary max-md:ml-auto max-md:px-2" aria-label="Copy link" onClick={() => void copyText(window.location.href, "Link copied. Anyone who has it can edit.")}>
            <Link2 size={16} aria-hidden="true" className="md:hidden" />
            <span className="max-md:hidden">Copy link</span>
          </button>
        </div>
      </header>

      {session.storageError && (
        <p role="alert" className="border-b border-line bg-madder/12 px-4 py-2 text-sm text-madder">
          This browser is not saving an offline copy ({session.storageError}). Stay connected and
          keep this tab open until your changes are synced.
        </p>
      )}

      {leader && (
        <div
          className="no-print flex items-center justify-center gap-3 py-1 text-sm text-white"
          style={{ backgroundColor: leader.color }}
        >
          Following {leader.name}
          <button className="underline underline-offset-2" onClick={() => setFollowing(null)}>
            Stop
          </button>
        </div>
      )}

      <main className="print-flow relative flex min-h-0 flex-1">
        <div
          className={`min-w-0 flex-1 flex-col bg-sheet ${isMarkdown && view !== "write" ? "no-print" : "print-flow"} ${isMarkdown && view === "preview" ? "hidden" : "flex"} ${isMarkdown && view === "split" ? "md:flex-none md:basis-(--split)" : ""}`}
          style={{ "--split": `${split}%` } as CSSProperties}
        >
          {isMarkdown && !focusMode && <FormatBar view={editor} />}
          <div className={focusMode ? "mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col" : "contents"}>
            <Editor session={session} language={language} onCursor={setCursor} onView={setEditor} />
          </div>
        </div>
        {isMarkdown && view === "split" && <SplitHandle />}
        {isMarkdown && view !== "write" && (
          <section
            ref={previewPane}
            aria-label="Preview"
            className={`print-flow min-w-0 flex-1 overflow-y-auto bg-sheet px-6 py-5 md:px-10 ${view === "split" ? "max-md:hidden" : ""}`}
          >
            <div className="mx-auto max-w-[68ch] pb-[30vh]">
              <Preview text={previewText} onToggleTask={onToggleTask} />
            </div>
          </section>
        )}
        {panel === "versions" && (
          <History session={session} text={text} onClose={() => setPanel(null)} />
        )}
        {panel === "outline" && isMarkdown && (
          <OutlinePanel
            text={previewText}
            currentLine={cursor.line}
            onSelect={goToLine}
            onClose={() => setPanel(null)}
          />
        )}
      </main>
      {focusMode ? (
        <button
          className="btn no-print fixed right-4 bottom-4 opacity-60 hover:opacity-100 focus-visible:opacity-100"
          onClick={() => setFocusMode(false)}
        >
          Leave focus mode
        </button>
      ) : (
        <StatusBar text={previewText} cursor={cursor} />
      )}
      {dialog === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
      {dialog === "shortcuts" && <ShortcutsDialog onClose={() => setDialog(null)} />}
      {dialog === "commands" && (
        <CommandPalette commands={commands} onClose={() => setDialog(null)} />
      )}
      {dialog === "replay" && <ReplayDialog session={session} onClose={() => setDialog(null)} />}
    </div>
  );
}

function Editor({
  session,
  language,
  onCursor,
  onView,
}: {
  session: Session;
  language: string;
  onCursor: (cursor: CursorInfo) => void;
  onView: (view: EditorView | null) => void;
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
    onView(editor.current.view);
    return () => {
      onView(null);
      editor.current?.destroy();
      editor.current = null;
    };
  }, [session, slot, wrapSlot, onCursor, onView]);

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
  return <div ref={host} className="min-h-0 flex-1" style={style} />;
}
