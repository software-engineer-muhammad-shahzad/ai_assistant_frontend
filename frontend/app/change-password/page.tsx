import type { Metadata } from "next";
import { ChangePasswordView } from "@/components/auth/change-password-view";

export const metadata: Metadata = { title: "Change password · Safety Assistant" };

export default function ChangePasswordPage() {
  return <ChangePasswordView />;
}
