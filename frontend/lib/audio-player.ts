/**
 * Plays one spoken answer at a time. Starting another answer (or clicking the
 * same one again) stops the current one. Used by the speaker buttons.
 */
import { useSyncExternalStore } from "react";
import { textToSpeech } from "./speech-api";

export type PlayStatus = "idle" | "loading" | "playing";
interface Snapshot {
  id: string | null;
  status: PlayStatus;
  error: string | null;
}

let state: Snapshot = { id: null, status: "idle", error: null };
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;
let objectUrl: string | null = null;
let controller: AbortController | null = null;

function set(next: Snapshot) {
  state = next;
  listeners.forEach((l) => l());
}

function cleanup() {
  controller?.abort();
  controller = null;
  if (audio) {
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
    audio = null;
  }
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
}

export function stopSpeaking() {
  cleanup();
  set({ id: null, status: "idle", error: null });
}

/** Click: play this answer; click again: stop. */
export async function toggleSpeaking(id: string, text: string) {
  if (state.id === id && state.status !== "idle") return stopSpeaking();
  cleanup();
  const mine = new AbortController();
  controller = mine;
  set({ id, status: "loading", error: null });
  try {
    const wav = await textToSpeech(text, mine.signal);
    if (mine.signal.aborted) return;
    objectUrl = URL.createObjectURL(wav);
    audio = new Audio(objectUrl);
    audio.onended = () => stopSpeaking();
    audio.onerror = () => {
      cleanup();
      set({ id, status: "idle", error: "The audio could not be played." });
    };
    await audio.play();
    if (mine.signal.aborted) return;
    set({ id, status: "playing", error: null });
  } catch (e) {
    if (mine.signal.aborted) return;
    cleanup();
    set({ id, status: "idle", error: e instanceof Error ? e.message : "Could not read the answer aloud." });
  }
}

/** Stop when the button that started the audio disappears. */
export function stopIfSpeaking(id: string) {
  if (state.id === id) stopSpeaking();
}

export function useSpeaker(id: string): { status: PlayStatus; error: string | null } {
  const snap = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
  return snap.id === id ? { status: snap.status, error: snap.error } : { status: "idle", error: null };
}
