import { HardDrive } from "lucide-react";
import { isStorageFullMessage } from "@/lib/utils";

/**
 * Why a document failed. Normally one red line. When a full database disk stopped the upload, a clear
 * notice that says what to do.
 */
export function FailureReason({ message }: { message: string }) {
  if (isStorageFullMessage(message)) {
    return (
      <div
        role="alert"
        className="mt-1.5 flex items-start gap-2 rounded-md border border-danger/30 bg-danger-bg px-2.5 py-2 text-xs text-danger"
      >
        <HardDrive className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">The database is full</p>
          <p className="mt-0.5">{message}</p>
        </div>
      </div>
    );
  }
  return (
    <p title={message} className="mt-1 line-clamp-2 max-w-md text-xs text-danger">
      {message}
    </p>
  );
}
