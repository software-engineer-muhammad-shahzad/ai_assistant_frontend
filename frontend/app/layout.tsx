import type { Metadata } from "next";
import { Suspense } from "react";
import "./globals.css";
import { AuthProvider } from "@/components/auth/auth-provider";
import { AppFrame } from "@/components/layout/app-frame";
import { ToastProvider } from "@/components/ui/toast";
import { THEME_INIT_SCRIPT } from "@/lib/theme-script";

export const metadata: Metadata = {
  title: "Safety Assistant",
  description: "Offline AI assistant for the safety management system",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the theme script adds the "dark" class before React loads.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          {/* The login system reads the current address, so it renders at request time. */}
          <Suspense fallback={null}>
            <AuthProvider>
              <AppFrame>{children}</AppFrame>
            </AuthProvider>
          </Suspense>
        </ToastProvider>
      </body>
    </html>
  );
}
