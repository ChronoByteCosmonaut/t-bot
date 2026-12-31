const BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";

export type BotStatus = {
  is_paused: boolean;
  mode: "paper" | "live";
  max_trade_eur: string;
};

export type SignalRow = {
  id: number;
  product_id: string;
  timeframe: string;
  action: "buy" | "sell" | "hold";
  reason: string | null;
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
  created_at: string;
};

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
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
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
};
