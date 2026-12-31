import type { SignalRow } from "@/lib/api";

const W = 720;
const H = 240;
const PAD = 14;

/** 15m candles. A gap longer than this means the engine was not evaluating. */
const CANDLE_S = 15 * 60;
const GAP_S = CANDLE_S * 2;
/** Horizontal room an outage takes, in candle widths. Keeps recent data readable. */
const GAP_UNITS = 3;

type Point = {
  t: number;
  close: number;
  ema9: number;
  ema21: number;
  action: SignalRow["action"];
};

type Gap = { fromIdx: number; toIdx: number; seconds: number };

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

/**
 * Candles are evenly spaced; an outage becomes a fixed-width break instead of
 * stretching the axis by real elapsed time.
 */
function layout(points: Point[]) {
  const xs: number[] = [];
  const gaps: Gap[] = [];
  let pos = 0;
  points.forEach((p, i) => {
    if (i > 0) {
      const dt = p.t - points[i - 1]!.t;
      if (dt > GAP_S) {
        gaps.push({ fromIdx: i - 1, toIdx: i, seconds: dt });
        pos += GAP_UNITS;
      } else {
        pos += Math.max(1, Math.round(dt / CANDLE_S));
      }
    }
    xs.push(pos);
  });
  return { xs, total: pos, gaps };
}

function durationLabel(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function EmaChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <div className="empty">Waiting for enough 15m candles to chart.</div>;
  }

  const values = points.flatMap((p) => [p.close, p.ema9, p.ema21]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const { xs, total, gaps } = layout(points);
  const x = (pos: number) => PAD + (pos / Math.max(total, 1)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - min) / span) * (H - PAD * 2);

  // Continuous runs of candles, split wherever an outage sits between them.
  const runs: Array<[number, number]> = [];
  let start = 0;
  for (const g of gaps) {
    runs.push([start, g.fromIdx]);
    start = g.toIdx;
  }
  runs.push([start, points.length - 1]);

  const linePoints = (from: number, to: number, key: "close" | "ema9" | "ema21") => {
    const out: string[] = [];
    for (let i = from; i <= to; i++) {
      out.push(`${x(xs[i]!).toFixed(1)},${y(points[i]![key]).toFixed(1)}`);
    }
    return out.join(" ");
  };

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
        <defs>
          {/* Brand gradient from the logo mark (mint to blue), faded for background use. */}
          <linearGradient id="gap-brand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7ee2b8" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#58a6ff" stopOpacity="0.14" />
          </linearGradient>
        </defs>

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

        {gaps.map((g) => (
          <rect
            key={`gap-${g.fromIdx}`}
            x={x(xs[g.fromIdx]!)}
            y={PAD}
            width={Math.max(x(xs[g.toIdx]!) - x(xs[g.fromIdx]!), 1)}
            height={H - PAD * 2}
            fill="url(#gap-brand)"
            className="gap-band"
          >
            <title>Engine not evaluating for {durationLabel(g.seconds)}</title>
          </rect>
        ))}

        {(["close", "ema21", "ema9"] as const).map((key) =>
          runs.map(([from, to]) =>
            to <= from ? null : (
              <polyline
                key={`${key}-${from}`}
                className={`line-${key}`}
                points={linePoints(from, to, key)}
              />
            ),
          ),
        )}

        {points.map((p, i) =>
          p.action === "hold" ? null : (
            <circle
              key={p.t}
              cx={x(xs[i]!)}
              cy={y(p.close)}
              r={5}
              className={`marker marker-${p.action}`}
            />
          ),
        )}
      </svg>
      {gaps.length > 0 && (
        <p className="muted small">
          Shaded breaks: engine was not evaluating ({gaps.length} gap{gaps.length > 1 ? "s" : ""}).
        </p>
      )}
    </div>
  );
}
