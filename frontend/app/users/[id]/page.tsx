import type { Metadata } from "next";
import { UserDetailView } from "@/components/users/user-detail-view";

export const metadata: Metadata = { title: "User · Safety Assistant" };

export default function UserDetailPage() {
  return <UserDetailView />;
}
