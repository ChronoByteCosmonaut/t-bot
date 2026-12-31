import * as v from "valibot";

const EnvSchema = v.object({
  PORT: v.optional(
    v.pipe(v.string(), v.transform(Number), v.minValue(1)),
    "8080",
  ),
  DATABASE_URL: v.pipe(v.string(), v.minLength(1)),
  NEON_AUTH_JWKS_URL: v.pipe(v.string(), v.url()),
  DASHBOARD_ORIGIN: v.optional(v.string(), "http://localhost:3000"),
  COINBASE_KEY_ID: v.pipe(v.string(), v.minLength(1)),
  COINBASE_KEY_SECRET: v.pipe(v.string(), v.minLength(1)),
});

export const env = v.parse(EnvSchema, process.env);
