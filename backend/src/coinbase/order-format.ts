// Pure order request/response helpers. No imports, so they can be unit tested without credentials.

/**
 * Market orders only (IOC). Buys are sized in EUR (quote), sells in BTC (base),
 * so a buy never spends more than the EUR it was given.
 */
export type MarketOrderInput =
  | { side: "buy"; clientOrderId: string; productId: string; quoteSize: string }
  | { side: "sell"; clientOrderId: string; productId: string; baseSize: string };

export function buildMarketOrderBody(input: MarketOrderInput) {
  const order_configuration =
    input.side === "buy"
      ? { market_market_ioc: { quote_size: input.quoteSize } }
      : { market_market_ioc: { base_size: input.baseSize } };

  return {
    client_order_id: input.clientOrderId,
    product_id: input.productId,
    side: input.side.toUpperCase(),
    order_configuration,
  };
}

/** Thrown when Coinbase refused the order. No money moved. */
export class OrderRejectedError extends Error {}

export type CreateOrderResponse = {
  success: boolean;
  success_response?: { order_id: string };
  error_response?: { error?: string; message?: string };
};

export function parseCreateResponse(res: CreateOrderResponse): string {
  if (!res.success || !res.success_response) {
    const e = res.error_response;
    throw new OrderRejectedError(
      `${e?.error ?? "UNKNOWN_ERROR"}${e?.message ? `: ${e.message}` : ""}`,
    );
  }
  return res.success_response.order_id;
}

export type OrderResponse = {
  order: {
    status: string;
    filled_size?: string;
    average_filled_price?: string;
    total_fees?: string;
    filled_value?: string;
  };
};

export type FilledOrder = {
  status: string;
  filledSize: string;
  averagePrice: string | null;
  totalFees: string | null;
  filledValue: string | null;
};

export function parseOrder(res: OrderResponse): FilledOrder {
  const o = res.order;
  return {
    status: o.status,
    filledSize: o.filled_size ?? "0",
    averagePrice: o.average_filled_price ?? null,
    totalFees: o.total_fees ?? null,
    filledValue: o.filled_value ?? null,
  };
}

/** Statuses that mean the order has not finished yet. */
export const PENDING_STATUSES = new Set(["OPEN", "PENDING", "QUEUED"]);
