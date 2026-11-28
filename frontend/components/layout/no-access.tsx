import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export function NoAccess() {
  return (
    <div className="mx-auto max-w-lg py-16">
      <EmptyState
        icon={Lock}
        title="No access"
        description="You do not have permission to open this page. If you think you should, ask an administrator."
        action={
          <Button asChild>
            <Link href="/">Back to chat</Link>
          </Button>
        }
      />
    </div>
  );
}
