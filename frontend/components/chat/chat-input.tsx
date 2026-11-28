"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Paperclip, SendHorizontal, Square, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useRecorder } from "@/hooks/use-recorder";
import { transcribeAudio } from "@/lib/speech-api";
import { Button } from "@/components/ui/button";
import { FileIcon } from "@/components/ui/file-icon";
import {
  ACCEPTED_UPLOADS,
  UPLOAD_RETENTION_DAYS,
  fileKindFromName,
  getUploadStatus,
  uploadFile,
} from "@/lib/api";
import { selectionIsEmpty, type Attached, type DocTask, type SourceSelection } from "@/lib/types";
import { describeSelection } from "@/lib/chat-sources";
import { cn } from "@/lib/utils";

/** The file that is being uploaded / read right now (Uploading -> Reading / OCR -> Ready). */
interface Progress {
  name: string;
  phase: "uploading" | "reading";
}

const QUICK_ACTIONS: { task: DocTask; label: string; text: string }[] = [
  { task: "summary", label: "Summarize", text: "Summarize this document" },
  { task: "key_points", label: "Key points with headings", text: "Key points with headings of this document" },
  { task: "key_facts", label: "Extract key facts", text: "Extract the key facts of this document" },
  { task: "quotes", label: "Exact quotes", text: "Exact quotes from this document" },
];

const POLL_MS = 1500;
const MAX_WAIT_MS = 15 * 60_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ALLOWED = ACCEPTED_UPLOADS.split(",");

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function ChatInput({
  disabled,
  onSend,
  onStop,
  prefill,
  attached,
  selection,
  onAttached,
  onDetach,
  onQuick,
}: {
  /** The file attached in this chat (restored with the chat). */
  attached?: Attached | null;
  /** The "Search in" selection of this chat (changed in the left sidebar; shown here as a read-only line). */
  selection: SourceSelection;
  /** A file was uploaded and read: it is attached to the chat and selected under My documents. */
  onAttached?: (fileName: string, docId: number) => void;
  /** The ✕ on the chip: the chat no longer has an attached document (the upload stays in My Uploads). */
  onDetach?: () => void;
  /** A quick action button (Summarize, Key points ...). */
  onQuick?: (task: DocTask, text: string) => void;
  /** True while an answer is being produced: sending is blocked. */
  disabled: boolean;
  onSend: (text: string, attachmentNames: string[]) => void;
  /** While `disabled`, the Send button turns into a Stop button that calls this. */
  onStop?: () => void;
  /** Setting a new `{ text }` object fills the box (used by example questions). */
  prefill?: { text: string } | null;
}) {
  const [text, setText] = useState("");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false; // leaving the page stops the status polling
    };
  }, []);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { speech } = useAuth();

  // Microphone: record, transcribe on the server (offline), put the text in the box. Never sent automatically.
  const recorder = useRecorder({
    maxSeconds: speech.max_audio_seconds,
    onRecorded: async (audio, fileName) => {
      try {
        const result = await transcribeAudio(audio, fileName);
        if (!result.text.trim()) {
          recorder.setError("No speech was heard. Please try again, a little closer to the microphone.");
        } else {
          setText((prev) => (prev.trim() ? `${prev.trim()} ${result.text.trim()}` : result.text.trim()));
          taRef.current?.focus();
        }
      } catch (e) {
        recorder.setError(e instanceof Error ? e.message : "The recording could not be transcribed.");
      } finally {
        recorder.finish();
      }
    },
  });

  // Fill the box when a new example question is picked (state adjusted during render, per React docs).
  const [seenPrefill, setSeenPrefill] = useState(prefill);
  if (prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    if (prefill) setText(prefill.text);
  }
  useEffect(() => {
    if (prefill) taRef.current?.focus();
  }, [prefill]);

  // Auto-grow the textarea up to a limit.
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [text]);

  const busyWithFile = progress !== null;
  const nothingSelected = selectionIsEmpty(selection);
  const canSend = text.trim().length > 0 && !disabled && !busyWithFile && !nothingSelected && recorder.state === "idle";

  function submit() {
    if (!canSend) return;
    onSend(text.trim(), []);
    setText("");
    setError(null);
  }

  /** Upload the file (saved like a My Uploads file), wait until it is read, then attach it to the chat. */
  async function handleFiles(list: FileList | null) {
    const file = list?.[0]; // one document at a time: the latest attached file is the chat's document
    if (!file) return;
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
    const ext = `.${file.name.split(".").pop()?.toLowerCase()}`;
    if (!ALLOWED.includes(ext)) {
      setError(`“${file.name}” is not supported. Allowed: PDF, DOCX, PPTX, XLSX, CSV, JPG, PNG.`);
      return;
    }
    setProgress({ name: file.name, phase: "uploading" });
    try {
      const savedName = await uploadFile(file);
      setProgress({ name: savedName, phase: "reading" });
      const started = Date.now();
      let docId = 0;
      for (;;) {
        await sleep(POLL_MS);
        if (!alive.current) return;
        const status = await getUploadStatus(savedName);
        if (status.state === "ready") {
          docId = status.doc_id;
          break;
        }
        if (status.state === "failed" || status.state === "expired") {
          throw new Error(`“${savedName}” could not be read${status.error ? `: ${status.error}` : "."}`);
        }
        if (Date.now() - started > MAX_WAIT_MS) throw new Error(`Reading “${savedName}” is taking too long. Try again later.`);
      }
      onAttached?.(savedName, docId);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not upload “${file.name}”. Please try again.`);
    } finally {
      if (alive.current) setProgress(null);
    }
  }

  // Quick actions work when one to five documents are chosen by name (not "all documents").
  const chosenCount =
    (selection.knowledge.mode === "selected" ? selection.knowledge.doc_ids.length : 0) +
    (selection.my_uploads.mode === "selected" ? selection.my_uploads.doc_ids.length : 0);
  const anyAll = selection.knowledge.mode === "all" || selection.my_uploads.mode === "all";
  const canUseDocument = !anyAll && chosenCount >= 1 && chosenCount <= 5 && !busyWithFile && !disabled;

  return (
    <div className="border-t border-border bg-background px-3 pb-3 pt-2 md:px-6">
      <div className="mx-auto max-w-3xl">
        {nothingSelected ? (
          <p role="alert" className="mb-2 text-xs font-medium text-danger">
            Select at least one source in the sidebar
          </p>
        ) : (
          <p className="mb-2 truncate text-xs text-muted-foreground" title={describeSelection(selection)}>
            Searching in:{" "}
            <span className="hidden sm:inline">{describeSelection(selection)}</span>
            <span className="sm:hidden">{describeSelection(selection, true)}</span>
          </p>
        )}

        {(progress || attached) && (
          <div className="mb-2">
            <ul className="flex flex-wrap gap-2" aria-label="Attached document">
              {progress ? (
                <li role="status" className="inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-surface px-2 py-1 text-xs">
                  <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden="true" />
                  <span className="truncate">{progress.name}</span>
                  <span className="text-muted-foreground">
                    {progress.phase === "uploading" ? "Uploading…" : "Reading the document (OCR for scans)…"}
                  </span>
                </li>
              ) : (
                attached && attached.state === "expired" ? (
                  <li className="inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-surface-muted py-1 pl-2 pr-1 text-xs text-muted-foreground">
                    <FileIcon kind={fileKindFromName(attached.fileName)} className="size-4 opacity-50" />
                    <span className="truncate">{attached.fileName} (expired)</span>
                    <button
                      type="button"
                      onClick={onDetach}
                      className="rounded p-0.5 hover:bg-surface hover:text-foreground"
                      aria-label={`Remove ${attached.fileName} from this chat`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                ) : attached && (
                  <li className="inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-surface py-1 pl-2 pr-1 text-xs">
                    <FileIcon kind={fileKindFromName(attached.fileName)} className="size-4" />
                    <span className="truncate">
                      Attached: <span className="font-medium">{attached.fileName}</span>
                    </span>
                    {attached.state === "reading" && <span className="text-muted-foreground">still reading…</span>}
                    {attached.state === "failed" && <span className="text-danger">could not be read</span>}
                    {attached.state === "ready" && <span className="text-success">Ready</span>}
                    <button
                      type="button"
                      onClick={onDetach}
                      className="rounded p-0.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                      aria-label={`Remove ${attached.fileName} from this chat`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </li>
                )
              )}
            </ul>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Uploaded files are also in My Uploads and are auto-deleted after {UPLOAD_RETENTION_DAYS} days.
            </p>
          </div>
        )}

        {canUseDocument && onQuick && (
          <div className="mb-2 flex flex-wrap gap-2" role="group" aria-label="Quick actions for the attached document">
            {QUICK_ACTIONS.map((a) => (
              <Button key={a.task} variant="secondary" size="sm" onClick={() => onQuick(a.task, a.text)}>
                {a.label}
              </Button>
            ))}
          </div>
        )}

        {(error || recorder.error) && (
          <p role="alert" className="mb-2 text-xs text-danger">
            {error ?? recorder.error}
          </p>
        )}

        {recorder.state === "recording" && (
          <p role="status" className="mb-2 flex items-center gap-2 text-sm font-medium text-danger">
            <span className="relative flex size-3" aria-hidden="true">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-danger opacity-60" />
              <span className="relative inline-flex size-3 rounded-full bg-danger" />
            </span>
            Recording {clock(recorder.seconds)} of {clock(speech.max_audio_seconds)}
            <span className="font-normal text-muted-foreground">· press the red button to stop</span>
          </p>
        )}
        {recorder.state === "transcribing" && (
          <p role="status" className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Transcribing… (the first time can take longer while the speech model loads)
          </p>
        )}

        <div
          className={cn(
            "flex items-end gap-1.5 rounded-xl border border-border bg-surface p-2 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30",
          )}
        >
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_UPLOADS}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
            aria-label="Attach files"
            tabIndex={-1}
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => fileRef.current?.click()}
            disabled={busyWithFile}
            aria-label="Attach a document (PDF, DOCX, PPTX, XLSX, CSV, JPG, PNG)"
            title="Attach a document"
          >
            <Paperclip />
          </Button>
          {speech.stt && (
            <Button
              variant={recorder.state === "recording" ? "danger" : "ghost"}
              size="icon"
              disabled={recorder.state === "transcribing"}
              onClick={() => (recorder.state === "recording" ? recorder.stop() : void recorder.start())}
              aria-label={
                recorder.state === "recording"
                  ? "Stop recording"
                  : recorder.state === "transcribing"
                    ? "Transcribing"
                    : "Record a question with the microphone"
              }
              title={recorder.state === "recording" ? "Stop recording" : "Speak your question"}
            >
              {recorder.state === "recording" ? <Square className="fill-current" /> : recorder.state === "transcribing" ? <Loader2 className="animate-spin" /> : <Mic />}
            </Button>
          )}
          <label htmlFor="chat-message" className="sr-only">
            Ask a safety question
          </label>
          <textarea
            id="chat-message"
            dir="auto"
            ref={taRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Ask a safety question…"
            className="max-h-44 min-h-9 flex-1 resize-none bg-transparent px-1 py-2 text-[0.9375rem] leading-snug outline-none placeholder:text-muted-foreground focus-visible:outline-none"
          />
          {disabled && onStop ? (
            <Button
              onClick={onStop}
              variant="secondary"
              size="icon"
              aria-label="Stop generating"
              title="Stop generating"
            >
              <Square className="fill-current" />
            </Button>
          ) : (
            <Button onClick={submit} disabled={!canSend} size="icon" aria-label="Send message">
              <SendHorizontal />
            </Button>
          )}
        </div>
        <p className="mt-1.5 text-center text-xs text-muted-foreground">
          Enter to send · Shift+Enter for a new line. Answers come from approved
          documents; check the sources.
        </p>
      </div>
    </div>
  );
}
