import { coinbaseGet } from "./rest";

export type Granularity =
  | "ONE_MINUTE"
  | "FIVE_MINUTE"
  | "FIFTEEN_MINUTE"
  | "THIRTY_MINUTE"
  | "ONE_HOUR"
  | "TWO_HOUR"
  | "SIX_HOUR"
  | "ONE_DAY";

export type ProductSpec = {
  product_id: string;
  price: string;
  base_min_size: string;
  base_increment: string;
  quote_increment: string;
  quote_min_size: string;
  status: string;
};

export type Candle = {
  start: string; // Unix seconds
  low: string;
  high: string;
  open: string;
  close: string;
  volume: string;
};

export async function getProductSpec(productId: string): Promise<ProductSpec> {
  return coinbaseGet<ProductSpec>(`/api/v3/brokerage/products/${productId}`);
}

export async function getCandles(
  productId: string,
  granularity: Granularity,
  lookbackSeconds: number,
): Promise<Candle[]> {
  const end = Math.floor(Date.now() / 1000);
  const start = end - lookbackSeconds;
  const path = `/api/v3/brokerage/products/${productId}/candles?start=${start}&end=${end}&granularity=${granularity}`;

  const res = await coinbaseGet<{ candles: Candle[] }>(path);
  return [...res.candles].sort((a, b) => Number(a.start) - Number(b.start));
}

export async function getAvailableBalance(currency: string): Promise<string> {
  const res = await coinbaseGet<{
    accounts: Array<{ currency: string; available_balance: { value: string } }>;
  }>("/api/v3/brokerage/accounts");

  const account = res.accounts.find((a) => a.currency === currency);
  return account?.available_balance.value ?? "0";
}
