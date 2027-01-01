import { getBotState, sql } from "../db";
import { getAvailableBalance, getProductSpec } from "../coinbase/market";
import { computePaperPnl, type PaperFill } from "../engine/pnl";

const PRODUCT_ID = "BTC-EUR";

export async function handleGetPositions(): Promise<Response> {
  // Show the ledger for the mode the engine is in: paper fills or live fills.
  const { mode } = await getBotState();
  const isPaper = mode !== "live";

  const fills = await sql<PaperFill[]>`
    SELECT side, base_qty::text AS base_qty, fill_price::text AS fill_price,
           fee_eur::text AS fee_eur
    FROM orders
    WHERE product_id = ${PRODUCT_ID}
      AND is_paper = ${isPaper}
      AND status = ${isPaper ? "paper_filled" : "filled"}
    ORDER BY created_at ASC, id ASC
  `;

  const pnl = computePaperPnl(fills);
  const botQty = Number(pnl.open_qty);

  let marketPrice: string | null = null;
  let marketError: string | null = null;
  try {
    marketPrice = (await getProductSpec(PRODUCT_ID)).price;
  } catch (err) {
    marketError = err instanceof Error ? err.message : String(err);
  }

  // Live: the real wallet BTC, which can include holdings the bot never bought.
  // Paper: the ledger is the whole holding.
  let holdingQty = botQty;
  let holdingError: string | null = null;
  if (!isPaper) {
    try {
      holdingQty = Number(await getAvailableBalance("BTC"));
    } catch (err) {
      holdingError = err instanceof Error ? err.message : String(err);
    }
  }

  const preExistingQty = Math.max(0, holdingQty - botQty);
  const price = marketPrice !== null ? Number(marketPrice) : null;
  const marketValue = price !== null && holdingQty > 0 ? holdingQty * price : null;
  // Unrealized covers only the bot's own position, which has a known cost basis.
  const unrealized =
    price !== null && botQty > 0 ? botQty * price - Number(pnl.cost_basis_eur) : null;

  return Response.json({
    product_id: PRODUCT_ID,
    ...pnl,
    holding_qty: holdingQty.toFixed(8),
    pre_existing_qty: preExistingQty.toFixed(8),
    market_price: marketPrice,
    market_value_eur: marketValue !== null ? marketValue.toFixed(2) : null,
    unrealized_pnl_eur: unrealized !== null ? unrealized.toFixed(2) : null,
    total_pnl_eur:
      unrealized !== null
        ? (Number(pnl.realized_pnl_eur) + unrealized).toFixed(2)
        : null,
    market_error: marketError,
    holding_error: holdingError,
  });
}
