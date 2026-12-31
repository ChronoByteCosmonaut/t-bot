import { coinbaseGet } from "./rest";

export interface FeeTierRate {
  value?: string;
}

export interface TransactionSummaryResponse {
  total_fees?: number;
  advanced_trade_only_volume?: number;
  advanced_trade_only_fees?: number;
  fee_tier?: {
    pricing_tier?: string;
    taker_fee_rate?: string;
    maker_fee_rate?: string;
  };
  goods_and_services_tax?: {
    rate?: string;
    type?: string;
  };
}

export interface HistoricalFill {
  entry_id: string;
  order_id: string;
  product_id: string;
  price: string;
  size: string;
  commission: string;
  trade_time: string;
  side?: string;
  liquidity_indicator?: "MAKER" | "TAKER" | string;
}

export interface HistoricalFillsResponse {
  fills?: HistoricalFill[];
  cursor?: string;
}

export async function getTransactionSummary(productType = "SPOT") {
  const qs = new URLSearchParams({ product_type: productType });
  return coinbaseGet<TransactionSummaryResponse>(
    `/api/v3/brokerage/transaction_summary?${qs.toString()}`,
  );
}

export async function getHistoricalFills(
  productId = "BTC-EUR",
  limit = 25,
  cursor?: string,
) {
  const qs = new URLSearchParams({
    product_id: productId,
    limit: String(limit),
  });
  if (cursor) qs.set("cursor", cursor);

  return coinbaseGet<HistoricalFillsResponse>(
    `/api/v3/brokerage/orders/historical/fills?${qs.toString()}`,
  );
}
