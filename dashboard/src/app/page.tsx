"use client";

import { useEffect, useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { Dashboard } from "@/components/Dashboard";
import { authClient, getAccessToken } from "@/lib/auth";

type Session = { email: string; token: string };

const TOKEN_KEY = "tbot_jwt";

export default function Page() {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await authClient.getSession();
        if (!active || !data?.session || !data.user) return;
        const token =
          (await getAccessToken()) ?? window.sessionStorage.getItem(TOKEN_KEY) ?? "";
        setSession({ email: data.user.email, token });
      } catch {
        // Not signed in.
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const signedIn = (email: string, token: string) => {
    if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
    setSession({ email, token });
  };

  const setToken = (token: string) => {
    window.sessionStorage.setItem(TOKEN_KEY, token);
    setSession((s) => (s ? { ...s, token } : s));
  };

  const signOut = async () => {
    try {
      await authClient.signOut();
    } finally {
      window.sessionStorage.removeItem(TOKEN_KEY);
      setSession(null);
    }
  };

  if (checking) {
    return (
      <main className="auth-wrap">
        <p className="muted">Checking session…</p>
      </main>
    );
  }

  if (!session) return <AuthCard onSignedIn={signedIn} />;

  return (
    <Dashboard
      email={session.email}
      token={session.token}
      onTokenChangeAction={setToken}
      onSignOutAction={() => void signOut()}
    />
  );
}
