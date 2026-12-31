import { generateJwt } from "@coinbase/cdp-sdk/auth";
import { env } from "../config";

const HOST = "api.coinbase.com";

async function coinbaseRequest<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<T> {
  const requestPath = path.split("?")[0]!;

  const token = await generateJwt({
    apiKeyId: env.COINBASE_KEY_ID,
    apiKeySecret: env.COINBASE_KEY_SECRET,
    requestMethod: method,
    requestHost: HOST,
    requestPath,
  });

  const res = await fetch(`https://${HOST}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    throw new Error(
      `Coinbase ${method} ${path} failed (${res.status}): ${await res.text()}`,
    );
  }
  return res.json() as Promise<T>;
}

export function coinbaseGet<T>(path: string): Promise<T> {
  return coinbaseRequest<T>("GET", path);
}

export function coinbasePost<T>(path: string, body: unknown): Promise<T> {
  return coinbaseRequest<T>("POST", path, body);
}
