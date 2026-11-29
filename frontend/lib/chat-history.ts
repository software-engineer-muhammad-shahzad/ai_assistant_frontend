/**
 * The chat history of the open chat page, shown in the app's one sidebar.
 *
 * The chat page owns the chats (it loads them, streams answers into them, renames and deletes them) and publishes
 * what the sidebar needs. When no chat page is open there is no history to show, and "New chat" leads to the chat
 * page, which then starts an empty chat.
 */
import { useSyncExternalStore } from "react";
import type { Chat } from "./types";

export interface ChatHistory {
  chats: Chat[] | null;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  activeId: string | null;
  onNew: () => void;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onRetry: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  /** The names of the attached files that would be deleted with this chat. */
  onPreviewDelete: (id: string) => Promise<string[]>;
}

let history: ChatHistory | null = null;
let newChatWanted = false; // "New chat" was pressed on another page
const listeners = new Set<() => void>();

function set(next: ChatHistory | null) {
  history = next;
  listeners.forEach((l) => l());
}

export const publishHistory = (next: ChatHistory) => set(next);

/** The chat page was closed. */
export const clearHistory = () => set(null);

/** "New chat" pressed while the chat page is not open. */
export function wantNewChat() {
  newChatWanted = true;
}

/** The chat page asks once, when it appears: was "New chat" pressed on another page? */
export function takeNewChatWish(): boolean {
  const wanted = newChatWanted;
  newChatWanted = false;
  return wanted;
}

export function useChatHistory(): ChatHistory | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => history,
    () => null,
  );
}
