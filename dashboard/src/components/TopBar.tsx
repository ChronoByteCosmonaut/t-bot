import type { BotStatus } from "@/lib/api";
import { ago, uptime } from "@/lib/format";

const STALE_AFTER_MS = 3 * 60_000;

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
  loading: boolean;
  acting: boolean;
  onRefresh: () => void;
  onTogglePause: () => void;
  onSignOut: () => void;
};

export function TopBar({
  email,
  status,
  loading,
  acting,
  onRefresh,
  onTogglePause,
  onSignOut,
}: Props) {
  const now = Date.now();
  const engine = engineState(status, now);
  const mode = status?.mode ?? "paper";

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
        <button type="button" className="btn" onClick={onRefresh} disabled={loading}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
        <button
          type="button"
          className={`btn ${status?.is_paused ? "btn-primary" : "btn-warn"}`}
          onClick={onTogglePause}
          disabled={acting || !status}
        >
          {status?.is_paused ? "Resume engine" : "Pause engine"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onSignOut} title={email}>
          Sign out
        </button>
      </div>
    </header>
  );
}
