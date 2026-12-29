import { describe, expect, it } from "bun:test";
import { rejects } from "node:assert/strict";
import {
  checkOriginFirewall,
  ensureOriginFirewall,
  sameFirewallRules,
  type FetchJson,
  type FirewallRule,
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

const expectedRules: FirewallRule[] = [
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

describe("read-only origin firewall admission", () => {
  const serverIp = "203.0.113.7";
  const applied = { id: 9, status: "applied" };
  const attachment = { type: "server", server: { id: 42 } };
  const network = { ipv4: { ip: serverIp }, firewalls: [applied] };
  const server = {
    id: 42,
    status: "running",
    labels: { brain: "paperstage" },
    public_net: network,
  };
  const firewall = {
    id: 9,
    name: "paperstage-origin",
    labels: server.labels,
    applied_to: [attachment],
    rules: expectedRules,
  };
  const page = {
    meta: { pagination: { next_page: null } },
    firewalls: [firewall],
  };
  const urls = [
    "https://api.cloudflare.com/client/v4/ips",
    "https://api.hetzner.cloud/v1/firewalls?label_selector=brain%3Dpaperstage",
    "https://api.hetzner.cloud/v1/servers/42",
  ];
  function inspect(responses: unknown[]): {
    calls: string[];
    result: Promise<void>;
  } {
    const calls: string[] = [];
    const fetch: FetchJson = async (url, init) => {
      const i = calls.length;
      calls.push(url);
      expect(urls[i]).toBe(url);
      expect(init?.method ?? "GET").toBe("GET");
      expect(init?.body).toBeUndefined();
      expect(init?.redirect).toBe("error");
      expect(init?.signal).toBeDefined();
      expect(new Headers(init?.headers).get("authorization")).toBe(
        i ? "Bearer hc-token" : null,
      );
      const response = responses[i];
      return response instanceof Response ? response : Response.json(response);
    };
    return {
      calls,
      result: checkOriginFirewall({ ...options, serverIp, fetch }),
    };
  }

  it("checks both directions, tolerating reordered rules and address lists", async () => {
    const rules = expectedRules
      .map((rule) => ({
        ...rule,
        port: rule.port ?? null,
        destination_ips: [],
        source_ips: [...rule.source_ips].reverse(),
      }))
      .reverse();
    const { result, calls } = inspect([
      CLOUDFLARE,
      { ...page, firewalls: [{ ...firewall, rules }] },
      { server },
    ]);
    await result;
    expect(calls).toEqual(urls);
  });

  it("does not repair missing, stale, ambiguous or extra access", async () => {
    for (const invalid of [
      { firewalls: [firewall] },
      { ...page, meta: { pagination: { next_page: 2 } } },
      { ...page, firewalls: [] },
      { ...page, firewalls: [firewall, firewall] },
      ...[
        { name: "other-origin" },
        { labels: { brain: "other" } },
        { id: 0 },
        { applied_to: [] },
        { applied_to: [attachment, attachment] },
        { applied_to: [{ type: "server", server: { id: 43 } }] },
        { applied_to: [{ type: "label_selector" }] },
        { rules: expectedRules.slice(1) },
        { rules: [...expectedRules, expectedRules[0]] },
        ...[
          { direction: "out" },
          { protocol: "udp" },
          { port: "443" },
          { source_ips: ["0.0.0.0/0", "::/0"] },
          {
            source_ips: [
              "173.245.48.0/20",
              "173.245.48.0/20",
              "2400:cb00::/32",
            ],
          },
          { destination_ips: ["0.0.0.0/0"] },
        ].map((change) => ({
          rules: expectedRules.map((rule) =>
            rule.port === "80" ? { ...rule, ...change } : rule,
          ),
        })),
      ].map((change) => ({ ...page, firewalls: [{ ...firewall, ...change }] })),
    ]) {
      const { result, calls } = inspect([CLOUDFLARE, invalid]);
      await rejects(result, /firewall/);
      expect(calls).toEqual(urls.slice(0, 2));
    }
    const changed = structuredClone(CLOUDFLARE);
    changed.result.ipv4_cidrs.push("192.0.2.0/24");
    await rejects(inspect([changed, page]).result, /current Cloudflare policy/);
  });

  it("rejects changed assignments, extra attachments and incomplete application", async () => {
    for (const change of [
      { id: 41 },
      { status: "off" },
      { labels: { brain: "other" } },
      { public_net: { ...network, ipv4: { ip: "203.0.113.8" } } },
      ...[
        [],
        [applied, { ...applied, id: 10 }],
        [{ ...applied, id: 10 }],
        [{ ...applied, status: "pending" }],
      ].map((firewalls) => ({ public_net: { ...network, firewalls } })),
    ]) {
      const { result, calls } = inspect([
        CLOUDFLARE,
        page,
        { server: { ...server, ...change } },
      ]);
      await rejects(result, /assignment or active firewall/);
      expect(calls).toEqual(urls);
    }
    for (const status of [302, 403, 404, 429, 500]) {
      const { result, calls } = inspect([
        CLOUDFLARE,
        Response.json(page, { status }),
      ]);
      await rejects(result, /Could not verify/);
      expect(calls).toEqual(urls.slice(0, 2));
    }
  });

  it("requires a successful, valid dual-stack range response before provider access", async () => {
    for (const response of [
      { ...CLOUDFLARE, success: false },
      ...[
        [],
        ["0.0.0.0/0"],
        ["192.0.2.0/33"],
        ["192.0.2.0/24", "192.0.2.0/24"],
        ["2001:db8::/32"],
        ["bad/24"],
      ].map((ipv4_cidrs) => ({
        success: true,
        result: { ...CLOUDFLARE.result, ipv4_cidrs },
      })),
      { success: true, result: { ...CLOUDFLARE.result, ipv6_cidrs: ["::/0"] } },
    ]) {
      const { result, calls } = inspect([response]);
      await rejects(result, /Cloudflare/);
      expect(calls).toEqual(urls.slice(0, 1));
    }
  });
});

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

  it("bounds every provider request so a hung call cannot stall the deploy", async () => {
    for (const existing of [[], [{ id: 7, applied_to: [] }]]) {
      const signals: (AbortSignal | null | undefined)[] = [];
      const { fetch } = fakeApis(existing);
      await ensureOriginFirewall({
        ...options,
        fetch: (url, init) => {
          signals.push(init?.signal);
          return fetch(url, init);
        },
      });
      expect(signals.length).toBeGreaterThan(1);
      for (const signal of signals) expect(signal).toBeInstanceOf(AbortSignal);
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

describe("sameFirewallRules", () => {
  const reported = expectedRules.map((rule) => ({
    ...rule,
    destination_ips: [],
  }));

  it("ignores rule and address order", () => {
    expect(
      sameFirewallRules(
        [...reported].reverse().map((rule) => ({
          ...rule,
          source_ips: [...rule.source_ips].reverse(),
        })),
        expectedRules,
      ),
    ).toBe(true);
  });

  it("refuses missing, extra, duplicated, changed or destination-limited rules", () => {
    const [first, ...rest] = reported;
    for (const actual of [
      rest,
      [...reported, first],
      [first, first, ...rest.slice(1)],
      [{ ...first, port: "2222" }, ...rest],
      [{ ...first, source_ips: ["0.0.0.0/0"] }, ...rest],
      [{ ...first, destination_ips: ["203.0.113.1/32"] }, ...rest],
      [{ ...first, direction: "out" }, ...rest],
      "not-a-list",
    ])
      expect(sameFirewallRules(actual, expectedRules)).toBe(false);
  });
});
