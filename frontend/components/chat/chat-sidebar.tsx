"use client";

import { useRef, useState } from "react";
import { Check, Loader2, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import type { ChatHistory } from "@/lib/chat-history";
import type { Chat } from "@/lib/types";
import { formatDateTime, formatRelative, groupByAge } from "@/lib/format";
import { cn } from "@/lib/utils";

/** A chat that is not saved yet has a temporary id (only saved chats can be renamed or deleted). */
const isSaved = (id: string) => /^\d+$/.test(id);

/** The previous chats in the sidebar, grouped by age; open, rename and delete. */
export function ChatSidebar({
  chats,
  loading,
  error,
  hasMore,
  loadingMore,
  activeId,
  onSelect,
  onLoadMore,
  onRetry,
  onRename,
  onDelete,
  onPreviewDelete,
}: Omit<ChatHistory, "onNew">) {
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

  function item(c: Chat) {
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
                  e.stopPropagation(); // do not close the drawer on small screens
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
          title={[c.title, formatRelative(c.updatedAt), formatDateTime(c.updatedAt)].filter(Boolean).join("\n")}
          className={cn(
            "block w-full rounded-md px-3 py-1.5 text-left text-sm leading-snug transition-colors",
            active ? "bg-accent font-medium text-accent-foreground shadow-[inset_3px_0_0_var(--gold)]" : "hover:bg-surface-muted",
            // room for the rename and delete buttons (always shown on small screens)
            isSaved(c.id) && "max-lg:pr-20 lg:group-focus-within:pr-20 lg:group-hover:pr-20",
          )}
        >
          <span dir="auto" className="line-clamp-2 break-words">
            {c.title}
          </span>
        </button>
        {isSaved(c.id) && (
          <span className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center rounded-md lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Rename chat: ${c.title}`}
              title="Rename"
              onClick={() => startRename(c)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Delete chat: ${c.title}`}
              title="Delete"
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
  }

  return (
    <nav aria-label="Previous chats" className="px-2 pb-3">
      {loading && (
        <div className="space-y-2 px-1 pt-3" aria-busy="true" aria-label="Loading chats">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-9" />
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
        <p className="px-3 py-4 text-sm text-muted-foreground">No chats yet</p>
      )}
      {!loading &&
        groupByAge(chats ?? [], (c) => c.updatedAt).map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h2 className="px-3 pb-1 pt-3 text-xs font-semibold text-muted-foreground">{group.label}</h2>
            <ul className="space-y-0.5">{group.items.map(item)}</ul>
          </section>
        ))}
      {hasMore && !loading && (
        <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={onLoadMore} disabled={loadingMore}>
          {loadingMore && <Loader2 className="animate-spin" />} Show older chats
        </Button>
      )}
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
    </nav>
  );
}
