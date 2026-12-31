import { sql } from "../db";
import { getProductSpec } from "../coinbase/market";
import { computePaperPnl, type PaperFill } from "../engine/pnl";

const PRODUCT_ID = "BTC-EUR";

export async function handleGetPositions(): Promise<Response> {
  const fills = await sql<PaperFill[]>`
    SELECT side, base_qty::text AS base_qty, fill_price::text AS fill_price,
           fee_eur::text AS fee_eur
    FROM orders
    WHERE product_id = ${PRODUCT_ID}
      AND is_paper = true
      AND status = 'paper_filled'
    ORDER BY created_at ASC, id ASC
  `;

  const pnl = computePaperPnl(fills);

  let marketPrice: string | null = null;
  let marketError: string | null = null;
  try {
    marketPrice = (await getProductSpec(PRODUCT_ID)).price;
  } catch (err) {
    marketError = err instanceof Error ? err.message : String(err);
  }

  const qty = Number(pnl.open_qty);
  const costBasis = Number(pnl.cost_basis_eur);
  const marketValue =
    marketPrice !== null && qty > 0 ? qty * Number(marketPrice) : null;
  const unrealized =
    marketValue !== null ? (marketValue - costBasis).toFixed(2) : null;

  return Response.json({
    product_id: PRODUCT_ID,
    ...pnl,
    market_price: marketPrice,
    market_value_eur: marketValue !== null ? marketValue.toFixed(2) : null,
    unrealized_pnl_eur: unrealized,
    total_pnl_eur:
      unrealized !== null
        ? (Number(pnl.realized_pnl_eur) + Number(unrealized)).toFixed(2)
        : null,
    market_error: marketError,
  });
}
