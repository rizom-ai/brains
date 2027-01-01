import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMockLogger } from "@brains/test-utils";
import type { TrustedProxy } from "@brains/utils/network";
import { ProxyCheck, ServerManager, type ServeFn } from "../src";

const kamal = "172.18.0.2";
/** As Kamal's proxy passes on what Cloudflare sent it. */
const throughCloudflare = {
  host: "brain.example.com",
  "cf-connecting-ip": "203.0.113.5",
  "x-forwarded-for": "172.68.10.20",
  "x-forwarded-proto": "https",
};
/** As nginx, Caddy or Traefik passes a visitor on. */
const throughAnother = {
  host: "brain.example.com",
  "x-forwarded-for": "203.0.113.5",
  "x-forwarded-proto": "https",
};

const unnamed: ReturnType<ProxyCheck["health"]> = {
  status: "warning",
  message:
    'Visitors cannot be told apart, so forms and visitor questions have only their site-wide limits: the proxy in front of this brain does not name them. Set http.proxy in brain.yaml to what is in front (it is "cloudflare").',
};

describe("a brain whose proxy names no visitor", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "proxy-check-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  async function host(proxy?: TrustedProxy): Promise<{
    check: ProxyCheck;
    warnings: () => number;
    visit: (peer: string, headers: Record<string, string>) => Promise<unknown>;
  }> {
    const logger = createMockLogger();
    const warn = spyOn(logger, "warn");
    const check = new ProxyCheck(logger, proxy);
    let dispatch: Parameters<ServeFn>[0]["fetch"] | undefined;
    await new ServerManager({
      logger,
      productionDistDir: dir,
      sharedImagesDir: dir,
      productionPort: 0,
      ...(proxy ? { proxy } : {}),
      proxyCheck: check,
      serve: (options): ReturnType<ServeFn> => {
        dispatch = options.fetch;
        return { port: 0, stop(): void {} };
      },
    }).start();
    return {
      check,
      warnings: () => warn.mock.calls.length,
      visit: async (address, headers) =>
        dispatch?.(new Request("http://brain.example.com/", { headers }), {
          requestIP: () => ({ address }),
        }),
    };
  }

  it("says so in its health, and once in its log", async () => {
    const { check, warnings, visit } = await host();
    expect(check.health()).toEqual({ status: "healthy" });
    await visit(kamal, throughAnother);
    await visit(kamal, throughAnother);
    await visit("127.0.0.1", throughAnother);
    expect(check.health()).toEqual(unnamed);
    expect(warnings()).toBe(1);
  });

  it("says so for a proxy that adds no header at all", async () => {
    const { check, visit } = await host();
    await visit("127.0.0.1", { host: "brain.example.com" });
    expect(check.health().status).toBe("warning");
  });

  it("has nothing to say in the generated deployment, which sets nothing", async () => {
    const { check, warnings, visit } = await host();
    await visit(kamal, throughCloudflare);
    // Kamal's own health check, and a container beside the brain.
    await visit(kamal, { host: "172.18.0.5:8080" });
    await visit("172.18.0.9", { host: "brain-web-1:8080" });
    expect(check.health()).toEqual({ status: "healthy" });
    expect(warnings()).toBe(0);
  });

  it("has nothing to say once the setting names the proxy", async () => {
    const { check, warnings, visit } = await host("reverse-proxy");
    await visit(kamal, throughAnother);
    expect(check.health()).toEqual({ status: "healthy" });
    expect(warnings()).toBe(0);
  });

  it("has nothing to say about somebody on its own machine", async () => {
    const { check, visit } = await host();
    await visit("127.0.0.1", { host: "localhost:8080" });
    await visit("::1", { host: "[::1]:8080" });
    expect(check.health()).toEqual({ status: "healthy" });
  });

  it("takes it back when the proxy names the next visitor", async () => {
    const { check, warnings, visit } = await host();
    // Someone on the server asked its proxy directly, past Cloudflare.
    await visit(kamal, throughAnother);
    expect(check.health().status).toBe("warning");
    // A visitor who reached the port itself says nothing about the proxy.
    await visit("203.0.113.9", throughAnother);
    expect(check.health().status).toBe("warning");
    await visit(kamal, throughCloudflare);
    expect(check.health()).toEqual({ status: "healthy" });
    await visit(kamal, throughAnother);
    expect(check.health().status).toBe("warning");
    expect(warnings()).toBe(1);
  });
});
