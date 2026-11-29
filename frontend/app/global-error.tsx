"use client"; // error boundaries are client components

import { useEffect } from "react";
import { MessageSquare, RefreshCw } from "lucide-react";
import { PageMessage } from "@/components/layout/page-message";
import { Button } from "@/components/ui/button";
import { applyTextSize } from "@/lib/text-size";
import "./globals.css";

/** The whole app crashed (also its frame): this page stands alone. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    try {
      document.documentElement.classList.toggle("dark", localStorage.getItem("theme") === "dark");
    } catch {
      /* storage unavailable: the light theme */
    }
    applyTextSize();
  }, [error]);
  return (
    <html lang="en">
      <body>
        <title>Something went wrong · Safety Assistant</title>
        <main className="min-h-dvh">
          <PageMessage
            title="Something went wrong"
            text="The application could not be shown. Try again; if it happens again, tell your administrator."
            actions={
              <>
                <Button variant="secondary" onClick={() => retry()}>
                  <RefreshCw /> Try again
                </Button>
                {/* A plain link: a full load of the chat page, so the app starts afresh. */}
                <Button asChild>
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the router may be the broken part */}
                  <a href="/">
                    <MessageSquare /> Back to chat
                  </a>
                </Button>
              </>
            }
          />
        </main>
      </body>
    </html>
  );
}
