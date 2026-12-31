"use client";

import { useCallback, useEffect, useState } from "react";
import {
  api,
  type BotStatus,
  type FeesResponse,
  type OrderRow,
  type PositionsResponse,
  type SignalRow,
} from "./api";
import { useSignalStream } from "./useSignalStream";

const POLL_MS = 20_000;
const FEES_POLL_MS = 10 * 60_000;

export type Section = "status" | "signals" | "orders" | "positions" | "fees";

type Attempt<T> = { data: T | null; error: string | null };

async function attempt<T>(p: Promise<T>): Promise<Attempt<T>> {
  try {
    return { data: await p, error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : "Request failed" };
  }
}

/**
 * Polls the backend. Each section is independent: a failing endpoint keeps its
 * last good data and reports its own error, so one broken panel never blanks the page.
 */
export function useDashboard(token: string) {
  const [status, setStatus] = useState<BotStatus | null>(null);
  const [signals, setSignals] = useState<SignalRow[] | null>(null);

  // A live row replaces the existing row for the same candle, so the list stays one row per candle.
  const onSignal = useCallback((row: SignalRow) => {
    setSignals((prev) => {
      const candle = row.raw_payload?.candle_start;
      const rest = (prev ?? []).filter((s) => s.raw_payload?.candle_start !== candle);
      return [row, ...rest].slice(0, 100);
    });
  }, []);
  const signalStream = useSignalStream(token, onSignal);
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [positions, setPositions] = useState<PositionsResponse | null>(null);
  const [fees, setFees] = useState<FeesResponse | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Section, string>>>({});
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Ticking clock so "last tick" and "updated" labels age without a data refresh.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    const [s, sig, o, pos] = await Promise.all([
      attempt(api.status(token)),
      attempt(api.signals(token)),
      attempt(api.orders(token)),
      attempt(api.positions(token)),
    ]);
    if (s.data) setStatus(s.data);
    if (sig.data) setSignals(sig.data);
    if (o.data) setOrders(o.data);
    if (pos.data) setPositions(pos.data);

    const next: Partial<Record<Section, string>> = {};
    if (s.error) next.status = s.error;
    if (sig.error) next.signals = sig.error;
    if (o.error) next.orders = o.error;
    if (pos.error) next.positions = pos.error;
    setErrors((prev) => ({ ...prev, ...next, fees: prev.fees }));
    setUpdatedAt(Date.now());
  }, [token]);

  const loadFees = useCallback(async () => {
    if (!token) return;
    const f = await attempt(api.fees(token));
    if (f.data) setFees(f.data);
    setErrors((prev) => ({ ...prev, fees: f.error ?? undefined }));
  }, [token]);

  useEffect(() => {
    if (!token) return;
    // Deferred so the first load is a callback, not a synchronous setState in the effect body.
    const first = setTimeout(() => {
      void refresh();
      void loadFees();
    }, 0);
    const poll = setInterval(() => void refresh(), POLL_MS);
    const feePoll = setInterval(() => void loadFees(), FEES_POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(poll);
      clearInterval(feePoll);
    };
  }, [token, refresh, loadFees]);

  const togglePause = useCallback(async () => {
    if (!status || !token) return;
    setActing(true);
    setActionError(null);
    try {
      await api.setPaused(token, !status.is_paused);
      await refresh();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Pause failed");
    } finally {
      setActing(false);
    }
  }, [status, token, refresh]);

  return {
    status,
    signals,
    signalStream,
    orders,
    positions,
    fees,
    errors,
    acting,
    actionError,
    updatedAt,
    now,
    refresh,
    togglePause,
  };
}
