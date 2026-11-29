"use client";

import { usePathname, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { ChatSidebar } from "@/components/chat/chat-sidebar";
import { Button } from "@/components/ui/button";
import { useChatHistory, wantNewChat } from "@/lib/chat-history";
import { NavLinks } from "./nav-links";

/**
 * The app's one sidebar (desktop column and drawer on small screens): "New chat", the pages, and on the chat page
 * the previous chats. Only the list of chats scrolls; on a very low screen the whole sidebar scrolls.
 */
export function SidebarBody({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
}) {
  const history = useChatHistory();
  const pathname = usePathname();
  const router = useRouter();
  const onChatPage = pathname === "/" && history !== null;

  function newChat() {
    if (onChatPage) history.onNew();
    else {
      wantNewChat();
      router.push("/");
    }
    onNavigate?.();
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className={collapsed ? "flex justify-center p-2 pb-0" : "p-3 pb-0"}>
        <Button
          onClick={newChat}
          size={collapsed ? "icon" : "lg"}
          className={collapsed ? undefined : "w-full"}
          aria-label={collapsed ? "New chat" : undefined}
          title={collapsed ? "New chat" : undefined}
        >
          <Plus /> {!collapsed && "New chat"}
        </Button>
      </div>
      <NavLinks onNavigate={onNavigate} collapsed={collapsed} />
      {!collapsed && onChatPage && (
        <div className="relative min-h-48 flex-1 overflow-y-auto border-t border-border">
          <ChatSidebar
            {...history}
            onSelect={(id) => {
              history.onSelect(id);
              onNavigate?.();
            }}
          />
        </div>
      )}
    </div>
  );
}
