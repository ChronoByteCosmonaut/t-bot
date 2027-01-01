import Decimal from "decimal.js";

export type PaperFill = {
  side: "buy" | "sell";
  base_qty: string;
  fill_price: string | null;
  fee_eur: string | null;
};

export type PaperPnl = {
  open_qty: string;
  avg_entry: string | null;
  cost_basis_eur: string;
  realized_pnl_eur: string;
  fees_paid_eur: string;
  trade_count: number;
  /** BTC sold that the bot never bought (e.g. pre-existing holdings). No cost basis. */
  no_basis_sold_qty: string;
  /** Net proceeds from those sales, excluded from realized PnL. */
  no_basis_sales_eur: string;
};

// Average-cost accounting over fills in chronological order.
// Buy cost includes the buy fee; sell proceeds are net of the sell fee.
// A sell larger than the bot's own position is split: the bot-owned part
// feeds realized PnL, the rest has no cost basis and is reported separately.
export function computePaperPnl(fills: PaperFill[]): PaperPnl {
  let qty = new Decimal(0);
  let cost = new Decimal(0);
  let realized = new Decimal(0);
  let fees = new Decimal(0);
  let noBasisQty = new Decimal(0);
  let noBasisEur = new Decimal(0);

  for (const f of fills) {
    const q = new Decimal(f.base_qty);
    const px = new Decimal(f.fill_price ?? 0);
    const fee = new Decimal(f.fee_eur ?? 0);
    fees = fees.plus(fee);

    if (f.side === "buy") {
      qty = qty.plus(q);
      cost = cost.plus(q.mul(px)).plus(fee);
      continue;
    }

    const avg = qty.gt(0) ? cost.div(qty) : new Decimal(0);
    const knownQty = Decimal.min(q, qty);
    const unknownQty = q.minus(knownQty);

    // Share the sell fee between the two parts in proportion to quantity.
    const knownFee = q.gt(0) ? fee.mul(knownQty).div(q) : new Decimal(0);
    const unknownFee = fee.minus(knownFee);

    const costRemoved = avg.mul(knownQty);
    realized = realized.plus(knownQty.mul(px).minus(knownFee)).minus(costRemoved);
    noBasisQty = noBasisQty.plus(unknownQty);
    noBasisEur = noBasisEur.plus(unknownQty.mul(px).minus(unknownFee));

    qty = qty.minus(knownQty);
    cost = cost.minus(costRemoved);
  }

  if (qty.lte(0)) {
    qty = new Decimal(0);
    cost = new Decimal(0);
  }

  return {
    open_qty: qty.toFixed(12),
    avg_entry: qty.gt(0) ? cost.div(qty).toFixed(2) : null,
    cost_basis_eur: cost.toFixed(2),
    realized_pnl_eur: realized.toFixed(2),
    fees_paid_eur: fees.toFixed(2),
    trade_count: fills.length,
    no_basis_sold_qty: noBasisQty.toFixed(12),
    no_basis_sales_eur: noBasisEur.toFixed(2),
  };
}
