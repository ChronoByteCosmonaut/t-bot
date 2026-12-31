import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

export const authClient = createAuthClient(
  process.env.NEXT_PUBLIC_NEON_AUTH_URL!,
  {
    adapter: BetterAuthReactAdapter(),
  },
);
