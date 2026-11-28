"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type RecorderState = "idle" | "recording" | "transcribing";

/** A clear message for each reason the microphone cannot be used. */
export function microphoneProblem(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone permission was denied. Allow the microphone for this site (the icon next to the address bar) and try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found. Connect a microphone and try again.";
  if (name === "NotReadableError" || name === "AbortError")
    return "The microphone is being used by another program. Close it and try again.";
  return "The microphone could not be started. Please try again.";
}

function unsupportedMessage(): string {
  if (typeof window !== "undefined" && !window.isSecureContext)
    return "Your browser blocks the microphone on sites that are not HTTPS. The server must be opened with an https:// address (http://localhost works for testing). Ask your administrator to set up HTTPS.";
  return "This browser cannot record audio. Use a current version of Chrome, Edge or Firefox.";
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

function extensionFor(mime: string): string {
  if (mime.includes("mp4")) return "m4a";
  if (mime.includes("ogg")) return "ogg";
  return "webm";
}

/**
 * Records from the microphone. `onRecorded` is called with the audio when the
 * person stops (or after `maxSeconds`); the caller transcribes it and then
 * calls `finish()` so the state returns to "idle".
 */
export function useRecorder({
  maxSeconds,
  onRecorded,
}: {
  maxSeconds: number;
  onRecorded: (audio: Blob, fileName: string) => void;
}) {
  const [state, setState] = useState<RecorderState>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunks = useRef<Blob[]>([]);
  const onRecordedRef = useRef(onRecorded);
  useEffect(() => {
    onRecordedRef.current = onRecorded;
  });

  const release = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  // Let go of the microphone if the page is left while recording.
  useEffect(
    () => () => {
      if (recorder.current && recorder.current.state !== "inactive") {
        recorder.current.onstop = null;
        recorder.current.stop();
      }
      release();
    },
    [release],
  );

  const stop = useCallback(() => {
    if (recorder.current && recorder.current.state === "recording") recorder.current.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(unsupportedMessage());
      return;
    }
    let media: MediaStream;
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      setError(microphoneProblem(e));
      return;
    }
    stream.current = media;
    const mimeType = pickMimeType();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(media, mimeType ? { mimeType } : undefined);
    } catch {
      release();
      setError("This browser cannot record audio. Use a current version of Chrome, Edge or Firefox.");
      return;
    }
    recorder.current = rec;
    chunks.current = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data);
    };
    rec.onstop = () => {
      release();
      const type = rec.mimeType || mimeType || "audio/webm";
      const blob = new Blob(chunks.current, { type });
      chunks.current = [];
      setState("transcribing");
      onRecordedRef.current(blob, `recording.${extensionFor(type)}`);
    };
    rec.start();
    setSeconds(0);
    setState("recording");
    const startedAt = Date.now();
    timer.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(elapsed);
      if (elapsed >= maxSeconds && rec.state === "recording") rec.stop(); // auto-stop at the limit
    }, 250);
  }, [maxSeconds, release]);

  /** The caller is done with the audio (text shown or an error). */
  const finish = useCallback(() => setState("idle"), []);

  return { state, seconds, error, setError, start, stop, finish };
}
