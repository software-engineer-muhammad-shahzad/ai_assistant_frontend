import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { PageMessage } from "@/components/layout/page-message";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found · Safety Assistant" };

export default function NotFound() {
  return (
    <PageMessage
      title="Page not found"
      text="There is no page at this address. It may have been moved, or the address was typed wrongly."
      actions={
        <Button asChild>
          <Link href="/">
            <MessageSquare /> Back to chat
          </Link>
        </Button>
      }
    />
  );
}
