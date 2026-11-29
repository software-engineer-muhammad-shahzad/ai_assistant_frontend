"use client"; // error boundaries are client components

import { useEffect } from "react";
import Link from "next/link";
import { MessageSquare, RefreshCw } from "lucide-react";
import { PageMessage } from "@/components/layout/page-message";
import { Button } from "@/components/ui/button";

/** A page crashed. The header and the menu stay; the person can try again or go back to the chat. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <PageMessage
      title="Something went wrong"
      text="This page could not be shown. Try again; if it happens again, tell your administrator what you were doing."
      actions={
        <>
          <Button variant="secondary" onClick={() => retry()}>
            <RefreshCw /> Try again
          </Button>
          <Button asChild>
            <Link href="/">
              <MessageSquare /> Back to chat
            </Link>
          </Button>
        </>
      }
    />
  );
}
