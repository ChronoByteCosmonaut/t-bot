import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "./config";

const jwks = createRemoteJWKSet(new URL(env.NEON_AUTH_JWKS_URL));

/** Verifies a raw JWT. Throws if it is invalid or expired. */
export async function verifyJwt(token: string) {
  const { payload } = await jwtVerify(token, jwks);
  return payload;
}

export async function verifyBearerToken(req: Request) {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;

  return verifyJwt(header.slice(7).trim());
}
