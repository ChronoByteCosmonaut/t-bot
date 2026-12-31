import { coinbaseGet, coinbasePost } from "./rest";
import {
  buildMarketOrderBody,
  parseCreateResponse,
  parseOrder,
  PENDING_STATUSES,
  type CreateOrderResponse,
  type FilledOrder,
  type MarketOrderInput,
  type OrderResponse,
} from "./order-format";

export { OrderRejectedError } from "./order-format";
export type { FilledOrder, MarketOrderInput } from "./order-format";

export async function placeMarketOrder(input: MarketOrderInput): Promise<string> {
  const res = await coinbasePost<CreateOrderResponse>(
    "/api/v3/brokerage/orders",
    buildMarketOrderBody(input),
  );
  return parseCreateResponse(res);
}

export async function getOrder(orderId: string): Promise<FilledOrder> {
  const res = await coinbaseGet<OrderResponse>(
    `/api/v3/brokerage/orders/historical/${orderId}`,
  );
  return parseOrder(res);
}

/** Polls until the order leaves the pending states, or returns the last seen state. */
export async function waitForFill(
  orderId: string,
  attempts = 6,
  delayMs = 2500,
): Promise<FilledOrder> {
  let last = await getOrder(orderId);
  for (let i = 1; i < attempts && PENDING_STATUSES.has(last.status); i++) {
    await new Promise((r) => setTimeout(r, delayMs));
    last = await getOrder(orderId);
  }
  return last;
}
