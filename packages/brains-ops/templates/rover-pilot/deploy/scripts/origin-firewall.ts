/**
 * Keeps a brain's server reachable on its web ports only through Cloudflare.
 * DNS for every brain is proxied, so visitors arrive from Cloudflare's ranges;
 * a request sent straight to the server could otherwise skip the edge and
 * name its own visitor address in `cf-connecting-ip`. SSH stays open for
 * deploys. Copied verbatim into generated projects, so dependency-free.
 */

const HETZNER_API = "https://api.hetzner.cloud/v1";
const CLOUDFLARE_IPS = "https://api.cloudflare.com/client/v4/ips";
const ANYWHERE = ["0.0.0.0/0", "::/0"];

/** The part of `fetch` this script uses. */
export type FetchJson = (url: string, init?: RequestInit) => Promise<Response>;

export interface OriginFirewallOptions {
  token: string;
  instanceName: string;
  serverId: number;
  fetch?: FetchJson;
}

interface FirewallRule {
  direction: "in";
  protocol: "tcp" | "icmp";
  port?: string;
  source_ips: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => typeof item === "string");

async function cloudflareRanges(fetchImpl: FetchJson): Promise<string[]> {
  const response = await fetchImpl(CLOUDFLARE_IPS);
  const payload: unknown = await response.json().catch(() => undefined);
  const result = isRecord(payload) ? payload["result"] : undefined;
  const v4 = isRecord(result) ? result["ipv4_cidrs"] : undefined;
  const v6 = isRecord(result) ? result["ipv6_cidrs"] : undefined;
  // Without the ranges, any rule written would lock visitors out.
  if (!response.ok || !isStrings(v4) || !isStrings(v6))
    throw new Error("Could not read Cloudflare's address ranges");
  return [...v4, ...v6];
}

function rulesFor(cloudflare: string[]): FirewallRule[] {
  return [
    { direction: "in", protocol: "tcp", port: "22", source_ips: ANYWHERE },
    { direction: "in", protocol: "icmp", source_ips: ANYWHERE },
    { direction: "in", protocol: "tcp", port: "80", source_ips: cloudflare },
    { direction: "in", protocol: "tcp", port: "443", source_ips: cloudflare },
  ];
}

export async function originFirewallRules(
  fetchImpl: FetchJson,
): Promise<FirewallRule[]> {
  return rulesFor(await cloudflareRanges(fetchImpl));
}

interface ExistingFirewall {
  id: number;
  appliedToServer: (serverId: number) => boolean;
}

function readFirewalls(payload: unknown): ExistingFirewall[] {
  const firewalls = isRecord(payload) ? payload["firewalls"] : undefined;
  if (!Array.isArray(firewalls) || firewalls.length > 1)
    throw new Error("Invalid or ambiguous origin firewall lookup");
  return firewalls.flatMap((firewall: unknown) => {
    if (!isRecord(firewall)) throw new Error("Invalid origin firewall");
    const id = firewall["id"];
    const appliedTo = firewall["applied_to"];
    if (
      typeof id !== "number" ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !Array.isArray(appliedTo) ||
      !appliedTo.every(isRecord)
    )
      throw new Error("Invalid origin firewall");
    return [
      {
        id,
        appliedToServer: (serverId: number): boolean => {
          if (
            appliedTo.some(
              (resource) =>
                resource["type"] !== "server" ||
                !isRecord(resource["server"]) ||
                resource["server"]["id"] !== serverId,
            )
          )
            throw new Error("Origin firewall attached to unexpected resources");
          return appliedTo.length > 0;
        },
      },
    ];
  });
}

/** Creates or refreshes `<instance>-origin` and applies it to the server. */
export async function ensureOriginFirewall(
  options: OriginFirewallOptions,
): Promise<void> {
  const fetchImpl: FetchJson =
    options.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
  const rules = await originFirewallRules(fetchImpl);
  const headers = {
    Authorization: `Bearer ${options.token}`,
    "Content-Type": "application/json",
  };
  const call = async (
    method: string,
    path: string,
    body?: unknown,
  ): Promise<unknown> => {
    const response = await fetchImpl(`${HETZNER_API}${path}`, {
      method,
      headers,
      redirect: "error",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok)
      throw new Error(`Hetzner ${method} ${path} failed (${response.status})`);
    return payload;
  };
  const applyTo = [{ type: "server", server: { id: options.serverId } }];

  const firewalls = readFirewalls(
    await call(
      "GET",
      `/firewalls?label_selector=${encodeURIComponent(`brain=${options.instanceName}`)}`,
    ),
  );
  const [existing] = firewalls;
  if (!existing) {
    await call("POST", "/firewalls", {
      name: `${options.instanceName}-origin`,
      labels: { brain: options.instanceName },
      rules,
      apply_to: applyTo,
    });
    return;
  }
  const attached = existing.appliedToServer(options.serverId);
  // Cloudflare's ranges change rarely; each deploy brings them up to date.
  await call("POST", `/firewalls/${existing.id}/actions/set_rules`, { rules });
  if (!attached)
    await call("POST", `/firewalls/${existing.id}/actions/apply_to_resources`, {
      apply_to: applyTo,
    });
}
