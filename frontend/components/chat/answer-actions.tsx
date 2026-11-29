"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Volume2, VolumeX } from "lucide-react";
import { stopIfSpeaking, toggleSpeaking, useSpeaker } from "@/lib/audio-player";
import { copyText } from "@/lib/clipboard";

const ICON_BUTTON =
  "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground";

/** Copy the answer text. */
export function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <>
      <button
        type="button"
        onClick={() => void copyText(text).then((ok) => setState(ok ? "copied" : "failed"))}
        aria-label="Copy this answer"
        title="Copy"
        className={ICON_BUTTON}
      >
        {state === "copied" ? <Check className="size-4 text-success" /> : <Copy className="size-4" />}
      </button>
      <span role="status" className={state === "failed" ? "text-xs text-danger" : "sr-only"}>
        {state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : ""}
      </span>
    </>
  );
}

/** Read the answer aloud (offline voice). Click again to stop; only one answer plays at a time. */
export function SpeakButton({ id, text }: { id: string; text: string }) {
  const { status, error } = useSpeaker(id);
  useEffect(() => () => stopIfSpeaking(id), [id]);
  const label = status === "playing" ? "Stop reading aloud" : status === "loading" ? "Preparing audio" : "Read this answer aloud";
  return (
    <>
      <button
        type="button"
        onClick={() => void toggleSpeaking(id, text)}
        aria-label={label}
        aria-pressed={status === "playing"}
        title={label}
        className={ICON_BUTTON}
      >
        {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : status === "playing" ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
      {status === "loading" && <span className="text-xs text-muted-foreground" role="status">Preparing audio…</span>}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </>
  );
}
