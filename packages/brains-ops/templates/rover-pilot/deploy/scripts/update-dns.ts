import { cloudflareRequest } from "./cloudflare-api";
import { requireEnv } from "./helpers";

const cloudflare = { token: requireEnv("CF_API_TOKEN") };
const zoneId = requireEnv("CF_ZONE_ID");
const domain = requireEnv("BRAIN_DOMAIN");
const serverIp = requireEnv("SERVER_IP");

/**
 * Copied verbatim into generated projects, so this stays dependency-free and
 * checks the result by hand: asserting a type onto it would let a malformed
 * response pass silently.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasId(value: unknown): value is { id: string } {
  return isRecord(value) && typeof value["id"] === "string";
}

async function findRecordId(
  name: string,
  type: "A" | "CNAME",
): Promise<string | undefined> {
  const records = await cloudflareRequest(
    cloudflare,
    `zones/${zoneId}/dns_records?type=${type}&name=${encodeURIComponent(name)}`,
    { failure: "Cloudflare DNS lookup failed" },
  );
  if (!Array.isArray(records) || !records.every(hasId))
    throw new Error("Cloudflare DNS lookup failed: unexpected response");
  return records[0]?.id;
}

async function upsertRecord(name: string): Promise<void> {
  // Prefer an existing A record. If the hostname currently has a CNAME,
  // replace that CNAME in-place so deploys can claim legacy www aliases.
  const existing =
    (await findRecordId(name, "A")) ?? (await findRecordId(name, "CNAME"));
  const record = await cloudflareRequest(
    cloudflare,
    existing
      ? `zones/${zoneId}/dns_records/${existing}`
      : `zones/${zoneId}/dns_records`,
    {
      method: existing ? "PUT" : "POST",
      body: { type: "A", name, content: serverIp, ttl: 1, proxied: true },
      failure: "Cloudflare DNS upsert failed",
    },
  );
  if (!hasId(record))
    throw new Error("Cloudflare DNS upsert failed: unexpected response");
}

await upsertRecord(domain);
