/**
 * Keeps a brain's server reachable on its web ports only through Cloudflare.
 * DNS for every brain is proxied, so visitors arrive from Cloudflare's ranges;
 * a request sent straight to the server could otherwise skip the edge and
 * name its own visitor address in `cf-connecting-ip`. SSH stays open for
 * deploys. Copied verbatim into generated projects, so dependency-free.
 */

import { isIP } from "node:net";
import { hetznerRequest, type FetchJson } from "./hetzner-api";

export type { FetchJson };

const CLOUDFLARE_IPS = "https://api.cloudflare.com/client/v4/ips";
const ANYWHERE = ["0.0.0.0/0", "::/0"];

export interface OriginFirewallOptions {
  token: string;
  instanceName: string;
  serverId: number;
  fetch?: FetchJson;
}

export interface FirewallRule {
  direction: "in";
  protocol: "tcp" | "icmp";
  port?: string;
  source_ips: string[];
}

/** A rule as the provider reports it, before it is trusted. */
export interface ReportedFirewallRule {
  direction: string;
  protocol: string;
  port?: string | null | undefined;
  source_ips: readonly string[];
  destination_ips?: readonly string[] | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every((item) => typeof item === "string");

function validRanges(value: unknown, family: 4 | 6): value is string[] {
  return (
    isStrings(value) &&
    new Set(value).size === value.length &&
    value.every((cidr) => {
      const [ip, prefix, ...extra] = cidr.split("/");
      return (
        !!ip &&
        !ip.includes("%") &&
        isIP(ip) === family &&
        !!prefix &&
        /^[1-9]\d{0,2}$/.test(prefix) &&
        Number(prefix) <= (family === 4 ? 32 : 128) &&
        !extra.length
      );
    })
  );
}

async function cloudflareRanges(fetchImpl: FetchJson): Promise<string[]> {
  const response = await fetchImpl(CLOUDFLARE_IPS, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  const payload: unknown = await response.json().catch(() => undefined);
  const result = isRecord(payload) ? payload["result"] : undefined;
  const v4 = isRecord(result) ? result["ipv4_cidrs"] : undefined;
  const v6 = isRecord(result) ? result["ipv6_cidrs"] : undefined;
  // Without the ranges, any rule written would lock visitors out.
  if (
    response.status !== 200 ||
    !isRecord(payload) ||
    payload["success"] !== true ||
    !validRanges(v4, 4) ||
    !validRanges(v6, 6)
  )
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
  record: Record<string, unknown>;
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
      appliedTo.length > 1 ||
      !appliedTo.every(isRecord)
    )
      throw new Error("Invalid origin firewall");
    return [
      {
        id,
        record: firewall,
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

function ruleKey(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined;
  const sources = value["source_ips"];
  const destinations = value["destination_ips"];
  if (
    !isStrings(sources) ||
    (destinations !== undefined &&
      !(Array.isArray(destinations) && destinations.length === 0))
  )
    return undefined;
  return JSON.stringify([
    value["direction"],
    value["protocol"],
    value["port"] ?? null,
    [...sources].sort(),
  ]);
}

/**
 * Exactly these inbound rules, in any order and with address lists in any
 * order: nothing missing, nothing extra, no rule limited by destination.
 */
export function sameFirewallRules(
  reported: unknown,
  expected: readonly (FirewallRule | ReportedFirewallRule)[],
): boolean {
  if (!Array.isArray(reported) || reported.length !== expected.length)
    return false;
  const actual = reported.map(ruleKey);
  const wanted = expected.map(ruleKey);
  if (actual.includes(undefined) || wanted.includes(undefined)) return false;
  return JSON.stringify(actual.sort()) === JSON.stringify(wanted.sort());
}

/** Read-only admission after SSH authentication. The server view matters too:
 * another attached firewall could allow direct web access past the proxy. */
export async function checkOriginFirewall(
  options: OriginFirewallOptions & { serverIp: string },
): Promise<void> {
  const { token, instanceName, serverId, serverIp } = options;
  const request: FetchJson = options.fetch ?? fetch;
  const expected = await originFirewallRules(request);
  const get = async (path: string): Promise<Record<string, unknown>> => {
    const data = await hetznerRequest({ token, fetch: request }, path, {
      failure: "Could not verify the origin firewall",
    });
    if (!isRecord(data))
      throw new Error("Could not verify the origin firewall");
    return data;
  };
  const page = await get(
    `firewalls?label_selector=${encodeURIComponent(`brain=${instanceName}`)}`,
  );
  const meta = page["meta"];
  const pagination = isRecord(meta) ? meta["pagination"] : undefined;
  const [firewall] = readFirewalls(page);
  if (
    !isRecord(pagination) ||
    pagination["next_page"] !== null ||
    firewall?.record["name"] !== `${instanceName}-origin` ||
    !isRecord(firewall.record["labels"]) ||
    firewall.record["labels"]["brain"] !== instanceName ||
    !firewall.appliedToServer(serverId)
  )
    throw new Error(
      "Expected one dedicated origin firewall attached to the enrolled server",
    );
  if (!sameFirewallRules(firewall.record["rules"], expected))
    throw new Error(
      "Origin firewall rules differ from the current Cloudflare policy",
    );

  const server = (await get(`servers/${serverId}`))["server"];
  const net = isRecord(server) ? server["public_net"] : undefined;
  const attached = isRecord(net) ? net["firewalls"] : undefined;
  if (
    !isRecord(server) ||
    server["id"] !== serverId ||
    server["status"] !== "running" ||
    !isRecord(server["labels"]) ||
    server["labels"]["brain"] !== instanceName ||
    !isRecord(net) ||
    !isRecord(net["ipv4"]) ||
    net["ipv4"]["ip"] !== serverIp ||
    !Array.isArray(attached) ||
    attached.length !== 1 ||
    !isRecord(attached[0]) ||
    attached[0]["id"] !== firewall.id ||
    attached[0]["status"] !== "applied"
  )
    throw new Error("Server assignment or active firewall attachment changed");
}

/** Creates or refreshes `<instance>-origin` and applies it to the server. */
export async function ensureOriginFirewall(
  options: OriginFirewallOptions,
): Promise<void> {
  const fetchImpl: FetchJson =
    options.fetch ?? ((url, init): Promise<Response> => fetch(url, init));
  const rules = await originFirewallRules(fetchImpl);
  const call = (
    method: "GET" | "POST",
    path: string,
    body?: unknown,
  ): Promise<unknown> =>
    hetznerRequest({ token: options.token, fetch: fetchImpl }, path, {
      method,
      body,
      failure: `Hetzner ${method} ${path.split("?")[0]} failed`,
      allowEmpty: method === "POST",
    });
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
