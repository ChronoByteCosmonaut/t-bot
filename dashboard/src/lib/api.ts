const BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";

export type BotStatus = {
  is_paused: boolean;
  mode: "paper" | "live";
  max_trade_eur: string;
  started_at?: string;
  uptime_s?: number;
  last_tick_at?: string | null;
  tick_interval_s?: number;
};

export type CandlePayload = {
  candle_start?: string;
  close?: string;
  ema9?: string;
  ema21?: string;
};

export type SignalRow = {
  id: number;
  product_id: string;
  timeframe: string;
  action: "buy" | "sell" | "hold";
  reason: string | null;
  raw_payload: CandlePayload | null;
  created_at: string;
};

export type OrderRow = {
  id: number;
  client_order_id: string;
  product_id: string;
  side: "buy" | "sell";
  status: string;
  is_paper: boolean;
  quote_eur: string;
  base_qty: string;
  fill_price: string | null;
  fee_eur: string | null;
  created_at: string;
};

export type PositionsResponse = {
  product_id: string;
  open_qty: string;
  avg_entry: string | null;
  cost_basis_eur: string;
  realized_pnl_eur: string;
  fees_paid_eur: string;
  trade_count: number;
  market_price: string | null;
  market_value_eur: string | null;
  unrealized_pnl_eur: string | null;
  total_pnl_eur: string | null;
  market_error: string | null;
  holding_qty: string;
  pre_existing_qty: string;
  no_basis_sold_qty: string;
  no_basis_sales_eur: string;
  holding_error: string | null;
};

export type FeesResponse = {
  pricingTier: string | null;
  rates: {
    maker: number | null;
    taker: number | null;
    makerPct: number | null;
    takerPct: number | null;
  };
  estimateForSampleEur: {
    notionalEur: number;
    makerFeeEur: number | null;
    takerFeeEur: number | null;
    roundTripTakerEur: number | null;
  };
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function authedFetch<T>(
  path: string,
  token: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  if (!res.ok) {
    const label = res.status === 401 ? "unauthorized (token rejected)" : `failed (${res.status})`;
    throw new ApiError(res.status, `${path} ${label}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  status: (token: string) => authedFetch<BotStatus>("/status", token),
  setPaused: (token: string, is_paused: boolean) =>
    authedFetch<{ is_paused: boolean }>("/pause", token, {
      method: "POST",
      body: JSON.stringify({ is_paused }),
    }),
  signals: (token: string) => authedFetch<SignalRow[]>("/signals", token),
  orders: (token: string) => authedFetch<OrderRow[]>("/orders", token),
  positions: (token: string) => authedFetch<PositionsResponse>("/positions", token),
  // Writes a fee snapshot on every call, so the dashboard polls it slowly.
  fees: (token: string) =>
    authedFetch<FeesResponse>("/api/fees?includeFills=false", token),
};
