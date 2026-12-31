import type { OrderRow } from "@/lib/api";
import { btc, eur, timeOf } from "@/lib/format";

export function OrdersTable({
  orders,
  error,
}: {
  orders: OrderRow[] | null;
  error?: string;
}) {
  if (error && !orders) return <p className="banner banner-error">{error}</p>;
  if (!orders) return <div className="empty">Loading orders…</div>;
  if (orders.length === 0) return <div className="empty">No orders yet.</div>;

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Time</th>
            <th>Side</th>
            <th>Status</th>
            <th>Mode</th>
            <th className="num">Quote</th>
            <th className="num">Qty</th>
            <th className="num">Fill price</th>
            <th className="num">Fee</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td className="muted">{timeOf(o.created_at)}</td>
              <td>
                <span className={`pill pill-${o.side}`}>{o.side}</span>
              </td>
              <td className="muted">{o.status}</td>
              <td>
                <span className={`pill pill-${o.is_paper ? "paper" : "live"}`}>
                  {o.is_paper ? "paper" : "live"}
                </span>
              </td>
              <td className="num">{eur(o.quote_eur)}</td>
              <td className="num">{btc(o.base_qty)}</td>
              <td className="num">{eur(o.fill_price)}</td>
              <td className="num muted">{eur(o.fee_eur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
