import * as v from "valibot";
import type { Server } from "bun";

/** Per-socket state kept by Bun between open, message and close. */
export type WsData = { authed: boolean; timer?: ReturnType<typeof setTimeout> };

export const SIGNAL_TOPIC = "signals";
export const AUTH_TIMEOUT_MS = 10_000;

const AuthMessage = v.object({
  type: v.literal("auth"),
  token: v.pipe(v.string(), v.minLength(1)),
});

/** Returns the token if the message is a valid auth message, otherwise null. */
export function parseAuthMessage(raw: unknown): string | null {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const result = v.safeParse(AuthMessage, parsed);
  return result.success ? result.output.token : null;
}

let server: Server<WsData> | null = null;

export function attachRealtime(s: Server<WsData>): void {
  server = s;
}

/**
 * Pushes a new signal to subscribed dashboards. Never throws: a broadcast
 * failure must not interrupt the engine tick that produced the signal.
 */
export function broadcastSignal(row: unknown): void {
  try {
    server?.publish(
      SIGNAL_TOPIC,
      JSON.stringify({ type: "signal", data: row }),
    );
  } catch (err) {
    console.error("[realtime] broadcast failed:", err);
  }
}
