import * as v from "valibot";
import { env } from "./config";
import { getBotState, setBotPaused, sql } from "./db";
import { verifyBearerToken, verifyJwt } from "./auth";
import {
  attachRealtime,
  AUTH_TIMEOUT_MS,
  parseAuthMessage,
  SIGNAL_TOPIC,
  type WsData,
} from "./realtime";
import { startEngineLoop } from "./engine/loop";
import { engineStatus } from "./engine/status";
import { handleGetFees } from "./routes/fees";
import { handleGetPositions } from "./routes/positions";

const PauseSchema = v.object({ is_paused: v.boolean() });

startEngineLoop(60_000);

const cors = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Credentials": "true",
});

function withCors(res: Response, origin: string): Response {
  const headers = new Headers(res.headers);
  for (const [k, vHeader] of Object.entries(cors(origin))) {
    headers.set(k, vHeader);
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

const server = Bun.serve<WsData>({
  port: env.PORT,
  hostname: "0.0.0.0",
  async fetch(req, srv) {
    const url = new URL(req.url);

    // Live signal stream. Browsers can't set headers on a WebSocket, so the
    // token is sent as the first message (see websocket.message below).
    if (url.pathname === "/ws") {
      if (req.headers.get("origin") !== env.DASHBOARD_ORIGIN) {
        return new Response("Forbidden", { status: 403 });
      }
      if (srv.upgrade(req, { data: { authed: false } })) return undefined;
      return new Response("Upgrade required", { status: 426 });
    }

    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors(env.DASHBOARD_ORIGIN),
      });
    }

    if (url.pathname === "/health") {
      return Response.json(
        { ok: true },
        { headers: cors(env.DASHBOARD_ORIGIN) },
      );
    }

    const claims = await verifyBearerToken(req).catch(() => null);
    if (!claims) {
      return new Response("Unauthorized", {
        status: 401,
        headers: cors(env.DASHBOARD_ORIGIN),
      });
    }

    if (url.pathname === "/status" && req.method === "GET") {
      const state = await getBotState();
      const startedMs = Date.parse(engineStatus.startedAt);
      return Response.json(
        {
          ...state,
          started_at: engineStatus.startedAt,
          uptime_s: Math.floor((Date.now() - startedMs) / 1000),
          last_tick_at: engineStatus.lastTickAt,
          tick_interval_s: 60,
        },
        { headers: cors(env.DASHBOARD_ORIGIN) },
      );
    }

    if (url.pathname === "/positions" && req.method === "GET") {
      return withCors(await handleGetPositions(), env.DASHBOARD_ORIGIN);
    }

    if (url.pathname === "/signals" && req.method === "GET") {
      // The engine writes a row every tick (60s) but a candle only changes every 15m,
      // so return one row per evaluated candle, newest first.
      const rows = await sql`
        SELECT id, product_id, timeframe, action, reason, raw_payload, created_at
        FROM (
          SELECT DISTINCT ON (raw_payload->>'candle_start')
                 id, product_id, timeframe, action, reason, raw_payload, created_at
          FROM signals
          WHERE raw_payload->>'candle_start' IS NOT NULL
          ORDER BY raw_payload->>'candle_start', created_at DESC
        ) per_candle
        ORDER BY created_at DESC
        LIMIT 100
      `;
      return Response.json(rows, { headers: cors(env.DASHBOARD_ORIGIN) });
    }

    if (url.pathname === "/orders" && req.method === "GET") {
      const rows = await sql`
        SELECT id, client_order_id, product_id, side, status, is_paper,
               quote_eur::text, base_qty::text, fill_price::text, fee_eur::text, created_at
        FROM orders
        ORDER BY created_at DESC
        LIMIT 50
      `;
      return Response.json(rows, { headers: cors(env.DASHBOARD_ORIGIN) });
    }

    if (url.pathname === "/api/fees" && req.method === "GET") {
      const res = await handleGetFees(req);
      return withCors(res, env.DASHBOARD_ORIGIN);
    }

    if (url.pathname === "/pause" && req.method === "POST") {
      const parsed = v.safeParse(
        PauseSchema,
        await req.json().catch(() => null),
      );
      if (!parsed.success) {
        return new Response("Invalid payload", {
          status: 400,
          headers: cors(env.DASHBOARD_ORIGIN),
        });
      }
      await setBotPaused(parsed.output.is_paused);
      return Response.json(
        { is_paused: parsed.output.is_paused },
        { headers: cors(env.DASHBOARD_ORIGIN) },
      );
    }

    return new Response("Not Found", {
      status: 404,
      headers: cors(env.DASHBOARD_ORIGIN),
    });
  },
  websocket: {
    open(ws) {
      // Close sockets that never authenticate, so idle connections can't pile up.
      ws.data.timer = setTimeout(
        () => ws.close(4001, "auth timeout"),
        AUTH_TIMEOUT_MS,
      );
    },
    async message(ws, raw) {
      if (ws.data.authed) return;
      const token = parseAuthMessage(String(raw));
      if (!token) {
        ws.close(4002, "expected auth message");
        return;
      }
      try {
        await verifyJwt(token);
      } catch {
        ws.close(4001, "unauthorized");
        return;
      }
      ws.data.authed = true;
      clearTimeout(ws.data.timer);
      ws.subscribe(SIGNAL_TOPIC);
      ws.send(JSON.stringify({ type: "ready" }));
    },
    close(ws) {
      clearTimeout(ws.data.timer);
    },
  },
});

attachRealtime(server);

console.log(`[BACKEND] listening on ${server.url}`);
