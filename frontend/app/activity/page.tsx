import type { Metadata } from "next";
import { ActivityView } from "@/components/activity/activity-view";

export const metadata: Metadata = { title: "Activity · Safety Assistant" };

export default function Page() {
  return <ActivityView />;
}
