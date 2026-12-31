import * as v from "valibot";
import { env } from "./config";
import { getBotState, setBotPaused, sql } from "./db";
import { verifyBearerToken } from "./auth";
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

const server = Bun.serve({
  port: env.PORT,
  hostname: "0.0.0.0",
  async fetch(req) {
    const url = new URL(req.url);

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
});

console.log(`[BACKEND] listening on ${server.url}`);
