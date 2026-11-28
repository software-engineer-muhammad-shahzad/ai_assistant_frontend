import { useEffect } from "react";
import { AlertCircle, Loader2, Paperclip, ShieldCheck, Volume2, VolumeX } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { stopIfSpeaking, toggleSpeaking, useSpeaker } from "@/lib/audio-player";
import type { Message, Suggestion } from "@/lib/types";
import { DataResultView } from "./data-result";
import { Followups } from "./followups";
import { Markdown } from "./markdown";
import { Sources } from "./sources";

/** Read the answer aloud (offline voice). Click again to stop; only one answer plays at a time. */
function SpeakButton({ id, text }: { id: string; text: string }) {
  const { status, error } = useSpeaker(id);
  useEffect(() => () => stopIfSpeaking(id), [id]);
  const label = status === "playing" ? "Stop reading aloud" : status === "loading" ? "Preparing audio" : "Read this answer aloud";
  return (
    <div className="mt-2 flex items-center gap-2">
      <button
        type="button"
        onClick={() => void toggleSpeaking(id, text)}
        aria-label={label}
        aria-pressed={status === "playing"}
        title={label}
        className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted hover:text-foreground"
      >
        {status === "loading" ? <Loader2 className="size-4 animate-spin" /> : status === "playing" ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
      </button>
      {status === "loading" && <span className="text-xs text-muted-foreground" role="status">Preparing audio…</span>}
      {error && <span role="alert" className="text-xs text-danger">{error}</span>}
    </div>
  );
}

export function MessageBubble({
  message,
  streaming = false,
  onAsk,
  busy = false,
  onSuggest,
}: {
  /** The user answered "Search only <file>?": true = Yes (use that selection and ask again), false = No. */
  onSuggest?: (accept: boolean, suggestion: Suggestion) => void;
  message: Message;
  streaming?: boolean;
  /** Ask a suggested follow-up question. */
  onAsk?: (question: string) => void;
  /** An answer is being prepared: the suggestions cannot be clicked now. */
  busy?: boolean;
}) {
  const { speech } = useAuth();
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground">
          <p dir="auto" className="whitespace-pre-wrap break-words text-[0.9375rem] leading-relaxed">
            {message.content}
          </p>
          {message.attachments && message.attachments.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {message.attachments.map((name) => (
                <li
                  key={name}
                  className="inline-flex items-center gap-1 rounded bg-black/15 px-2 py-0.5 text-xs"
                >
                  <Paperclip className="size-3" aria-hidden="true" />
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
        {message.searchedAs && (
          <p dir="auto" className="mt-1 max-w-[85%] text-xs text-muted-foreground">
            Searched as: {message.searchedAs}
          </p>
        )}
        {message.searchedIn && (
          <p dir="auto" className="mt-1 max-w-[85%] text-xs text-muted-foreground">
            Searched in: {message.searchedIn}
          </p>
        )}
        {message.suggestion && onSuggest && (
          <p className="mt-1 flex max-w-[85%] flex-wrap items-center justify-end gap-2 text-xs">
            <span className="text-muted-foreground">{message.suggestion.message}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => onSuggest(true, message.suggestion!)}
              className="rounded border border-border bg-surface px-2 py-0.5 font-medium hover:bg-surface-muted disabled:opacity-50"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => onSuggest(false, message.suggestion!)}
              className="rounded px-2 py-0.5 text-muted-foreground hover:bg-surface-muted"
            >
              No
            </button>
          </p>
        )}
      </div>
    );
  }

  if (message.error) {
    // A problem (backend not running, model error): shown as a clear notice, not as an answer.
    return (
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-lg border border-danger/30 bg-danger-bg p-3 text-sm text-danger"
      >
        <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 break-words">{message.content}</p>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
        aria-hidden="true"
      >
        <ShieldCheck className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="sr-only">Assistant says:</p>
        <Markdown>{message.content}</Markdown>
        {speech.tts && !streaming && message.content.trim() && (
          <SpeakButton id={message.id} text={message.content} />
        )}
        {message.data && <DataResultView result={message.data} />}
        {message.sources && message.sources.length > 0 && (
          <Sources sources={message.sources} messageId={message.id} />
        )}
        {onAsk && !streaming && message.followups && message.followups.length > 0 && (
          <Followups questions={message.followups} onAsk={onAsk} disabled={busy} />
        )}
      </div>
    </div>
  );
}

export function ThinkingBubble({ label = "Thinking…" }: { label?: string }) {
  return (
    <div className="flex gap-3" role="status" aria-live="polite">
      <div
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
        aria-hidden="true"
      >
        <ShieldCheck className="size-4" />
      </div>
      <div className="flex items-center gap-2 py-1.5 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span>{label}</span>
        <span className="sr-only">The assistant is preparing an answer</span>
      </div>
    </div>
  );
}
