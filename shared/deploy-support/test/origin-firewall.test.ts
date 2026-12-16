import { describe, expect, it } from "bun:test";
import {
  ensureOriginFirewall,
  type FetchJson,
} from "../src/deploy-scripts/origin-firewall";

interface Call {
  method: string;
  url: string;
  body: unknown;
}

const CLOUDFLARE = {
  success: true,
  result: {
    ipv4_cidrs: ["173.245.48.0/20", "103.21.244.0/22"],
    ipv6_cidrs: ["2400:cb00::/32"],
  },
};

function fakeApis(existing: unknown[]): {
  calls: Call[];
  fetch: FetchJson;
} {
  const calls: Call[] = [];
  const fetchImpl: FetchJson = async (url, init) => {
    const method = init?.method ?? "GET";
    calls.push({
      method,
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    if (url === "https://api.cloudflare.com/client/v4/ips")
      return Response.json(CLOUDFLARE);
    if (method === "GET" && url.includes("/firewalls?"))
      return Response.json({ firewalls: existing });
    if (method === "POST" && url.endsWith("/firewalls"))
      return Response.json(
        { firewall: { id: 9, applied_to: [] } },
        { status: 201 },
      );
    return Response.json({ actions: [] }, { status: 201 });
  };
  return { calls, fetch: fetchImpl };
}

const options = {
  token: "hc-token",
  instanceName: "paperstage",
  serverId: 42,
};

const expectedRules = [
  {
    direction: "in",
    protocol: "tcp",
    port: "22",
    source_ips: ["0.0.0.0/0", "::/0"],
  },
  { direction: "in", protocol: "icmp", source_ips: ["0.0.0.0/0", "::/0"] },
  {
    direction: "in",
    protocol: "tcp",
    port: "80",
    source_ips: ["173.245.48.0/20", "103.21.244.0/22", "2400:cb00::/32"],
  },
  {
    direction: "in",
    protocol: "tcp",
    port: "443",
    source_ips: ["173.245.48.0/20", "103.21.244.0/22", "2400:cb00::/32"],
  },
];

describe("ensureOriginFirewall", () => {
  it("creates the instance's firewall, web ports open to Cloudflare only, applied to its server", async () => {
    const { calls, fetch } = fakeApis([]);
    await ensureOriginFirewall({ ...options, fetch });
    const create = calls.find(
      (call) => call.method === "POST" && call.url.endsWith("/firewalls"),
    );
    expect(create?.body).toEqual({
      name: "paperstage-origin",
      labels: { brain: "paperstage" },
      rules: expectedRules,
      apply_to: [{ type: "server", server: { id: 42 } }],
    });
    expect(calls[1]?.url).toContain("label_selector=brain%3Dpaperstage");
    expect(calls[1]?.url).toContain("api.hetzner.cloud");
  });

  it("refreshes an existing firewall's ranges and applies it once", async () => {
    const applied = fakeApis([
      { id: 7, applied_to: [{ type: "server", server: { id: 42 } }] },
    ]);
    await ensureOriginFirewall({ ...options, fetch: applied.fetch });
    expect(
      applied.calls.find((call) =>
        call.url.endsWith("/firewalls/7/actions/set_rules"),
      )?.body,
    ).toEqual({ rules: expectedRules });
    expect(
      applied.calls.some((call) => call.url.endsWith("/apply_to_resources")),
    ).toBe(false);

    const loose = fakeApis([{ id: 7, applied_to: [] }]);
    await ensureOriginFirewall({ ...options, fetch: loose.fetch });
    expect(
      loose.calls.find((call) =>
        call.url.endsWith("/firewalls/7/actions/apply_to_resources"),
      )?.body,
    ).toEqual({ apply_to: [{ type: "server", server: { id: 42 } }] });
  });

  it("never updates ambiguous, malformed or unrelated firewalls", async () => {
    const detached = { id: 7, applied_to: [] };
    for (const matches of [
      [detached, detached],
      [detached, null],
      [{}],
      [{ id: 7, applied_to: [{ type: "server", server: { id: 43 } }] }],
    ]) {
      const { calls, fetch } = fakeApis(matches);
      const result = await ensureOriginFirewall({ ...options, fetch }).catch(
        (error: unknown) => error,
      );
      expect(result).toBeInstanceOf(Error);
      expect(calls.map((call) => call.method)).toEqual(["GET", "GET"]);
    }
  });

  it("changes nothing when Cloudflare's ranges cannot be read", async () => {
    const calls: Call[] = [];
    const fetchImpl: FetchJson = async (url) => {
      calls.push({ method: "GET", url, body: undefined });
      return Response.json({ success: false, result: {} });
    };
    const error = await ensureOriginFirewall({
      ...options,
      fetch: fetchImpl,
    }).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain("Cloudflare");
    expect(calls).toHaveLength(1);
  });
});
