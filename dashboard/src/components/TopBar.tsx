"use client";

import { useEffect, useState } from "react";
import type { BotStatus } from "@/lib/api";
import { ago, uptime } from "@/lib/format";

const STALE_AFTER_MS = 3 * 60_000;
const CONFIRM_WINDOW_MS = 4_000;

type EngineState = { label: string; tone: "pos" | "warn" | "neg" | "muted" };

export function engineState(status: BotStatus | null, now: number): EngineState {
  if (!status) return { label: "Offline", tone: "neg" };
  if (status.is_paused) return { label: "Paused", tone: "warn" };
  const last = status.last_tick_at ? Date.parse(status.last_tick_at) : NaN;
  if (!Number.isFinite(last) || now - last > STALE_AFTER_MS) {
    return { label: "Stale", tone: "neg" };
  }
  return { label: "Running", tone: "pos" };
}

type Props = {
  email: string;
  status: BotStatus | null;
  now: number;
  acting: boolean;
  onRefresh: () => void;
  onTogglePause: () => void;
  onSignOut: () => void;
};

export function TopBar({
  email,
  status,
  now,
  acting,
  onRefresh,
  onTogglePause,
  onSignOut,
}: Props) {
  const engine = engineState(status, now);
  const mode = status?.mode ?? "paper";
  const paused = status?.is_paused ?? false;

  // Pausing stops the engine, so it takes two clicks. Resuming is immediate.
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (!confirming) return;
    const id = setTimeout(() => setConfirming(false), CONFIRM_WINDOW_MS);
    return () => clearTimeout(id);
  }, [confirming]);

  const onPauseClick = () => {
    if (paused) {
      onTogglePause();
      return;
    }
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    onTogglePause();
  };

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark" aria-hidden>
          t
        </div>
        <div>
          <div className="brand-name">t-bot</div>
          <div className="muted small">BTC-EUR · 15m EMA 9/21</div>
        </div>
      </div>

      <div className="status-strip">
        <span className={`pill pill-${mode === "live" ? "live" : "paper"}`}>
          {mode === "live" ? "LIVE" : "PAPER"}
        </span>
        <span className={`pill pill-${engine.tone}`}>
          <span className="dot" aria-hidden /> {engine.label}
        </span>
        <span className="muted small">
          last tick {ago(status?.last_tick_at, now)}
        </span>
        <span className="muted small">uptime {uptime(status?.uptime_s)}</span>
      </div>

      <div className="actions">
        <div className="action-group">
          <button type="button" className="btn" onClick={onRefresh}>
            Refresh
          </button>
          <button
            type="button"
            className={`btn ${paused ? "btn-primary" : "btn-warn"} ${confirming ? "btn-confirm" : ""}`}
            onClick={onPauseClick}
            disabled={acting || !status}
          >
            {paused ? "Resume engine" : confirming ? "Click again to pause" : "Pause engine"}
          </button>
        </div>
        <span className="divider" aria-hidden />
        <div className="action-group">
          <button type="button" className="btn btn-ghost" onClick={onSignOut} title={email}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}
