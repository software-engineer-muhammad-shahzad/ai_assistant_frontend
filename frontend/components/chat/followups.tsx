"use client";

/** Suggested follow-up questions: compact chips in a row. Clicking one asks it as a new question. */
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
    <section aria-label="Suggested follow-up questions" className="mt-3">
      <ul className="flex flex-wrap gap-2">
        {questions.map((q) => (
          <li key={q} className="max-w-full">
            <button
              type="button"
              dir="auto"
              disabled={disabled}
              onClick={() => onAsk(q)}
              className="max-w-full break-words rounded-2xl border border-control-border bg-surface px-3.5 py-1 text-start text-sm transition-colors hover:border-primary hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60"
            >
              {q}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
