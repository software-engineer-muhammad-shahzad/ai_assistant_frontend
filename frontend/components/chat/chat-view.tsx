"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { History, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CHATS_PAGE_SIZE,
  attachFile,
  deleteChat,
  detachFile,
  getChat,
  getChatFiles,
  listChats,
  renameChat,
  saveChatSources,
  streamChat,
  type ChatOptions,
} from "@/lib/api";
import { clearSources, publishSources, refreshUploads } from "@/lib/chat-sources";
import { DEFAULT_SELECTION, type Attached, type Chat, type DocTask, type Message, type SourceSelection, type Source, type Suggestion } from "@/lib/types";
import { Skeleton } from "@/components/ui/card";
import { uid } from "@/lib/utils";
import { ChatEmpty } from "./chat-empty";
import { ChatInput } from "./chat-input";
import { ChatSidebar } from "./chat-sidebar";
import { MessageBubble, ThinkingBubble } from "./message-bubble";

export function ChatView() {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [total, setTotal] = useState(0); // chats the user has in all (the list may show only some)
  const [loadingMore, setLoadingMore] = useState(false);
  const [opening, setOpening] = useState<string | null>(null); // a saved chat whose messages are being fetched
  const [openError, setOpenError] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  const [draft, setDraft] = useState<Message[]>([]); // messages of a not-yet-saved new chat
  const [draftAttached, setDraftAttached] = useState<Attached | null>(null); // the file attached before the first question
  const [draftSources, setDraftSources] = useState<SourceSelection>(DEFAULT_SELECTION); // "Search in" of a new chat
  const [progress, setProgress] = useState<string | null>(null); // "Reading page 3 of 12…"
  const [pending, setPending] = useState(false);
  const [prefill, setPrefill] = useState<{ text: string } | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false); // drawer on small screens
  const [listOpen, setListOpen] = useState(true); // chat list on large screens
  const [streaming, setStreaming] = useState(false); // answer words are arriving
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stickToBottom = useRef(true); // false once the user scrolls up to read

  const busy = pending || streaming;

  // Leaving the page stops the answer.
  useEffect(() => () => abortRef.current?.abort(), []);

  const [reloadKey, setReloadKey] = useState(0); // changes when the user presses "Try again"

  useEffect(() => {
    let cancelled = false;
    listChats(1)
      .then((first) => {
        if (cancelled) return;
        setChats(first.chats);
        setTotal(first.total);
        setListError(null);
        // "Open chat" in My Uploads leads here with ?chat=<id>
        const wanted = new URLSearchParams(window.location.search).get("chat");
        if (wanted && /^\d+$/.test(wanted)) {
          getChat(wanted)
            .then((full) => {
              if (cancelled) return;
              setChats((prev) => [full, ...(prev ?? []).filter((c) => c.id !== full.id)]);
              setActiveId(full.id);
            })
            .catch(() => undefined); // a deleted chat simply is not opened
        }
      })
      .catch((e) => {
        if (cancelled) return;
        setListError(e instanceof Error ? e.message : "Could not load your chats.");
        setChats([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function retryList() {
    setLoading(true);
    setListError(null);
    setReloadKey((k) => k + 1);
  }

  async function loadMore() {
    setLoadingMore(true);
    try {
      // The next page after the saved chats already in the list.
      const page = Math.floor((chats ?? []).filter((c) => /^\d+$/.test(c.id)).length / CHATS_PAGE_SIZE) + 1;
      const more = await listChats(page);
      setChats((prev) => {
        const have = new Set((prev ?? []).map((c) => c.id));
        return [...(prev ?? []), ...more.chats.filter((c) => !have.has(c.id))];
      });
      setTotal(more.total);
    } catch (e) {
      setListError(e instanceof Error ? e.message : "Could not load more chats.");
    } finally {
      setLoadingMore(false);
    }
  }

  const activeChat = chats?.find((c) => c.id === activeId) ?? null;
  const messages = activeChat ? activeChat.messages : draft;
  const attached = activeChat ? (activeChat.attached ?? null) : draftAttached;
  const chatSources = activeChat ? (activeChat.sources ?? DEFAULT_SELECTION) : draftSources;

  /** Change "Search in". A saved chat keeps it (restored when the chat is reopened). */
  function changeSources(next: SourceSelection) {
    if (!activeChat) {
      setDraftSources(next);
      return;
    }
    const id = activeChat.id;
    setChats((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, sources: next } : c)));
    if (/^\d+$/.test(id)) void saveChatSources(id, next).catch(() => undefined); // it is saved again with the next question
  }

  // The left sidebar shows and changes the selection of the open chat.
  const changeRef = useRef<(next: SourceSelection) => void>(() => undefined);
  useEffect(() => {
    changeRef.current = changeSources;
  });
  useEffect(() => {
    publishSources(chatSources, (next) => changeRef.current(next));
  }, [chatSources]);
  useEffect(() => () => clearSources(), []);

  // Keep the newest text in view, unless the user has scrolled up to read.
  const lastLength = messages.length ? messages[messages.length - 1].content.length : 0;
  useEffect(() => {
    if (!stickToBottom.current) return;
    bottomRef.current?.scrollIntoView({ behavior: streaming ? "auto" : "smooth", block: "end" });
  }, [messages.length, lastLength, pending, streaming]);

  const newChat = useCallback(() => {
    setActiveId(null);
    setDraft([]);
    setDraftAttached(null);
    setDraftSources(DEFAULT_SELECTION);
    setSidebarOpen(false);
  }, []);

  /** Open a saved chat: fetch all its messages (sources, citations, follow-up chips) the first time. */
  const selectChat = useCallback(
    async (id: string) => {
      setActiveId(id);
      setOpenError(null);
      setSidebarOpen(false);
      stickToBottom.current = true;
      const known = chats?.find((c) => c.id === id);
      if (!known || known.loaded) return;
      setOpening(id);
      try {
        const full = await getChat(id);
        setChats((prev) => (prev ?? []).map((c) => (c.id === id ? full : c)));
      } catch (e) {
        if (activeIdRef.current === id) {
          setOpenError(e instanceof Error ? e.message : "Could not open this chat.");
        }
      } finally {
        setOpening((o) => (o === id ? null : o));
      }
    },
    [chats],
  );

  async function rename(id: string, title: string) {
    const saved = await renameChat(id, title);
    setChats((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, title: saved } : c)));
  }

  async function remove(id: string) {
    await deleteChat(id);
    setChats((prev) => (prev ?? []).filter((c) => c.id !== id));
    setTotal((t) => Math.max(0, t - 1));
    if (activeIdRef.current === id) newChat();
  }

  /** A file was uploaded and read: it becomes this chat's document (saved with the chat once the chat exists). */
  async function onAttached(fileName: string, docId: number) {
    const value: Attached = { fileName, state: "ready" };
    refreshUploads(); // the new file appears in the sidebar list, ticked
    // The new file is selected under My documents ("all my documents" already includes it).
    if (docId && chatSources.my_uploads.mode !== "all") {
      const ids = chatSources.my_uploads.mode === "selected" ? chatSources.my_uploads.doc_ids : [];
      changeSources({ ...chatSources, my_uploads: { mode: "selected", doc_ids: ids.includes(docId) ? ids : [...ids, docId] } });
    }
    if (!activeChat) {
      setDraftAttached(value);
      return;
    }
    const id = activeChat.id;
    setChats((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, attached: value } : c)));
    if (/^\d+$/.test(id)) {
      try {
        await attachFile(id, fileName);
      } catch {
        /* it is sent again with the next question */
      }
    }
  }

  async function onDetach() {
    if (!activeChat) {
      setDraftAttached(null);
      return;
    }
    const id = activeChat.id;
    setChats((prev) => (prev ?? []).map((c) => (c.id === id ? { ...c, attached: null } : c)));
    if (/^\d+$/.test(id)) {
      try {
        await detachFile(id);
      } catch {
        /* the chip is gone on screen; the next question corrects the saved state */
      }
    }
  }

  /** Quick action buttons: Summarize, Key points, Extract key facts, Exact quotes. */
  function quick(task: DocTask, text: string) {
    void send(text, [], { task });
  }

  /** "Search only <file>?" Yes: use that selection and ask the same question again. No: just hide the question. */
  function answerSuggestion(index: number, accept: boolean, suggestion: Suggestion) {
    const question = messages[index];
    if (!question || question.role !== "user" || !activeChat) return;
    const id = activeChat.id;
    setChats((prev) =>
      (prev ?? []).map((c) =>
        c.id === id ? { ...c, messages: c.messages.map((m) => (m.id === question.id ? { ...m, suggestion: null } : m)) } : c,
      ),
    );
    if (accept) {
      changeSources(suggestion.sources);
      void send(question.content, [], { sources: suggestion.sources });
    }
  }

  async function send(text: string, attachments: string[], options: ChatOptions = {}) {
    const userMsg: Message = {
      id: uid(),
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
      attachments: attachments.length ? attachments : undefined,
    };

    // The backend keeps the conversation: it sends the model the last saved messages of this chat.
    // Append the user message to the active chat (or start a new one: the backend creates it and
    // tells us its id in the first event).
    let current: Chat;
    if (activeChat) {
      current = { ...activeChat, messages: [...activeChat.messages, userMsg], updatedAt: userMsg.createdAt };
    } else {
      current = {
        id: `new-${uid()}`,
        title: text.length > 60 ? `${text.slice(0, 60)}…` : text,
        updatedAt: userMsg.createdAt,
        messages: [...draft, userMsg],
        loaded: true,
      };
      setDraft([]);
      setActiveId(current.id);
    }
    let chatId = current.id; // becomes the saved id when the backend answers with it
    commit(current);
    stickToBottom.current = true;
    setPending(true); // "Thinking..." until the first words arrive
    setProgress(null);
    const attachedName = attached?.fileName;
    let searchedIn: string | undefined;
    let suggestion: Suggestion | null = null;

    const controller = new AbortController();
    abortRef.current = controller;
    const assistantId = uid();
    let answer = "";
    let sources: Source[] | undefined;
    let searchedAs: string | undefined;
    let followups: string[] | undefined;
    let started = false;
    let failure: string | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    // Put the text received so far on screen.
    const show = () => {
      timer = undefined;
      showAnswer(chatId, assistantId, answer, sources);
    };

    try {
      await streamChat(text, /^\d+$/.test(chatId) ? chatId : null, controller.signal, {
        onSession: (session) => {
          if (session.id === chatId) return;
          const old = chatId;
          chatId = session.id;
          current = { ...current, id: session.id, title: session.title, attached: session.attached ?? current.attached };
          setChats((prev) =>
            (prev ?? []).map((c) =>
              c.id === old ? { ...c, id: session.id, title: session.title, attached: session.attached ?? c.attached } : c,
            ),
          );
          setTotal((t) => t + 1);
          if (activeIdRef.current === old) setActiveId(session.id);
        },
        onScope: (s) => {
          searchedIn = s.label;
          suggestion = s.suggestion;
          setChats((prev) =>
            (prev ?? []).map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === userMsg.id ? { ...m, searchedIn: s.label, suggestion: s.suggestion } : m,
                    ),
                  }
                : c,
            ),
          );
        },
        onProgress: (message) => setProgress(message),
        onQuery: (english) => {
          searchedAs = english;
          setChats((prev) =>
            (prev ?? []).map((c) =>
              c.id === chatId
                ? { ...c, messages: c.messages.map((m) => (m.id === userMsg.id ? { ...m, searchedAs: english } : m)) }
                : c,
            ),
          );
        },
        onSources: (s) => {
          sources = s.length ? s : undefined;
        },
        onFollowups: (q) => {
          followups = q.length ? q : undefined;
        },
        // The model wrote the suggestions as normal text: show the cleaned answer instead.
        onFinalAnswer: (text) => {
          answer = text;
          if (timer !== undefined) clearTimeout(timer);
          show();
        },
        onToken: (piece) => {
          answer += piece;
          if (!started) {
            started = true;
            setProgress(null);
            setPending(false);
            setStreaming(true);
            show();
          } else if (timer === undefined) {
            timer = setTimeout(show, 50); // update the screen about 20 times a second
          }
        },
      }, { ...options, sources: options.sources ?? chatSources, attachedFileName: attachedName });
    } catch (e) {
      // Pressing Stop is not an error: keep whatever text arrived.
      if (!controller.signal.aborted) {
        failure = e instanceof Error ? e.message : "Sorry, I could not get an answer. Please try again.";
      }
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      abortRef.current = null;
    }

    const finalMessages = current.messages.map((m) =>
      m.id === userMsg.id ? { ...m, ...(searchedAs ? { searchedAs } : {}), searchedIn, suggestion } : m,
    );
    if (answer) {
      finalMessages.push({
        id: assistantId,
        role: "assistant",
        content: answer,
        sources,
        followups,
        createdAt: new Date().toISOString(),
      });
    }
    if (failure) {
      finalMessages.push({
        id: uid(),
        role: "assistant",
        content: failure,
        error: true,
        createdAt: new Date().toISOString(),
      });
    }
    commit({ ...current, id: chatId, messages: finalMessages, updatedAt: new Date().toISOString() });
    setProgress(null);
    setPending(false);
    setStreaming(false);
  }

  function stop() {
    abortRef.current?.abort();
  }

  /** Add or update the assistant message that is being streamed. */
  function showAnswer(chatId: string, messageId: string, content: string, sources?: Source[]) {
    setChats((prev) =>
      (prev ?? []).map((c) => {
        if (c.id !== chatId) return c;
        const exists = c.messages.some((m) => m.id === messageId);
        return {
          ...c,
          messages: exists
            ? c.messages.map((m) => (m.id === messageId ? { ...m, content, sources } : m))
            : [
                ...c.messages,
                { id: messageId, role: "assistant", content, sources, createdAt: new Date().toISOString() },
              ],
        };
      }),
    );
  }

  /** Keep the on-screen list in step with what was just asked / answered (the backend saves it itself). */
  function commit(chat: Chat) {
    setChats((prev) => {
      const rest = (prev ?? []).filter((c) => c.id !== chat.id);
      // Keep list order stable for existing chats; new chats go to the top.
      const existed = (prev ?? []).some((c) => c.id === chat.id);
      return existed
        ? (prev ?? []).map((c) => (c.id === chat.id ? chat : c))
        : [chat, ...rest];
    });
  }

  const sidebar = (
    <ChatSidebar
      chats={chats}
      loading={loading}
      error={listError}
      hasMore={(chats ?? []).filter((c) => /^\d+$/.test(c.id)).length < total}
      loadingMore={loadingMore}
      activeId={activeId}
      onNew={newChat}
      onSelect={(id) => void selectChat(id)}
      onLoadMore={() => void loadMore()}
      onRetry={retryList}
      onRename={rename}
      onDelete={remove}
      onPreviewDelete={async (id) => (/^\d+$/.test(id) ? (await getChatFiles(id)).files : [])}
    />
  );

  return (
    <div className="flex h-full min-h-0">
      {/* Desktop chat list */}
      {listOpen && (
        <aside
          id="chat-list"
          className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block"
        >
          {sidebar}
        </aside>
      )}

      {/* Mobile / tablet chat list */}
      <DialogPrimitive.Root open={sidebarOpen} onOpenChange={setSidebarOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-border bg-surface shadow-xl lg:hidden">
            <DialogPrimitive.Title className="sr-only">Chats</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Start a new chat or open a previous one
            </DialogPrimitive.Description>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" className="absolute right-2 top-2" aria-label="Close chat list">
                <X />
              </Button>
            </DialogPrimitive.Close>
            <div className="pt-10">{sidebar}</div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <section className="flex min-w-0 flex-1 flex-col" aria-label="Conversation">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          {/* Small screens: open the chat list as a drawer */}
          <Button
            variant="secondary"
            size="sm"
            className="lg:hidden"
            onClick={() => setSidebarOpen(true)}
          >
            <History /> Chats
          </Button>
          {/* Large screens: show / hide the chat list */}
          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:inline-flex"
            onClick={() => setListOpen((o) => !o)}
            aria-label={listOpen ? "Hide chat list" : "Show chat list"}
            aria-expanded={listOpen}
            aria-controls="chat-list"
            title={listOpen ? "Hide chat list" : "Show chat list"}
          >
            {listOpen ? <PanelLeftClose /> : <PanelLeftOpen />}
          </Button>
          <span className="truncate text-sm text-muted-foreground">
            {activeChat?.title ?? "New chat"}
          </span>
        </div>

        <div
          className="min-h-0 flex-1 overflow-y-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
        >
          {opening !== null && opening === activeId ? (
            <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 md:px-6" aria-busy="true" aria-label="Loading chat">
              <Skeleton className="ml-auto h-12 w-2/3" />
              <Skeleton className="h-28" />
              <Skeleton className="ml-auto h-12 w-1/2" />
              <Skeleton className="h-28" />
            </div>
          ) : openError && activeChat && !activeChat.loaded ? (
            <div role="alert" className="mx-auto max-w-3xl px-4 py-10 text-center text-sm text-danger">
              <p>{openError}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => void selectChat(activeChat.id)}>
                Try again
              </Button>
            </div>
          ) : messages.length === 0 && !pending ? (
            <ChatEmpty onPick={(q) => setPrefill({ text: q })} />
          ) : (
            <div
              role="log"
              aria-live="polite"
              aria-label="Messages"
              className="mx-auto max-w-3xl space-y-6 px-4 py-6 md:px-6"
            >
              {messages.map((m, index) => (
                <MessageBubble
                  key={m.id}
                  message={m}
                  streaming={streaming && index === messages.length - 1}
                  onAsk={(q) => void send(q, [])}
                  busy={busy}
                  onSuggest={m.role === "user" ? (accept, s) => answerSuggestion(index, accept, s) : undefined}
                />
              ))}
              {pending && <ThinkingBubble label={progress ?? "Thinking…"} />}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        <ChatInput
          disabled={busy}
          onSend={(text, files) => void send(text, files)}
          onStop={stop}
          prefill={prefill}
          attached={attached}
          selection={chatSources}
          onAttached={(name, docId) => void onAttached(name, docId)}
          onDetach={() => void onDetach()}
          onQuick={quick}
        />
      </section>
    </div>
  );
}
