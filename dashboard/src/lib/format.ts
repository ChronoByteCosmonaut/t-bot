const isBlank = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" || Number.isNaN(Number(v));

export function eur(v: string | number | null | undefined, digits = 2): string {
  if (isBlank(v)) return "—";
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(v));
}

export function signedEur(v: string | null | undefined): string {
  if (isBlank(v)) return "—";
  const n = Number(v);
  return `${n > 0 ? "+" : ""}${eur(n)}`;
}

export function btc(v: string | null | undefined): string {
  if (isBlank(v)) return "—";
  return `${Number(v).toLocaleString("en-US", { maximumFractionDigits: 8 })} BTC`;
}

export function pct(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v.toFixed(digits)}%`;
}

/** Sign of a PnL-style string: used to colour gains and losses. */
export function toneOf(v: string | null | undefined): "pos" | "neg" | "default" {
  if (isBlank(v)) return "default";
  const n = Number(v);
  if (n > 0) return "pos";
  if (n < 0) return "neg";
  return "default";
}

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  return `${Math.round(s / 3600)}h ago`;
}

export function uptime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "—";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function timeOf(iso: string | number | null | undefined): string {
  if (iso === null || iso === undefined) return "—";
  const date = typeof iso === "number" ? new Date(iso * 1000) : new Date(iso);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
