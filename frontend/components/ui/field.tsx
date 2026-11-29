import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A form field: label, control, help text and the message of a wrong value. The control is told about the help and
 * the message (aria-describedby) and that its value is wrong (aria-invalid).
 */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  className,
  labelClassName,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string | null;
  className?: string;
  labelClassName?: string;
  /** One control with the id `htmlFor`, or any content that contains it. */
  children: React.ReactNode;
}) {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;
  const described = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  const control =
    React.isValidElement<{ id?: string }>(children) && children.props.id === htmlFor
      ? React.cloneElement(children as React.ReactElement<React.AriaAttributes>, {
          "aria-describedby": described,
          "aria-invalid": error ? true : undefined,
        })
      : children;
  return (
    <div className={cn("min-w-0 max-w-full", className)}>
      <label htmlFor={htmlFor} className={cn("mb-1.5 block text-sm font-medium", labelClassName)}>
        {label}
      </label>
      {control}
      {error && (
        <p id={errorId} role="alert" className="mt-1 flex items-start gap-1.5 text-xs font-medium text-danger">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      dir="auto"
      className={cn(
        "w-full rounded-md border border-control-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground disabled:opacity-50 aria-[invalid=true]:border-danger",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

/** An error from the server, above the buttons of a form. */
export function FormError({ message, className }: { message: string | null | undefined; className?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className={cn("flex items-start gap-2 rounded-md border border-danger/30 bg-danger-bg px-3 py-2 text-sm text-danger", className)}>
      <AlertCircle className="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{message}</span>
    </p>
  );
}

/** The buttons at the bottom of a dialog or form: secondary first, primary last, on the right. */
export function DialogActions({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-wrap justify-end gap-2", className)} {...props} />;
}
