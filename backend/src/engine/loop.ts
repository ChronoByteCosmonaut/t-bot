import Decimal from "decimal.js";
import { sql, getBotState } from "../db";
import {
  getAvailableBalance,
  getCandles,
  getProductSpec,
} from "../coinbase/market";
import { getTransactionSummary } from "../coinbase/fees";
import { engineStatus } from "./status";
import {
  estimatePaperFeeEur,
  getActiveFeeRates,
  getOpenBaseQty,
} from "./fees";
import { executeLiveOrder } from "./live";
import { broadcastSignal } from "../realtime";

const PRODUCT_ID = "BTC-EUR";
const BASE_CURRENCY = "BTC";
const GRANULARITY = "FIFTEEN_MINUTE" as const;
const LOOKBACK_SECONDS = 15 * 60 * 60; // 60 candles
const FEE_REFRESH_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let inFlight = false;

function computeEma(values: Decimal[], period: number): Decimal[] {
  const k = new Decimal(2).div(period + 1);
  const ema: Decimal[] = [values[0]!];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i]!.mul(k).plus(ema[i - 1]!.mul(new Decimal(1).minus(k))));
  }
  return ema;
}

function parseRate(rate?: string): number | null {
  if (!rate) return null;
  const n = Number(rate);
  return Number.isFinite(n) ? n : null;
}

async function maybeRefreshFeeSnapshot(productType = "SPOT"): Promise<void> {
  const active = await getActiveFeeRates(productType);
  const isStale =
    active.fetchedAt === null ||
    Date.now() - Date.parse(active.fetchedAt) > FEE_REFRESH_MAX_AGE_MS;

  if (!isStale) return;

  try {
    const summary = await getTransactionSummary(productType);
    const makerRate = parseRate(summary.fee_tier?.maker_fee_rate);
    const takerRate = parseRate(summary.fee_tier?.taker_fee_rate);

    await sql`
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
        ${JSON.stringify(summary)}::jsonb
      )
    `;
  } catch (err) {
    console.warn("[engine] fee snapshot refresh skipped:", err);
  }
}

/** Records why a signal produced no order, so the dashboard can show it. Never throws. */
async function markSkipped(signalId: string | number, why: string): Promise<void> {
  console.warn(`[engine] skipped: ${why}`);
  try {
    await sql`UPDATE signals SET reason = reason || ${` · skipped: ${why}`} WHERE id = ${signalId}`;
  } catch (err) {
    console.error("[engine] could not record skip:", err);
  }
}

export function startEngineLoop(intervalMs = 60_000) {
  const tick = async () => {
    if (inFlight) return;
    inFlight = true;
    engineStatus.lastTickAt = new Date().toISOString();

    try {
      const state = await getBotState();
      if (state.is_paused) return;

      await maybeRefreshFeeSnapshot("SPOT");

      const isPaper = state.mode !== "live";

      const [spec, candles, eurAvail, btcAvail] = await Promise.all([
        getProductSpec(PRODUCT_ID),
        getCandles(PRODUCT_ID, GRANULARITY, LOOKBACK_SECONDS),
        // Paper buys use the per-trade cap, not the real Coinbase EUR balance,
        // so a live purchase or withdrawal never silently disables paper trading.
        isPaper
          ? Promise.resolve(state.max_trade_eur)
          : getAvailableBalance("EUR"),
        isPaper ? Promise.resolve("0") : getAvailableBalance(BASE_CURRENCY),
      ]);

      const orderedCandles = [...candles].sort(
        (a, b) => Number(a.start) - Number(b.start),
      );

      if (orderedCandles.length < 26) return;

      const closes = orderedCandles.map((c) => new Decimal(c.close));
      const fast = computeEma(closes, 9);
      const slow = computeEma(closes, 21);

      // Evaluate on the most recently closed candle instead of the forming bar.
      const last = closes.length - 2;
      const prevDiff = fast[last - 1]!.minus(slow[last - 1]!);
      const currDiff = fast[last]!.minus(slow[last]!);

      let action: "buy" | "sell" | "hold" = "hold";
      let reason = "no crossover";

      if (prevDiff.lte(0) && currDiff.gt(0)) {
        action = "buy";
        reason = "EMA9 crossed above EMA21";
      } else if (prevDiff.gte(0) && currDiff.lt(0)) {
        action = "sell";
        reason = "EMA9 crossed below EMA21";
      }

      const evaluatedCandle = orderedCandles[last]!;
      const latestCandle = orderedCandles.at(-1)!;

      const [signalRow] = await sql`
        INSERT INTO signals (product_id, timeframe, action, reason, raw_payload)
        VALUES (
          ${PRODUCT_ID},
          ${GRANULARITY},
          ${action},
          ${reason},
          ${JSON.stringify({
            candle_start: evaluatedCandle.start,
            latest_candle_start: latestCandle.start,
            close: evaluatedCandle.close,
            ema9: fast[last]!.toFixed(2),
            ema21: slow[last]!.toFixed(2),
          })}::jsonb
        )
        RETURNING id, product_id, timeframe, action, reason, raw_payload, created_at
      `;

      // Push to live dashboards. Never throws, so the trade logic below is unaffected.
      broadcastSignal(signalRow);

      if (action === "hold") return;

      const price = new Decimal(spec.price);
      const baseInc = new Decimal(spec.base_increment);
      const maxTrade = new Decimal(state.max_trade_eur);

      let roundedQty: Decimal;
      let quoteEur: Decimal;
      let feeEur: Decimal;

      if (action === "sell") {
        const maxSellQty = maxTrade.div(price);
        // Paper sells the paper ledger. Live sells whatever BTC Coinbase reports as available.
        const availableBaseQty = isPaper
          ? new Decimal(await getOpenBaseQty(PRODUCT_ID, true))
          : new Decimal(btcAvail);

        roundedQty = Decimal.min(availableBaseQty, maxSellQty)
          .div(baseInc)
          .floor()
          .mul(baseInc);

        if (roundedQty.lt(spec.base_min_size)) {
          console.warn(
            `[engine] skip sell: available ${isPaper ? "paper" : "live"} qty ${availableBaseQty.toString()} < min ${spec.base_min_size}`,
          );
          await markSkipped(signalRow.id, "no BTC to sell");
          return;
        }

        const grossEur = roundedQty.mul(price);
        const feeEstimate = await estimatePaperFeeEur({
          quoteEur: grossEur.toNumber(),
          role: "taker",
          productType: "SPOT",
        });
        feeEur = new Decimal(feeEstimate.feeEur);
        quoteEur = Decimal.max(new Decimal(0), grossEur.minus(feeEur));
      } else {
        let budgetEur = Decimal.min(maxTrade, new Decimal(eurAvail));
        if (budgetEur.lte(0)) {
          await markSkipped(signalRow.id, "no EUR available");
          return;
        }

        if (!isPaper) {
          // Coinbase rejects quote sizes that aren't on the cent or under the minimum.
          const quoteInc = new Decimal(spec.quote_increment);
          const liveQuote = budgetEur.div(quoteInc).floor().mul(quoteInc);
          if (liveQuote.lt(spec.quote_min_size)) {
            console.warn(
              `[engine] skip buy: EUR available ${eurAvail} below quote minimum ${spec.quote_min_size}`,
            );
            await markSkipped(signalRow.id, `EUR below ${spec.quote_min_size} minimum`);
            return;
          }
          budgetEur = liveQuote;
        }

        const feeEstimate = await estimatePaperFeeEur({
          quoteEur: budgetEur.toNumber(),
          role: "taker",
          productType: "SPOT",
        });
        feeEur = new Decimal(feeEstimate.feeEur);

        const effectiveQuoteEur = Decimal.max(
          new Decimal(0),
          budgetEur.minus(feeEur),
        );
        roundedQty = effectiveQuoteEur
          .div(price)
          .div(baseInc)
          .floor()
          .mul(baseInc);

        if (roundedQty.lt(spec.base_min_size)) {
          console.warn(
            `[engine] qty ${roundedQty} below base_min_size ${spec.base_min_size}`,
          );
          await markSkipped(signalRow.id, "amount below minimum size");
          return;
        }

        quoteEur = budgetEur;
      }

      const status = isPaper ? "paper_filled" : "pending_live";
      const clientOrderId = `${PRODUCT_ID}-${GRANULARITY}-${evaluatedCandle.start}-${action}`;

      const inserted = await sql<{ id: number }[]>`
        INSERT INTO orders (
          client_order_id,
          product_id,
          side,
          status,
          is_paper,
          quote_eur,
          base_qty,
          fill_price,
          fee_eur
        )
        VALUES (
          ${clientOrderId},
          ${PRODUCT_ID},
          ${action},
          ${status},
          ${isPaper},
          ${quoteEur.toFixed(8)},
          ${roundedQty.toFixed(12)},
          ${price.toFixed(12)},
          ${feeEur.toFixed(8)}
        )
        ON CONFLICT (client_order_id) DO NOTHING
        RETURNING id
      `;

      if (inserted.length > 0 && state.mode === "live") {
        // The row is already recorded as pending_live, so a repeat tick cannot send it twice.
        await executeLiveOrder({
          id: inserted[0]!.id,
          clientOrderId,
          productId: PRODUCT_ID,
          side: action as "buy" | "sell",
          quoteSize: action === "buy" ? quoteEur.toFixed(2) : undefined,
          baseSize: action === "sell" ? roundedQty.toFixed(8) : undefined,
        });
      }
    } catch (err) {
      console.error("[engine] tick failed:", err);
    } finally {
      inFlight = false;
    }
  };

  void tick();
  return setInterval(() => void tick(), intervalMs);
}
