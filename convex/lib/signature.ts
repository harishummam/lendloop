/**
 * Request signing shared by both directions of the n8n integration.
 *
 * Signed string: `${timestamp}.${METHOD}.${path}.${rawBody}`
 * Binding the method and path stops a signature for one endpoint being
 * replayed against another. The timestamp limits replays to a short window.
 */
export const TIMESTAMP_HEADER = "x-lendloop-timestamp";
export const SIGNATURE_HEADER = "x-lendloop-signature";
const MAX_AGE_SECONDS = 5 * 60;

const encoder = new TextEncoder();

async function importKey(secret: string, usage: "sign" | "verify") {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    [usage],
  );
}

type Parts = { method: string; path: string; body: string; timestamp: string };

const canonical = (p: Parts) =>
  encoder.encode(`${p.timestamp}.${p.method}.${p.path}.${p.body}`);

export async function sign(secret: string, parts: Parts): Promise<string> {
  const key = await importKey(secret, "sign");
  const mac = await crypto.subtle.sign("HMAC", key, canonical(parts));
  return Array.from(new Uint8Array(mac), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

export async function verify(
  secret: string,
  parts: Parts,
  signature: string,
  now = Date.now(),
): Promise<boolean> {
  if (!/^\d{10}$/.test(parts.timestamp)) return false;
  if (Math.abs(now / 1000 - Number(parts.timestamp)) > MAX_AGE_SECONDS) {
    return false;
  }
  if (!/^[0-9a-f]{64}$/.test(signature)) return false;
  const bytes = new Uint8Array(
    signature.match(/../g)!.map((hex) => parseInt(hex, 16)),
  );
  const key = await importKey(secret, "verify");
  // subtle.verify compares in constant time.
  return await crypto.subtle.verify("HMAC", key, bytes, canonical(parts));
}
