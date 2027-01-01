import type { PositionsResponse } from "@/lib/api";
import { btc, eur, signedEur, toneOf } from "@/lib/format";

function Row({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "pos" | "neg" | "default";
}) {
  return (
    <div className="kv">
      <span className="muted">{label}</span>
      <span className={`tone-${tone}`}>{value}</span>
    </div>
  );
}

export function PositionCard({
  positions,
  error,
}: {
  positions: PositionsResponse | null;
  error?: string;
}) {
  const preExisting = positions ? Number(positions.pre_existing_qty) > 0 : false;
  const noBasisSold = positions ? Number(positions.no_basis_sold_qty) > 0 : false;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Position &amp; PnL</h2>
        {positions && <span className="muted small">{positions.trade_count} fills</span>}
      </div>

      {!positions ? (
        <p className={error ? "banner banner-error" : "empty"}>
          {error ?? "Loading position…"}
        </p>
      ) : (
        <div className="kvs">
          <Row label="Wallet BTC" value={btc(positions.holding_qty ?? positions.open_qty)} />
          <Row label="Bot-owned" value={btc(positions.open_qty)} />
          {preExisting && (
            <Row label="Pre-existing" value={`${btc(positions.pre_existing_qty)} · no cost basis`} />
          )}
          <Row label="Market value" value={eur(positions.market_value_eur)} />
          <Row label="Avg entry (bot)" value={eur(positions.avg_entry)} />
          <Row label="Market price" value={eur(positions.market_price)} />
          <Row label="Cost basis (bot)" value={eur(positions.cost_basis_eur)} />
          <Row
            label="Unrealized (bot)"
            value={signedEur(positions.unrealized_pnl_eur)}
            tone={toneOf(positions.unrealized_pnl_eur)}
          />
          <Row
            label="Realized (bot)"
            value={signedEur(positions.realized_pnl_eur)}
            tone={toneOf(positions.realized_pnl_eur)}
          />
          {noBasisSold && (
            <Row
              label="Sold, no cost basis"
              value={`${eur(positions.no_basis_sales_eur)} · excluded`}
            />
          )}
          <Row label="Fees paid" value={eur(positions.fees_paid_eur)} />
          {positions.market_error && (
            <p className="banner banner-warn small">
              Live price unavailable: {positions.market_error}
            </p>
          )}
          {positions.holding_error && (
            <p className="banner banner-warn small">
              Wallet balance unavailable: {positions.holding_error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
