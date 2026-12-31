"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import styles from "./page.module.css";
import { api, type BotStatus, type OrderRow, type SignalRow } from "@/lib/api";
import { authClient } from "@/lib/auth";

export default function DashboardPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Auth form state
  const [isSignUp, setIsSignUp] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Optional manual JWT fallback if session token isn't returned as a raw JWT
  const [token, setToken] = useState("");

  // Dashboard state
  const [status, setStatus] = useState<BotStatus | null>(null);
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (jwt: string) => {
    if (!jwt.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const [st, sig, ord] = await Promise.all([
        api.status(jwt),
        api.signals(jwt),
        api.orders(jwt),
      ]);
      setStatus(st);
      setSignals(sig);
      setOrders(ord);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await authClient.getSession();
        if (!active) return;
        if (data?.session) {
          setUserEmail(data.user.email);
          const sessionToken =
            "token" in data.session && typeof data.session.token === "string"
              ? data.session.token
              : (window.sessionStorage.getItem("tbot_jwt") ?? "");
          if (sessionToken) {
            setToken(sessionToken);
            await load(sessionToken);
          }
        }
      } catch {
        // Not signed in yet
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [load]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = isSignUp
        ? await authClient.signUp.email({ name, email, password })
        : await authClient.signIn.email({ email, password });

      const user = result.data?.user;
      if (user) {
        setUserEmail(user.email);
      }

      const { data: sessionData } = await authClient.getSession();
      const sessionToken =
        sessionData?.session &&
        "token" in sessionData.session &&
        typeof sessionData.session.token === "string"
          ? sessionData.session.token
          : "";

      if (sessionToken) {
        setToken(sessionToken);
        window.sessionStorage.setItem("tbot_jwt", sessionToken);
        await load(sessionToken);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await authClient.signOut();
      setUserEmail(null);
      setToken("");
      setStatus(null);
      setSignals([]);
      setOrders([]);
      window.sessionStorage.removeItem("tbot_jwt");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign out failed");
    } finally {
      setBusy(false);
    }
  };

  const togglePause = async () => {
    if (!status || !token) return;
    setBusy(true);
    setError(null);
    try {
      await api.setPaused(token, !status.is_paused);
      await load(token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Pause failed");
    } finally {
      setBusy(false);
    }
  };

  if (!authChecked) {
    return (
      <main className={styles.page}>
        <p className={styles.meta}>Checking session…</p>
      </main>
    );
  }

  if (!userEmail) {
    return (
      <main className={styles.page}>
        <form
          className={styles.authCard}
          onSubmit={(e) => void handleAuthSubmit(e)}
        >
          <h1 className={styles.title}>t-bot</h1>
          <p className={styles.meta}>
            {isSignUp ? "Create your operator account" : "Sign in to continue"}
          </p>

          {isSignUp && (
            <input
              type="text"
              className={styles.input}
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}

          <input
            type="email"
            className={styles.input}
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            type="password"
            className={styles.input}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {error && <p className={styles.error}>{error}</p>}

          <button type="submit" className={styles.button} disabled={busy}>
            {busy ? "Please wait…" : isSignUp ? "Sign up" : "Sign in"}
          </button>

          <button
            type="button"
            className={styles.authToggle}
            onClick={() => {
              setIsSignUp((v) => !v);
              setError(null);
            }}
          >
            {isSignUp
              ? "Already have an account? Sign in"
              : "Need an account? Sign up"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>t-bot Dashboard</h1>
          <p className={styles.meta}>
            {userEmail} ·{" "}
            {status
              ? `mode: ${status.mode} · ${status.is_paused ? "paused" : "running"} · cap: €${status.max_trade_eur}`
              : "disconnected"}
          </p>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            onClick={() => void load(token)}
            disabled={busy || !token}
          >
            Refresh
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => void togglePause()}
            disabled={busy || !status}
          >
            {status?.is_paused ? "Resume Engine" : "Pause Engine"}
          </button>
          <button
            type="button"
            className={styles.button}
            onClick={() => void handleSignOut()}
            disabled={busy}
          >
            Sign out
          </button>
        </div>
      </header>

      {!token && (
        <div className={styles.authRow}>
          <input
            type="password"
            className={styles.input}
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              window.sessionStorage.setItem("tbot_jwt", e.target.value);
            }}
            placeholder="Paste Bearer JWT if session didn't expose one…"
          />
          <button
            type="button"
            className={styles.button}
            onClick={() => void load(token)}
            disabled={busy || !token}
          >
            Connect
          </button>
        </div>
      )}

      {error && <p className={styles.error}>{error}</p>}

      <section className={styles.section}>
        <h2 className={styles.heading}>Recent Signals ({signals.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Pair</th>
                <th>TF</th>
                <th>Action</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {signals.map((s) => (
                <tr key={s.id}>
                  <td>{new Date(s.created_at).toLocaleTimeString()}</td>
                  <td>{s.product_id}</td>
                  <td>{s.timeframe}</td>
                  <td>{s.action}</td>
                  <td>{s.reason ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.heading}>Orders ({orders.length})</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Side</th>
                <th>Status</th>
                <th>Paper</th>
                <th>Quote EUR</th>
                <th>Base Qty</th>
                <th>Fill Price</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td>{o.side}</td>
                  <td>{o.status}</td>
                  <td className={o.is_paper ? undefined : styles.live}>
                    {o.is_paper ? "yes" : "LIVE"}
                  </td>
                  <td>{o.quote_eur}</td>
                  <td>{o.base_qty}</td>
                  <td>{o.fill_price ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
