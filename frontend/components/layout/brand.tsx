import Image from "next/image";
import { cn } from "@/lib/utils";

/** The crest file in public/brand (shipped with the app: nothing is downloaded). */
const CREST_SRC = "/brand/crest.png";

/**
 * The Pakistan Navy crest on a small white round badge, so the dark blue crest stays visible in the dark theme too.
 * Purely decorative here: the name is always written next to it, or the badge only marks the assistant's messages.
 */
export function Crest({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-gold", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Image
        src={CREST_SRC}
        alt=""
        width={size}
        height={size}
        unoptimized
        loading="eager"
        className="size-[76%] object-contain"
      />
    </span>
  );
}

/** Crest, product name and organisation: the header, the log in page and the password page. */
export function Brand({ size = "md" }: { size?: "md" | "lg" }) {
  const large = size === "lg";
  return (
    <div className={cn("flex items-center", large ? "gap-3.5" : "gap-3")}>
      <Crest size={large ? 64 : 42} />
      <div className="min-w-0 leading-tight">
        <span className={cn("block truncate font-semibold tracking-tight", large ? "text-2xl" : "text-lg leading-6")}>
          Safety Assistant
        </span>
        <span className={cn("block truncate text-muted-foreground", large ? "text-sm" : "text-xs leading-4")}>
          Pakistan Navy
        </span>
      </div>
    </div>
  );
}
