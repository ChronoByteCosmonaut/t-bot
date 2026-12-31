"use client";

import { useEffect, useRef, useState } from "react";
import type { SignalRow } from "./api";

const STREAM_URL =
  (process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080").replace(/^http/, "ws") +
  "/ws";

export type StreamState = "connecting" | "live" | "offline";

type ServerMessage = { type: "ready" } | { type: "signal"; data: SignalRow };

const MAX_BACKOFF_MS = 30_000;

/**
 * Keeps a WebSocket open to the backend and calls onSignal for every new signal.
 * Authenticates with the JWT as the first message, and reconnects with backoff
 * when the connection drops.
 */
export function useSignalStream(token: string, onSignal: (row: SignalRow) => void): StreamState {
  const [state, setState] = useState<StreamState>("connecting");

  // Keep the latest callback without reconnecting every time the parent re-renders.
  const handler = useRef(onSignal);
  useEffect(() => {
    handler.current = onSignal;
  }, [onSignal]);

  useEffect(() => {
    if (!token) return;

    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;
    let disposed = false;

    const connect = () => {
      ws = new WebSocket(STREAM_URL);

      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: "auth", token }));
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        if (msg.type === "ready") {
          attempts = 0;
          setState("live");
        } else if (msg.type === "signal") {
          handler.current(msg.data);
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setState("offline");
        attempts += 1;
        retry = setTimeout(connect, Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempts));
      };
    };

    // Deferred so the first connect is a callback rather than a synchronous setState in the effect.
    const start = setTimeout(connect, 0);

    return () => {
      disposed = true;
      clearTimeout(start);
      clearTimeout(retry);
      ws?.close();
    };
  }, [token]);

  return state;
}
