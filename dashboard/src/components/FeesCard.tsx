import type { FeesResponse } from "@/lib/api";
import { eur, pct } from "@/lib/format";

export function FeesCard({ fees, error }: { fees: FeesResponse | null; error?: string }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>Fee config</h2>
        {fees?.pricingTier && <span className="muted small">{fees.pricingTier}</span>}
      </div>

      {!fees ? (
        <p className={error ? "banner banner-error" : "empty"}>{error ?? "Loading fees…"}</p>
      ) : (
        <div className="kvs">
          <div className="kv">
            <span className="muted">Maker / Taker</span>
            <span>
              {pct(fees.rates.makerPct)} / {pct(fees.rates.takerPct)}
            </span>
          </div>
          <div className="kv">
            <span className="muted">Round trip on €{fees.estimateForSampleEur.notionalEur}</span>
            <span>{eur(fees.estimateForSampleEur.roundTripTakerEur)}</span>
          </div>
          <p className="muted small">
            Paper engine charges taker fees on every simulated fill.
          </p>
        </div>
      )}
    </section>
  );
}
