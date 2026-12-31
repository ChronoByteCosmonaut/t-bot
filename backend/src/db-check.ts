import { sql, getBotState } from "./db";

const [row] = await sql<{ now: string }[]>`SELECT now()::text AS now`;
if (!row) throw new Error("SELECT now() returned no rows");
const { now } = row;
const state = await getBotState();

console.log("Connected to Neon at:", now);
console.log("Initial bot_state:", state);
process.exit(0);
