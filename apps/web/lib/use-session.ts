"use client";

import { Session } from "@patchwork/sync";
import { useEffect, useState } from "react";
import { takeDraft } from "./drafts";
import { idbStorage } from "./idb-storage";
import { loadUser, syncUrl } from "./local";

/** Open a document. Returns `null` until its offline copy has loaded. */
export function useSession(docId: string): Session | null {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const next = new Session({ docId, url: syncUrl(), user: loadUser(), storage: idbStorage });
    let current = true;
    void next.open().then(() => {
      if (!current) return;
      const draft = takeDraft(docId);
      if (draft && !next.text) next.edit(0, 0, draft);
      setSession(next);
    });
    const online = () => next.reconnectNow();
    const offline = () => next.connectionLost();
    // Storing an edit takes some milliseconds, and leaving the page meanwhile would cancel it.
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (next.wouldLoseWork) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      current = false;
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      next.close();
      setSession(null);
    };
  }, [docId]);

  return session;
}

/** Re-render when the session changes, at most once per frame. Returns the current text. */
export function useSessionText(session: Session): string {
  const [, render] = useState(0);
  const [text, setText] = useState(() => session.text);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        setText(session.text);
        render((n) => n + 1);
      });
    };
    const stop = [session.on("change", update), session.on("patches", update)];
    update();
    return () => {
      cancelAnimationFrame(frame);
      for (const off of stop) off();
    };
  }, [session]);

  return text;
}
