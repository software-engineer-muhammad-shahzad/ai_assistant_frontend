import { AlertCircle, Loader2, Paperclip } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { Crest } from "@/components/layout/brand";
import type { Message, Suggestion } from "@/lib/types";
import { CopyButton, SpeakButton } from "./answer-actions";
import { DataResultView } from "./data-result";
import { Followups } from "./followups";
import { InfoTip } from "./info-tip";
import { Markdown } from "./markdown";
import { Sources } from "./sources";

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
  /** Ask a suggested follow-up question. Given only for the latest answer: older ones show no suggestions. */
  onAsk?: (question: string) => void;
  /** An answer is being prepared: the suggestions cannot be clicked now. */
  busy?: boolean;
}) {
  const { speech } = useAuth();
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end">
        <div className="flex w-full items-center justify-end gap-1">
          {message.searchedIn && <InfoTip label="What was searched" text={`Searched in: ${message.searchedIn}`} />}
          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-bubble px-4 py-2.5 text-bubble-foreground">
            <p dir="auto" className="whitespace-pre-wrap break-words text-base leading-relaxed">
              {message.content}
            </p>
            {message.attachments && message.attachments.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {message.attachments.map((name) => (
                  <li
                    key={name}
                    className="inline-flex items-center gap-1 rounded bg-black/20 px-2 py-0.5 text-xs"
                  >
                    <Paperclip className="size-3" aria-hidden="true" />
                    {name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {message.searchedAs && (
          <p dir="auto" className="mt-1 max-w-[85%] text-xs text-muted-foreground">
            Searched as: {message.searchedAs}
          </p>
        )}
        {message.suggestion && onSuggest && (
          <p className="mt-2 flex max-w-[85%] flex-wrap items-center justify-end gap-2 text-sm">
            <span className="text-muted-foreground">{message.suggestion.message}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => onSuggest(true, message.suggestion!)}
              className="rounded-md border border-control-border bg-surface px-3 py-0.5 font-medium hover:bg-surface-muted disabled:opacity-50"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={() => onSuggest(false, message.suggestion!)}
              className="rounded-md px-3 py-0.5 text-muted-foreground hover:bg-surface-muted"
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

  const hasText = message.content.trim().length > 0;
  const actions =
    !streaming && hasText ? (
      <>
        <CopyButton text={message.content} />
        {speech.tts && <SpeakButton id={message.id} text={message.content} />}
      </>
    ) : null;

  return (
    <div className="flex gap-3">
      <Crest size={32} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="sr-only">Assistant says:</p>
        <Markdown>{message.content}</Markdown>
        {message.data && <DataResultView result={message.data} />}
        <Sources sources={message.sources ?? []} messageId={message.id} actions={actions} />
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
      <Crest size={32} className="mt-0.5" />
      <div className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        <span>{label}</span>
        <span className="sr-only">The assistant is preparing an answer</span>
      </div>
    </div>
  );
}
