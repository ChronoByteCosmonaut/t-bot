import * as v from "valibot";
import { sql } from "../db";
import {
  getHistoricalFills,
  getTransactionSummary,
  type HistoricalFill,
  type TransactionSummaryResponse,
} from "../coinbase/fees";

const FeeQuerySchema = v.object({
  productType: v.optional(
    v.picklist(["SPOT", "FUTURE", "UNKNOWN_PRODUCT_TYPE"]),
    "SPOT",
  ),
  productId: v.optional(v.string(), "BTC-EUR"),
  includeFills: v.optional(v.picklist(["true", "false"]), "true"),
  sampleEur: v.optional(v.pipe(v.string(), v.transform(Number)), "50"),
});

interface FeeSnapshotRow {
  id: string;
  fetched_at: string;
  product_type: string;
  maker_fee_rate: string | null;
  taker_fee_rate: string | null;
  total_fees_usd: string | null;
}

function parseRate(rate?: string): number | null {
  if (!rate) return null;
  const n = Number(rate);
  return Number.isFinite(n) ? n : null;
}

export async function handleGetFees(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const parsed = v.safeParse(FeeQuerySchema, {
    productType: url.searchParams.get("productType") ?? undefined,
    productId: url.searchParams.get("productId") ?? undefined,
    includeFills: url.searchParams.get("includeFills") ?? undefined,
    sampleEur: url.searchParams.get("sampleEur") ?? undefined,
  });

  if (!parsed.success) {
    return Response.json(
      { error: "Invalid query parameters", issues: parsed.issues },
      { status: 400 },
    );
  }

  const { productType, productId, includeFills, sampleEur } = parsed.output;
  const notionalEur =
    Number.isFinite(sampleEur) && sampleEur > 0 ? sampleEur : 50;

  let summary: TransactionSummaryResponse | null = null;
  let summaryError: string | null = null;
  let snapshot: FeeSnapshotRow | null = null;
  let makerRate: number | null = null;
  let takerRate: number | null = null;

  try {
    summary = await getTransactionSummary(productType);
    makerRate = parseRate(summary.fee_tier?.maker_fee_rate);
    takerRate = parseRate(summary.fee_tier?.taker_fee_rate);

    const payloadJson = JSON.stringify(summary);
    const [inserted] = await sql<FeeSnapshotRow[]>`
      INSERT INTO fee_snapshots (
        product_type,
        maker_fee_rate,
        taker_fee_rate,
        total_fees_usd,
        advanced_trade_only_fees_usd,
        advanced_trade_only_volume_usd,
        raw_payload
      )
      VALUES (
        ${productType},
        ${makerRate},
        ${takerRate},
        ${summary.total_fees ?? null},
        ${summary.advanced_trade_only_fees ?? null},
        ${summary.advanced_trade_only_volume ?? null},
        ${payloadJson}::jsonb
      )
      RETURNING id, fetched_at, product_type, maker_fee_rate, taker_fee_rate, total_fees_usd
    `;

    snapshot = inserted ?? null;
  } catch (err) {
    summaryError = err instanceof Error ? err.message : String(err);
    console.error("[fees] transaction_summary failed:", err);
  }

  let fills: HistoricalFill[] = [];
  let fillsError: string | null = null;

  if (includeFills === "true") {
    try {
      const response = await getHistoricalFills(productId, 20);
      fills = response.fills ?? [];
    } catch (err) {
      fillsError = err instanceof Error ? err.message : String(err);
      console.error("[fees] historical/fills failed:", err);
    }
  }

  if (!snapshot && summaryError && fillsError) {
    return Response.json(
      {
        error: "Failed to fetch Coinbase fee data",
        summaryError,
        fillsError,
      },
      { status: 502 },
    );
  }

  const recentSnapshots = await sql<FeeSnapshotRow[]>`
    SELECT id, fetched_at, product_type, maker_fee_rate, taker_fee_rate, total_fees_usd
    FROM fee_snapshots
    ORDER BY fetched_at DESC
    LIMIT 10
  `;

  return Response.json({
    snapshot,
    pricingTier: summary?.fee_tier?.pricing_tier ?? null,
    rates: {
      maker: makerRate,
      taker: takerRate,
      makerPct: makerRate !== null ? makerRate * 100 : null,
      takerPct: takerRate !== null ? takerRate * 100 : null,
    },
    estimateForSampleEur: {
      notionalEur,
      makerFeeEur:
        makerRate !== null
          ? Number((notionalEur * makerRate).toFixed(4))
          : null,
      takerFeeEur:
        takerRate !== null
          ? Number((notionalEur * takerRate).toFixed(4))
          : null,
      roundTripTakerEur:
        takerRate !== null
          ? Number((notionalEur * takerRate * 2).toFixed(4))
          : null,
    },
    fills: fills.map((f) => ({
      entryId: f.entry_id,
      orderId: f.order_id,
      productId: f.product_id,
      side: f.side ?? null,
      liquidity: f.liquidity_indicator ?? null,
      tradeTime: f.trade_time,
      price: f.price,
      size: f.size,
      commission: f.commission,
    })),
    errors: {
      summary: summaryError,
      fills: fillsError,
    },
    history: recentSnapshots,
  });
}
