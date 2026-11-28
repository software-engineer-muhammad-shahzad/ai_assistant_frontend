"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { ApiError, setAuthHandlers } from "@/lib/api";
import * as authApi from "@/lib/auth-api";
import type { AuthUser, KnowledgeGrantInfo, SpeechInfo } from "@/lib/types";

type Status = "loading" | "anon" | "authed" | "must-change" | "error";

interface AuthContextValue {
  status: Status;
  error: string | null;
  user: AuthUser | null;
  isAdmin: boolean;
  /** ADMIN, or a USER whose temporary MANAGE_KNOWLEDGE permission is active. */
  canManageKnowledge: boolean;
  grant: KnowledgeGrantInfo | null;
  /** Speech features the server offers (both false when speech is off or the models are missing). */
  speech: SpeechInfo;
  signIn: (employeeNo: string, password: string) => Promise<authApi.LoginResult>;
  signOut: () => Promise<void>;
  /** Ask the backend again who is logged in (also after a permission change). */
  reload: () => Promise<void>;
  /** After a password change the session is over: forget the user. */
  endSession: () => void;
}

const NO_SPEECH: SpeechInfo = { enabled: false, stt: false, tts: false, max_audio_seconds: 60 };

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>");
  return value;
}

/** The login address that remembers which page the person wanted. */
export function loginUrlFor(path: string): string {
  return path === "/" || path.startsWith("/login") || path.startsWith("/change-password")
    ? "/login"
    : `/login?next=${encodeURIComponent(path)}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const [state, setState] = useState<{
    status: Status;
    error: string | null;
    user: AuthUser | null;
    canManageKnowledge: boolean;
    grant: KnowledgeGrantInfo | null;
    speech: SpeechInfo;
  }>({ status: "loading", error: null, user: null, canManageKnowledge: false, grant: null, speech: NO_SPEECH });

  const anon = useCallback(
    () =>
      setState({ status: "anon", error: null, user: null, canManageKnowledge: false, grant: null, speech: NO_SPEECH }),
    [],
  );

  const reload = useCallback(async () => {
    try {
      const me = await authApi.getMe();
      setState({
        status: "authed",
        error: null,
        user: me.user,
        canManageKnowledge: me.can_manage_knowledge,
        grant: me.knowledge_grant,
        speech: me.speech ?? NO_SPEECH,
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) anon();
      else if (e instanceof ApiError && e.status === 403)
        setState({ status: "must-change", error: null, user: null, canManageKnowledge: false, grant: null, speech: NO_SPEECH });
      else
        setState((s) => ({
          ...s,
          status: "error",
          error: e instanceof Error ? e.message : "Could not reach the backend.",
        }));
    }
  }, [anon]);

  useEffect(() => {
    // Load the session once when the app starts.
    void reload();
  }, [reload]);

  // Any 401 from any API call: forget the user and go to /login (remember the page).
  useEffect(() => {
    setAuthHandlers({
      onUnauthorized: () => {
        anon();
        const here = pathRef.current;
        if (here !== "/login") router.replace(loginUrlFor(here));
      },
      onPermissionLost: () => void reload(),
    });
    return () => setAuthHandlers(null);
  }, [anon, reload, router]);

  const signIn = useCallback(
    async (employeeNo: string, password: string) => {
      const result = await authApi.login(employeeNo.trim(), password);
      await reload();
      return result;
    },
    [reload],
  );

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      /* the cookie is cleared by the server when it can be reached */
    }
    anon();
    router.replace("/login");
  }, [anon, router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: state.status,
      error: state.error,
      user: state.user,
      isAdmin: state.user?.role === "ADMIN",
      canManageKnowledge: state.canManageKnowledge,
      grant: state.grant,
      speech: state.speech,
      signIn,
      signOut,
      reload,
      endSession: anon,
    }),
    [state, signIn, signOut, reload, anon],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
