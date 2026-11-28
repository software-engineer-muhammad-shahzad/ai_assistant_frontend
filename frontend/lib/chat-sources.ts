/**
 * The "Search in" selection of the chat that is open, shared between the chat page (which owns it, saves it and
 * sends it with every question) and the left sidebar (where the user ticks the sources).
 *
 * The chat page publishes its current selection and a function that changes it; the sidebar reads them. When no chat
 * page is open there is nothing to change, so the sidebar shows the checkboxes disabled.
 */
import { useSyncExternalStore } from "react";
import { KNOWLEDGE_NAME, KNOWLEDGE_SHORT, RECORDS_NAME } from "./source-names";
import { DEFAULT_SELECTION, type SourceSelection } from "./types";

interface State {
  selection: SourceSelection;
  /** Changes the selection of the open chat; null while no chat page is open. */
  change: ((next: SourceSelection) => void) | null;
  /** Goes up when the list of the user's uploads may have changed (a file was attached). */
  uploadsVersion: number;
}

let state: State = { selection: DEFAULT_SELECTION, change: null, uploadsVersion: 0 };
const listeners = new Set<() => void>();

function set(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

/** The chat page: "this is the selection of the open chat, and this changes it". */
export function publishSources(selection: SourceSelection, change: (next: SourceSelection) => void) {
  set({ ...state, selection, change });
}

/** The chat page was closed. */
export function clearSources() {
  set({ ...state, change: null });
}

/** A file was attached or removed: the sidebar list reloads. */
export function refreshUploads() {
  set({ ...state, uploadsVersion: state.uploadsVersion + 1 });
}

export function useChatSources(): State {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

/** "All my documents + Policies / SOPs / …" ... for the line above the input. `short` uses "Policies & SOPs". */
export function describeSelection(s: SourceSelection, short = false): string {
  const knowledge = short ? KNOWLEDGE_SHORT : KNOWLEDGE_NAME;
  const parts: string[] = [];
  if (s.my_uploads.mode === "all") parts.push("All my documents");
  else if (s.my_uploads.mode === "selected") {
    const n = s.my_uploads.doc_ids.length;
    parts.push(n === 1 ? "1 of my documents" : `${n} of my documents`);
  }
  if (s.knowledge.mode === "all") parts.push(knowledge);
  else if (s.knowledge.mode === "selected") {
    const n = s.knowledge.doc_ids.length;
    parts.push(`${knowledge} (${n} document${n === 1 ? "" : "s"})`);
  }
  if (s.records) parts.push(RECORDS_NAME);
  return parts.join(" + ");
}
