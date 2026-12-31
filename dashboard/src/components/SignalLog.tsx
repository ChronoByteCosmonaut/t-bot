import type { SignalRow } from "@/lib/api";
import { timeOf } from "@/lib/format";

const ROWS = 25;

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
      <table className="table">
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
          {signals.slice(0, ROWS).map((s) => (
            <tr key={s.id}>
              <td className="muted">{timeOf(s.raw_payload?.candle_start ? Number(s.raw_payload.candle_start) : s.created_at)}</td>
              <td>
                <span className={`pill pill-${s.action}`}>{s.action}</span>
              </td>
              <td className="num">{s.raw_payload?.close ?? "—"}</td>
              <td className="num">{s.raw_payload?.ema9 ?? "—"}</td>
              <td className="num">{s.raw_payload?.ema21 ?? "—"}</td>
              <td className="muted">{s.reason ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
