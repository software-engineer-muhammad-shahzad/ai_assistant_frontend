"use client";

import { useRef, useState } from "react";
import { Check, Loader2, MessageSquare, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import type { Chat } from "@/lib/types";
import { cn, formatRelative } from "@/lib/utils";

/** A chat that is not saved yet has a temporary id (only saved chats can be renamed or deleted). */
const isSaved = (id: string) => /^\d+$/.test(id);

export function ChatSidebar({
  chats,
  loading,
  error,
  hasMore,
  loadingMore,
  activeId,
  onNew,
  onSelect,
  onLoadMore,
  onRetry,
  onRename,
  onDelete,
  onPreviewDelete,
}: {
  /** The names of the attached files that would be deleted with this chat. */
  onPreviewDelete: (id: string) => Promise<string[]>;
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
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Chat | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteFiles, setDeleteFiles] = useState<string[]>([]);
  const finished = useRef(false); // Enter / Escape already handled (so blur does not save twice)

  function startRename(chat: Chat) {
    finished.current = false;
    setEditingId(chat.id);
    setDraftTitle(chat.title);
    setRenameError(null);
  }

  async function saveRename(chat: Chat) {
    if (finished.current) return;
    finished.current = true;
    const title = draftTitle.trim();
    if (!title || title === chat.title) {
      setEditingId(null);
      return;
    }
    setSaving(true);
    try {
      await onRename(chat.id, title);
      setEditingId(null);
    } catch (e) {
      finished.current = false;
      setRenameError(e instanceof Error ? e.message : "Could not rename the chat.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await onDelete(toDelete.id);
      setToDelete(null);
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : "Could not delete the chat.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-3">
        <Button onClick={onNew} className="w-full">
          <Plus /> New chat
        </Button>
      </div>
      <nav aria-label="Previous chats" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        <h2 className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Previous chats
        </h2>
        {loading && (
          <div className="space-y-2 px-1" aria-busy="true" aria-label="Loading chats">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        )}
        {!loading && error && (
          <div role="alert" className="px-2 py-3 text-sm text-danger">
            <p>{error}</p>
            <Button variant="secondary" size="sm" className="mt-2" onClick={onRetry}>
              Try again
            </Button>
          </div>
        )}
        {!loading && !error && chats?.length === 0 && (
          <p className="px-2 py-4 text-sm text-muted-foreground">No chats yet</p>
        )}
        <ul className="space-y-1">
          {chats?.map((c) => {
            const active = c.id === activeId;
            if (editingId === c.id) {
              return (
                <li key={c.id} className="rounded-md bg-surface-muted p-2">
                  <div className="flex items-center gap-1">
                    <Input
                      autoFocus
                      value={draftTitle}
                      maxLength={200}
                      aria-label="Chat name"
                      disabled={saving}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void saveRename(c);
                        if (e.key === "Escape") {
                          finished.current = true;
                          setEditingId(null);
                        }
                      }}
                      onBlur={() => void saveRename(c)}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label="Save name"
                      disabled={saving}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => void saveRename(c)}
                    >
                      {saving ? <Loader2 className="animate-spin" /> : <Check />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label="Cancel rename"
                      disabled={saving}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        finished.current = true;
                        setEditingId(null);
                      }}
                    >
                      <X />
                    </Button>
                  </div>
                  {renameError && (
                    <p role="alert" className="mt-1 text-xs text-danger">
                      {renameError}
                    </p>
                  )}
                </li>
              );
            }
            return (
              <li key={c.id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left transition-colors",
                    active ? "bg-accent text-accent-foreground" : "hover:bg-surface-muted",
                  )}
                >
                  <MessageSquare className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span dir="auto" className="block truncate text-sm font-medium">
                      {c.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatRelative(c.updatedAt)}
                    </span>
                  </span>
                </button>
                {isSaved(c.id) && (
                  <span className="absolute right-1 top-1.5 flex items-center gap-0.5 rounded-md bg-surface/95 lg:hidden lg:group-focus-within:flex lg:group-hover:flex">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={`Rename chat: ${c.title}`}
                      onClick={() => startRename(c)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label={`Delete chat: ${c.title}`}
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteFiles([]);
                        setToDelete(c);
                        onPreviewDelete(c.id).then(setDeleteFiles).catch(() => setDeleteFiles([]));
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {hasMore && !loading && (
          <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore && <Loader2 className="animate-spin" />} Show older chats
          </Button>
        )}
      </nav>
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this chat?"
        description={
          `"${toDelete?.title ?? ""}" and all its messages will be removed from your chat list.` +
          (deleteFiles.length > 0
            ? ` Also delete ${deleteFiles.length} attached file${deleteFiles.length === 1 ? "" : "s"}? ` +
              `${deleteFiles.map((n) => `“${n}”`).join(", ")} will be removed from My Uploads too.`
            : "")
        }
        confirmLabel={deleteFiles.length > 0 ? "Delete chat and file" + (deleteFiles.length === 1 ? "" : "s") : "Delete chat"}
        danger
        busy={deleting}
        error={deleteError}
        onCancel={() => setToDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
