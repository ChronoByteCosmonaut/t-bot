import type { SignalRow } from "@/lib/api";
import { timeOf } from "@/lib/format";

// viewBox units. The SVG keeps this aspect ratio, so text and markers never distort.
const W = 720;
const H = 340;
const LEFT = 56; // room for the price axis labels
const RIGHT = 12;
const TOP = 14;
const BOTTOM = 14;
const TICKS = 4; // grid intervals on the price axis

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

const signed = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;

export function EmaChart({ points }: { points: Point[] }) {
  if (points.length < 2) {
    return <div className="empty">Waiting for enough 15m candles to chart.</div>;
  }

  const values = points.flatMap((p) => [p.close, p.ema9, p.ema21]);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const pad = (rawMax - rawMin || 1) * 0.08;
  const lo = rawMin - pad;
  const hi = rawMax + pad;

  const { xs, total, gaps } = layout(points);
  const x = (pos: number) => LEFT + (pos / Math.max(total, 1)) * (W - LEFT - RIGHT);
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM);

  const ticks = Array.from({ length: TICKS + 1 }, (_, i) => lo + (i * (hi - lo)) / TICKS);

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
          Spread {signed(gap)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Close price with EMA 9 and EMA 21, with buy and sell markers"
      >
        <defs>
          {/* Brand gradient from the logo mark (mint to blue), faded for background use. */}
          <linearGradient id="gap-brand" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7ee2b8" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#58a6ff" stopOpacity="0.07" />
          </linearGradient>
        </defs>

        {ticks.map((v) => (
          <g key={`tick-${v}`}>
            <line x1={LEFT} x2={W - RIGHT} y1={y(v)} y2={y(v)} className="grid-line" />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end" className="axis-label">
              {v.toLocaleString("en-IE", { maximumFractionDigits: 0 })}
            </text>
          </g>
        ))}

        {gaps.map((g) => (
          <rect
            key={`gap-${g.fromIdx}`}
            x={x(xs[g.fromIdx]!)}
            y={TOP}
            width={Math.max(x(xs[g.toIdx]!) - x(xs[g.fromIdx]!), 1)}
            height={H - TOP - BOTTOM}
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

        {points.map((p, i) => {
          if (p.action === "hold") return null;
          const spread = p.ema9 - p.ema21;
          return (
            <circle
              key={p.t}
              cx={x(xs[i]!)}
              cy={y(p.close)}
              r={7}
              className={`marker marker-${p.action}`}
            >
              <title>
                {`${p.action.toUpperCase()} · ${timeOf(p.t)}\nClose ${p.close.toFixed(2)}\nEMA 9 ${p.ema9.toFixed(2)}\nEMA 21 ${p.ema21.toFixed(2)}\nSpread ${signed(spread)}`}
              </title>
            </circle>
          );
        })}
      </svg>
      {gaps.length > 0 && (
        <p className="muted small">
          Shaded breaks: engine was not evaluating ({gaps.length} gap{gaps.length > 1 ? "s" : ""}).
        </p>
      )}
    </div>
  );
}
