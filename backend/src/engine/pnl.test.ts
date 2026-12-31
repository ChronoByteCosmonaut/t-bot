import { expect, test } from "bun:test";
import { computePaperPnl } from "./pnl";

test("no fills means flat position", () => {
  const p = computePaperPnl([]);
  expect(p.open_qty).toBe("0.000000000000");
  expect(p.avg_entry).toBeNull();
  expect(p.realized_pnl_eur).toBe("0.00");
});

test("open position uses fee-inclusive cost basis", () => {
  const p = computePaperPnl([
    { side: "buy", base_qty: "0.1", fill_price: "100", fee_eur: "0.5" },
  ]);
  expect(p.cost_basis_eur).toBe("10.50");
  expect(p.avg_entry).toBe("105.00");
  expect(p.fees_paid_eur).toBe("0.50");
});

test("round trip realizes PnL net of both fees", () => {
  const p = computePaperPnl([
    { side: "buy", base_qty: "0.1", fill_price: "100", fee_eur: "0.5" },
    { side: "sell", base_qty: "0.1", fill_price: "120", fee_eur: "0.6" },
  ]);
  expect(p.open_qty).toBe("0.000000000000");
  expect(p.avg_entry).toBeNull();
  expect(p.realized_pnl_eur).toBe("0.90");
  expect(p.fees_paid_eur).toBe("1.10");
  expect(p.trade_count).toBe(2);
});
