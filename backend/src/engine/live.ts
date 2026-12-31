import { sql } from "../db";
import { placeMarketOrder, OrderRejectedError, waitForFill } from "../coinbase/orders";

type LiveOrder = {
  id: number;
  clientOrderId: string;
  productId: string;
  side: "buy" | "sell";
  quoteSize?: string; // buys, in EUR
  baseSize?: string; // sells, in BTC
};

/**
 * Sends a market order for a row already recorded as pending_live.
 * Rejected orders are marked rejected (no money moved). If the order was accepted
 * but its fill could not be read back, the row is marked unknown and needs a manual check.
 */
export async function executeLiveOrder(order: LiveOrder): Promise<void> {
  let orderId: string;
  try {
    orderId =
      order.side === "buy"
        ? await placeMarketOrder({
            side: "buy",
            clientOrderId: order.clientOrderId,
            productId: order.productId,
            quoteSize: order.quoteSize!,
          })
        : await placeMarketOrder({
            side: "sell",
            clientOrderId: order.clientOrderId,
            productId: order.productId,
            baseSize: order.baseSize!,
          });
  } catch (err) {
    const status = err instanceof OrderRejectedError ? "rejected" : "unknown";
    const message = err instanceof Error ? err.message : String(err);
    await sql`UPDATE orders SET status = ${status} WHERE id = ${order.id}`;
    console.error(`[live] order ${order.id} ${status}: ${message}`);
    return;
  }

  try {
    const fill = await waitForFill(orderId);
    if (fill.status !== "FILLED") {
      await sql`UPDATE orders SET status = ${"unfilled"} WHERE id = ${order.id}`;
      console.warn(`[live] order ${order.id} (${orderId}) ended ${fill.status}`);
      return;
    }
    await sql`
      UPDATE orders
      SET status = 'filled',
          base_qty = ${fill.filledSize},
          fill_price = ${fill.averagePrice},
          fee_eur = ${fill.totalFees ?? "0"},
          quote_eur = ${fill.filledValue ?? "0"}
      WHERE id = ${order.id}
    `;
    console.log(`[live] order ${order.id} filled ${fill.filledSize} BTC @ ${fill.averagePrice}`);
  } catch (err) {
    await sql`UPDATE orders SET status = 'unknown' WHERE id = ${order.id}`;
    console.error(`[live] order ${order.id} (${orderId}) placed but fill unknown:`, err);
  }
}
