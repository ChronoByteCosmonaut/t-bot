import type { SignalRow } from "@/lib/api";
import { timeOf } from "@/lib/format";

const ROWS = 25;

const SKIP_MARK = " · skipped: ";

/** Turns the engine's reason text into a short label, tone and optional skip note. */
function crossover(reason: string | null): {
  label: string;
  tone: "pos" | "neg" | "muted";
  skipped: string | null;
} {
  if (!reason) return { label: "—", tone: "muted", skipped: null };
  const [base, skip] = reason.split(SKIP_MARK);
  const skipped = skip ?? null;
  if (base!.includes("above")) return { label: "EMA 9 crossed above EMA 21", tone: "pos", skipped };
  if (base!.includes("below")) return { label: "EMA 9 crossed below EMA 21", tone: "neg", skipped };
  return { label: "No crossover", tone: "muted", skipped };
}

export function SignalLog({
  signals,
  error,
}: {
  signals: SignalRow[] | null;
  error?: string;
}) {
  if (error && !signals) return <p className="banner banner-error">{error}</p>;
  if (!signals) return <div className="empty">Loading signals…</div>;
  if (signals.length === 0) return <div className="empty">No signals yet.</div>;

  return (
    <div className="table-wrap">
      <table className="table signal-table">
        <thead>
          <tr>
            <th>Candle</th>
            <th>Action</th>
            <th className="num">Close</th>
            <th className="num">EMA 9</th>
            <th className="num">EMA 21</th>
            <th>Reason</th>
          </tr>
        </thead>
        <tbody>
          {signals.slice(0, ROWS).map((s) => {
            const reason = crossover(s.reason);
            return (
              <tr key={s.id} className={s.action === "hold" ? "row-hold" : "row-cross"}>
                <td className="muted">
                  {timeOf(s.raw_payload?.candle_start ? Number(s.raw_payload.candle_start) : s.created_at)}
                </td>
                <td>
                  <span className={`pill pill-${s.action}`}>{s.action}</span>
                </td>
                <td className="num">{s.raw_payload?.close ?? "—"}</td>
                <td className="num">{s.raw_payload?.ema9 ?? "—"}</td>
                <td className="num">{s.raw_payload?.ema21 ?? "—"}</td>
                <td>
                  <span className={`reason reason-${reason.tone}`}>{reason.label}</span>
                  {reason.skipped && (
                    <span className="pill pill-warn skip-note" title="The engine did not place an order">
                      skipped: {reason.skipped}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
