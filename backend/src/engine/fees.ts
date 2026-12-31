import { sql } from "../db";
import { getHistoricalFills } from "../coinbase/fees";

export type LiquidityRole = "maker" | "taker";

export interface FeeRates {
  maker: number;
  taker: number;
  source: "snapshot" | "default_intro";
  fetchedAt: string | null;
}

const DEFAULT_MAKER_RATE = 0.0025; // 0.25%
const DEFAULT_TAKER_RATE = 0.005; // 0.50%

export async function getActiveFeeRates(
  productType = "SPOT",
): Promise<FeeRates> {
  const [row] = await sql<
    {
      maker_fee_rate: string | null;
      taker_fee_rate: string | null;
      fetched_at: string | Date;
    }[]
  >`
    SELECT maker_fee_rate, taker_fee_rate, fetched_at
    FROM fee_snapshots
    WHERE product_type = ${productType}
    ORDER BY fetched_at DESC
    LIMIT 1
  `;

  const maker = row?.maker_fee_rate != null ? Number(row.maker_fee_rate) : NaN;
  const taker = row?.taker_fee_rate != null ? Number(row.taker_fee_rate) : NaN;

  if (row && Number.isFinite(maker) && Number.isFinite(taker)) {
    return {
      maker,
      taker,
      source: "snapshot",
      fetchedAt:
        row.fetched_at instanceof Date
          ? row.fetched_at.toISOString()
          : String(row.fetched_at),
    };
  }

  return {
    maker: DEFAULT_MAKER_RATE,
    taker: DEFAULT_TAKER_RATE,
    source: "default_intro",
    fetchedAt: null,
  };
}

export async function estimatePaperFeeEur(params: {
  quoteEur: number;
  role?: LiquidityRole;
  productType?: string;
}): Promise<{
  feeEur: number;
  rate: number;
  role: LiquidityRole;
  source: FeeRates["source"];
  fetchedAt: string | null;
}> {
  const role = params.role ?? "taker";
  const rates = await getActiveFeeRates(params.productType ?? "SPOT");
  const rate = role === "maker" ? rates.maker : rates.taker;
  const feeEur = Number((params.quoteEur * rate).toFixed(6));

  return {
    feeEur,
    rate,
    role,
    source: rates.source,
    fetchedAt: rates.fetchedAt,
  };
}

/** Net base quantity the bot holds, from its own filled orders in the given mode. */
export async function getOpenBaseQty(
  productId = "BTC-EUR",
  isPaper = true,
): Promise<number> {
  const [row] = await sql<{ net_qty: string | null }[]>`
    SELECT COALESCE(
      SUM(
        CASE
          WHEN side = 'buy' THEN base_qty::numeric
          WHEN side = 'sell' THEN -base_qty::numeric
          ELSE 0
        END
      ),
      0
    )::text AS net_qty
    FROM orders
    WHERE product_id = ${productId}
      AND is_paper = ${isPaper}
      AND status = ${isPaper ? "paper_filled" : "filled"}
  `;

  const n = Number(row?.net_qty ?? "0");
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function getOpenPaperBaseQty(productId = "BTC-EUR"): Promise<number> {
  return getOpenBaseQty(productId, true);
}

export async function reconcileOrderCommissionEur(params: {
  orderId: string;
  productId?: string;
  fallbackQuoteEur: number;
  role?: LiquidityRole;
}): Promise<{
  feeEur: number;
  source: "fill_commission" | "snapshot" | "default_intro";
}> {
  try {
    const { fills = [] } = await getHistoricalFills(
      params.productId ?? "BTC-EUR",
      50,
    );
    const matching = fills.filter((f) => f.order_id === params.orderId);

    if (matching.length > 0) {
      const totalCommission = matching.reduce((sum, f) => {
        const c = Number(f.commission);
        return sum + (Number.isFinite(c) ? c : 0);
      }, 0);

      return {
        feeEur: Number(totalCommission.toFixed(6)),
        source: "fill_commission",
      };
    }
  } catch (err) {
    console.warn("[fees] fill reconciliation fallback to snapshot:", err);
  }

  const estimated = await estimatePaperFeeEur({
    quoteEur: params.fallbackQuoteEur,
    role: params.role,
  });

  return { feeEur: estimated.feeEur, source: estimated.source };
}
