import { Crest } from "@/components/layout/brand";

/** A whole-page message with the crest: page not found, something went wrong. */
export function PageMessage({ title, text, actions }: { title: string; text: string; actions: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <Crest size={72} />
      <h1 className="mt-5 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">{actions}</div>
    </div>
  );
}
