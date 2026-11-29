/** The words for the "Search in" selection of a chat (chosen next to the message box, saved with the chat). */
import { KNOWLEDGE_NAME, KNOWLEDGE_SHORT, RECORDS_NAME } from "./source-names";
import type { SourceSelection } from "./types";

/** "All my documents + Policies / SOPs / …". `short` uses "Policies & SOPs". */
export function describeSelection(s: SourceSelection, short = false): string {
  const knowledge = short ? KNOWLEDGE_SHORT : KNOWLEDGE_NAME;
  const parts: string[] = [];
  if (s.my_uploads.mode === "all") parts.push("All my documents");
  else if (s.my_uploads.mode === "selected") {
    const n = s.my_uploads.doc_ids.length;
    parts.push(n === 1 ? "1 of my documents" : `${n} of my documents`);
  }
  if (s.knowledge.mode === "all") parts.push(knowledge);
  else if (s.knowledge.mode === "selected") {
    const n = s.knowledge.doc_ids.length;
    parts.push(`${knowledge} (${n} document${n === 1 ? "" : "s"})`);
  }
  if (s.records) parts.push(RECORDS_NAME);
  return parts.join(" + ");
}

/** The text of the button next to the message box: "All documents" when everything available is searched. */
export function shortSelection(s: SourceSelection): string {
  if (s.my_uploads.mode === "all" && s.knowledge.mode === "all") return "All documents";
  return describeSelection(s, true) || "Nothing selected";
}
