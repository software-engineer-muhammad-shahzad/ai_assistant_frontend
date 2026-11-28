import type { Metadata } from "next";
import { ArchivesView } from "@/components/archives/archives-view";

export const metadata: Metadata = { title: "Archives · Safety Assistant" };

export default function Page() {
  return <ArchivesView />;
}
