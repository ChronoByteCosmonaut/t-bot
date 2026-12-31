import type { SignalRow } from "@/lib/api";

const W = 720;
const H = 240;
const PAD = 14;

type Point = {
  t: number;
  close: number;
  ema9: number;
  ema21: number;
  action: SignalRow["action"];
};

/** One point per evaluated candle, oldest first. Rows without candle data are skipped. */
export function toPoints(signals: SignalRow[]): Point[] {
  return [...signals]
    .reverse()
    .flatMap((s) => {
      const p = s.raw_payload;
      const close = Number(p?.close);
      const ema9 = Number(p?.ema9);
      const ema21 = Number(p?.ema21);
      const t = Number(p?.candle_start);
      if (![close, ema9, ema21, t].every(Number.isFinite)) return [];
      return [{ t, close, ema9, ema21, action: s.action }];
    })
    .slice(-64);
}

export function EmaChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <div className="empty">Waiting for enough 15m candles to chart.</div>;
  }

  const values = points.flatMap((p) => [p.close, p.ema9, p.ema21]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const x = (i: number) => PAD + (i / (points.length - 1)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2);
  const line = (key: "close" | "ema9" | "ema21") =>
    points.map((p, i) => `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");

  const last = points[points.length - 1]!;
  const gap = last.ema9 - last.ema21;

  return (
    <div className="chart">
      <div className="chart-legend">
        <span><i className="sw sw-close" /> Close {last.close.toFixed(2)}</span>
        <span><i className="sw sw-ema9" /> EMA 9 {last.ema9.toFixed(2)}</span>
        <span><i className="sw sw-ema21" /> EMA 21 {last.ema21.toFixed(2)}</span>
        <span className={gap >= 0 ? "tone-pos" : "tone-neg"}>
          Spread {gap >= 0 ? "+" : ""}{gap.toFixed(2)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Close price with EMA 9 and EMA 21, with buy and sell markers"
        preserveAspectRatio="none"
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD}
            x2={W - PAD}
            y1={PAD + f * (H - PAD * 2)}
            y2={PAD + f * (H - PAD * 2)}
            className="grid-line"
          />
        ))}
        <polyline className="line-close" points={line("close")} />
        <polyline className="line-ema21" points={line("ema21")} />
        <polyline className="line-ema9" points={line("ema9")} />
        {points.map((p, i) =>
          p.action === "hold" ? null : (
            <circle
              key={p.t}
              cx={x(i)}
              cy={y(p.close)}
              r={5}
              className={`marker marker-${p.action}`}
            />
          ),
        )}
      </svg>
    </div>
  );
}
