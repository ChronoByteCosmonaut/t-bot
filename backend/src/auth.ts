import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "./config";

const jwks = createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL));

export async function verifyBearerToken(req: Request) {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;

  const token = header.slice(7).trim();
  const { payload } = await jwtVerify(token, jwks);
  return payload;
}
