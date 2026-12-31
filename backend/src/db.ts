import { SQL } from "bun";
import { env } from "./config";

export const sql = new SQL({
  url: env.DATABASE_URL,
  max: 5,
  prepare: false,
});

export type BotState = {
  is_paused: boolean;
  mode: "paper" | "live";
  max_trade_eur: string;
};

export async function getBotState(): Promise<BotState> {
  const rows = await sql<BotState[]>`
    SELECT is_paused, mode, max_trade_eur::text AS max_trade_eur
    FROM bot_state
    LIMIT 1
  `;

  return (
    rows[0] ?? {
      is_paused: true,
      mode: "paper",
      max_trade_eur: "15.00",
    }
  );
}

export async function setBotPaused(isPaused: boolean): Promise<void> {
  await sql`
    UPDATE bot_state
    SET is_paused = ${isPaused}, updated_at = now()
  `;
}
