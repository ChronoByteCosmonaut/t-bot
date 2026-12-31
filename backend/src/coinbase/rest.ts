import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { env } from "../config";

const HOST = "api.coinbase.com";

export async function coinbaseGet<T>(path: string): Promise<T> {
  const requestPath = path.split("?")[0]!;

  const token = await generateJwt({
    apiKeyId: env.COINBASE_KEY_ID,
    apiKeySecret: env.COINBASE_KEY_SECRET,
    requestMethod: "GET",
    requestHost: HOST,
    requestPath,
  });

  const res = await fetch(`https://${HOST}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw new Error(
      `Coinbase GET ${path} failed (${res.status}): ${await res.text()}`,
    );
  }
  return res.json() as Promise<T>;
}
