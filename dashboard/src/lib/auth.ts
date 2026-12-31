import { createInternalNeonAuth } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

const neon = createInternalNeonAuth(process.env.NEXT_PUBLIC_NEON_AUTH_URL!, {
  adapter: BetterAuthReactAdapter(),
});

export const authClient = neon.adapter;

/**
 * Bearer JWT that the backend verifies against the Neon JWKS.
 * The better-auth session token is an opaque id, not a JWT, so it can't be used here.
 * Resolves to null when there is no active session.
 */
export function getAccessToken(): Promise<string | null> {
  return neon.getJWTToken();
}
