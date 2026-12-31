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
};

// Average-cost accounting over paper fills in chronological order.
// Buy cost includes the buy fee; sell proceeds are net of the sell fee.
export function computePaperPnl(fills: PaperFill[]): PaperPnl {
  let qty = new Decimal(0);
  let cost = new Decimal(0);
  let realized = new Decimal(0);
  let fees = new Decimal(0);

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
    const sellQty = Decimal.min(q, qty);
    const costRemoved = avg.mul(sellQty);
    const proceeds = sellQty.mul(px).minus(fee);
    realized = realized.plus(proceeds).minus(costRemoved);
    qty = qty.minus(sellQty);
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
  };
}
