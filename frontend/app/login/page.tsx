import type { Metadata } from "next";
import { LoginView } from "@/components/auth/login-view";

export const metadata: Metadata = { title: "Log in · Safety Assistant" };

export default function LoginPage() {
  return <LoginView />;
}
