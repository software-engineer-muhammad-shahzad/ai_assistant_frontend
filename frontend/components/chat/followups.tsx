"use client";

import { MessageCircleQuestion } from "lucide-react";

/** "You might also ask:" chips under an answer. Clicking one asks it as a new question. */
export function Followups({
  questions,
  onAsk,
  disabled,
}: {
  questions: string[];
  onAsk: (question: string) => void;
  disabled?: boolean;
}) {
  if (questions.length === 0) return null;
  return (
    <section aria-label="Suggested follow-up questions" className="mt-4">
      <h3 className="mb-2 text-xs font-semibold text-muted-foreground">You might also ask:</h3>
      <ul className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <li key={q} className="max-w-full">
            <button
              type="button"
              dir="auto"
              disabled={disabled}
              onClick={() => onAsk(q)}
              className="inline-flex max-w-full items-start gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-start text-sm transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              <MessageCircleQuestion className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 break-words">{q}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
