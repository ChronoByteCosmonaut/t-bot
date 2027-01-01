"use client";

import { useState } from "react";
import { useDashboard } from "@/lib/useDashboard";
import { ago, btc, eur, signedEur, toneOf } from "@/lib/format";
import { EmaChart, toPoints } from "./EmaChart";
import { FeesCard } from "./FeesCard";
import { OrdersTable } from "./OrdersTable";
import { PositionCard } from "./PositionCard";
import { SignalLog } from "./SignalLog";
import { Stat } from "./Stat";
import { TopBar } from "./TopBar";

type View = "overview" | "signals" | "orders";

const VIEWS: { id: View; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "signals", label: "Signals" },
  { id: "orders", label: "Orders" },
];

type Props = {
  email: string;
  token: string;
  onTokenChangeAction: (token: string) => void;
  onSignOutAction: () => void;
};

function TokenPrompt({ onSubmit }: { onSubmit: (token: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <main className="auth-wrap">
      <form
        className="auth-card"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit(value.trim());
        }}
      >
        <h1 className="auth-title">No API token</h1>
        <p className="muted small">
          Signed in, but Neon did not issue a JWT for this session. Paste one to
          continue; it is kept for this browser tab only.
        </p>
        <label className="field">
          <span>Bearer JWT</span>
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            autoComplete="off"
          />
        </label>
        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={!value.trim()}
        >
          Connect
        </button>
      </form>
    </main>
  );
}

export function Dashboard({ email, token, onTokenChangeAction, onSignOutAction }: Props) {
  const d = useDashboard(token);
  const { status, positions, signals, fees, errors, now } = d;
  const [view, setView] = useState<View>("overview");
  const [menuOpen, setMenuOpen] = useState(false);

  if (!token) return <TokenPrompt onSubmit={onTokenChangeAction} />;

  const chartPoints = toPoints(signals ?? []);
  const totalPnl = positions?.total_pnl_eur ?? null;

  return (
    <div className="shell">
      <button
        type="button"
        className="menu-btn"
        aria-label="Open menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(true)}
      >
        <span aria-hidden />
        <span aria-hidden />
        <span aria-hidden />
      </button>
      {menuOpen && <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden />}

      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark" aria-hidden>
            t
          </div>
          <div>
            <div className="brand-name">t-bot</div>
            <div className="muted small">BTC-EUR · EMA 9/21</div>
          </div>
        </div>

        <nav className="side-nav" role="tablist" aria-label="Views">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              className={`nav-item ${view === v.id ? "nav-active" : ""}`}
              onClick={() => {
                setView(v.id);
                setMenuOpen(false);
              }}
            >
              {v.label}
            </button>
          ))}
        </nav>

        <div className="side-account">
          <span className="muted small account-email" title={email}>
            {email}
          </span>
          <button type="button" className="btn btn-ghost" onClick={onSignOutAction}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="app">
      <TopBar
        title={VIEWS.find((v) => v.id === view)!.label}
        status={status}
        now={now}
        acting={d.acting}
        onRefresh={() => void d.refresh()}
        onTogglePause={() => void d.togglePause()}
      />



      {d.actionError && <p className="banner banner-error">{d.actionError}</p>}
      {errors.status && (
        <p className="banner banner-error">
          Backend unreachable or rejected the token: {errors.status}
        </p>
      )}

      {view === "overview" && (
        <>
      <section className="kpis">
        <Stat
          label={`Total PnL (${d.status?.mode ?? "paper"})`}
          value={signedEur(totalPnl)}
          sub={
            positions
              ? `realized ${signedEur(positions.realized_pnl_eur)} · unrealized ${signedEur(positions.unrealized_pnl_eur)}`
              : (errors.positions ?? "loading…")
          }
          tone={toneOf(totalPnl)}
        />
        <Stat
          label="Open position"
          value={btc(positions?.holding_qty ?? positions?.open_qty)}
          sub={
            positions && Number(positions.pre_existing_qty) > 0
              ? `incl. ${btc(positions.pre_existing_qty)} pre-existing`
              : positions?.market_value_eur
                ? `≈ ${eur(positions.market_value_eur)}`
                : "flat"
          }
        />
        <Stat
          label="Avg entry"
          value={eur(positions?.avg_entry)}
          sub={
            positions?.market_price
              ? `market ${eur(positions.market_price)}`
              : undefined
          }
        />
        <Stat
          label="Fees paid"
          value={eur(positions?.fees_paid_eur)}
          sub={`${positions?.trade_count ?? 0} fills`}
        />
        <Stat
          label="Per-trade cap"
          value={eur(status?.max_trade_eur)}
          sub={`engine tick every ${status?.tick_interval_s ?? 60}s`}
        />
      </section>

      <div className="grid">
        <section className="card">
          <div className="card-head">
            <h2>EMA 9 / 21 · 15m</h2>
            <span className="muted small">
              last {chartPoints.length} candles
            </span>
          </div>
          <EmaChart points={chartPoints} />
        </section>

        <aside className="side">
          <PositionCard positions={positions} error={errors.positions} />
          <FeesCard fees={fees} error={errors.fees} />
        </aside>
      </div>
        </>
      )}

      {view === "signals" && (
        <section className="card">
          <div className="card-head">
            <h2>Signal log</h2>
            <span className="stream-status">
              <span
                className={`pill pill-${d.signalStream === "live" ? "pos" : "warn"}`}
              >
                <span className="dot" aria-hidden />{" "}
                {d.signalStream === "live"
                  ? "Live"
                  : d.signalStream === "connecting"
                    ? "Connecting"
                    : "Reconnecting"}
              </span>
            </span>
          </div>
          <SignalLog signals={signals} error={errors.signals} />
        </section>
      )}

      {view === "orders" && (
        <section className="card">
          <div className="card-head">
            <h2>Orders</h2>
            <span className="muted small">latest {d.orders?.length ?? 0}</span>
          </div>
          <OrdersTable orders={d.orders} error={errors.orders} />
        </section>
      )}

      <footer className="foot muted small">
        Signed in as {email} · data{" "}
        {ago(d.updatedAt ? new Date(d.updatedAt).toISOString() : null, now)} ·
        polls every 20s
        <button type="button" className="btn-link mobile-only" onClick={onSignOutAction}>
          Sign out
        </button>
      </footer>
      </div>
    </div>
  );
}
