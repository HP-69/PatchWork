"use client";

import { Replay } from "@patchwork/crdt";
import type { Session } from "@patchwork/sync";
import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "./dialog";
import { IconButton } from "./icon-button";

const TICK_MS = 40;
const MAX_DURATION_MS = 20_000;

export function ReplayDialog({ session, onClose }: { session: Session; onClose: () => void }) {
  const [replay, setReplay] = useState<Replay | "loading" | "unavailable">("loading");
  useEffect(() => {
    let current = true;
    void session.getLog().then((ops) => {
      if (current) setReplay(ops ? new Replay(ops) : "unavailable");
    });
    return () => void (current = false);
  }, [session]);

  return (
    <Dialog title="Replay" onClose={onClose} className="max-w-3xl">
      {replay === "loading" ? (
        <p className="p-6 text-muted">Loading the history…</p>
      ) : replay === "unavailable" ? (
        <p className="p-6 text-muted">
          The history could not be loaded. You may be offline, or this document has too many changes
          to replay.
        </p>
      ) : replay.length === 0 ? (
        <p className="p-6 text-muted">Nothing has been written yet.</p>
      ) : (
        <Player replay={replay} />
      )}
    </Dialog>
  );
}

function Player({ replay }: { replay: Replay }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const caret = useRef<HTMLSpanElement>(null);
  const text = useMemo(() => replay.textAt(step), [replay, step]);
  const position = replay.positionAt(step);
  // Long histories skip ahead, so that none takes more than about 20 seconds.
  const stride = Math.max(1, Math.ceil((replay.length * TICK_MS) / MAX_DURATION_MS));

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setStep((s) => Math.min(replay.length, s + stride)), TICK_MS);
    return () => clearInterval(timer);
  }, [playing, replay, stride]);

  useEffect(() => {
    caret.current?.scrollIntoView({ block: "nearest" });
    if (step === replay.length) setPlaying(false);
  }, [step, replay]);

  return (
    <>
      <pre className="h-[55vh] overflow-auto px-5 py-4 font-mono text-sm leading-6 break-words whitespace-pre-wrap">
        {text.slice(0, position)}
        <span ref={caret} className="border-l-2 border-madder" />
        {text.slice(position)}
      </pre>
      <div className="flex items-center gap-3 border-t border-line px-3 py-2">
        <IconButton
          icon={playing ? Pause : Play}
          label={playing ? "Pause" : "Play"}
          onClick={() => {
            if (step === replay.length) setStep(0);
            setPlaying(!playing);
          }}
        />
        <input
          type="range"
          aria-label="Position in the history"
          className="flex-1 accent-indigo"
          min={0}
          max={replay.length}
          value={step}
          onChange={(event) => {
            setPlaying(false);
            setStep(Number(event.target.value));
          }}
        />
        <span className="min-w-24 text-right text-xs text-muted tabular-nums">
          {step.toLocaleString()} of {replay.length.toLocaleString()}
        </span>
      </div>
    </>
  );
}
