"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn, uid } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";
interface Toast {
  id: string;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const STYLES: Record<ToastKind, { className: string; iconClassName: string; Icon: typeof Info }> = {
  success: { className: "border-l-success", iconClassName: "text-success", Icon: CheckCircle2 },
  error: { className: "border-l-danger", iconClassName: "text-danger", Icon: AlertCircle },
  info: { className: "border-l-info", iconClassName: "text-info", Icon: Info },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: string) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((t) => t.filter((x) => x.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, message: string) => {
      const id = uid();
      setToasts((t) => [...t.slice(-4), { id, kind, message }]); // keep at most 5
      // Errors stay a little longer so they can be read.
      timers.current.set(id, setTimeout(() => dismiss(id), kind === "error" ? 8000 : 5000));
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (m) => push("success", m),
      error: (m) => push("error", m),
      info: (m) => push("info", m),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map(({ id, kind, message }) => {
          const { className, iconClassName, Icon } = STYLES[kind];
          return (
            <div
              key={id}
              role={kind === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-lg border border-l-4 border-control-border bg-surface p-3 text-sm text-foreground shadow-lg",
                className,
              )}
            >
              <Icon className={cn("mt-1 size-4 shrink-0", iconClassName)} aria-hidden="true" />
              <p dir="auto" className="min-w-0 flex-1 break-words">{message}</p>
              <button
                type="button"
                onClick={() => dismiss(id)}
                className="rounded p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                aria-label="Dismiss notification"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
