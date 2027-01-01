import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AuthService } from "../src";
import { behindProxy } from "./fixtures/behind-proxy";

const ISSUER = "https://brain.example.com";
const PER_NETWORK = 30;
const FOR_EVERYONE = 300;

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function makeService(): Promise<AuthService> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-registrations-"));
  tempDirs.push(storageDir);
  return new AuthService({ storageDir, issuer: ISSUER });
}

/** One app registering itself, as the host passes it on; answers its status. */
async function register(
  service: AuthService,
  visitor: string | undefined,
): Promise<number> {
  const response = await service.handleRequest(
    new Request(`${ISSUER}/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: ["https://app.example/callback"] }),
    }),
    visitor,
  );
  return response.status;
}

/** `count` registrations in a row; how many were let in. */
async function registered(
  service: AuthService,
  count: number,
  visitor: (index: number) => string | undefined,
): Promise<number> {
  return Array.from({ length: count }, (_, index) => index).reduce(
    async (done, index) =>
      (await done) +
      ((await register(service, visitor(index))) === 201 ? 1 : 0),
    Promise.resolve(0),
  );
}

describe("registering apps behind Cloudflare, with no proxy configured", () => {
  const visitor = (address: string): string | undefined =>
    behindProxy({
      "cf-connecting-ip": address,
      "x-forwarded-for": "172.68.10.20",
    });

  it("holds one network to its limit and lets another in", async () => {
    const service = await makeService();
    expect(
      await registered(service, PER_NETWORK + 10, () => visitor("203.0.113.5")),
    ).toBe(PER_NETWORK);
    expect(await register(service, visitor("198.51.100.9"))).toBe(201);
  });

  it("counts a home connection's IPv6 addresses together", async () => {
    const service = await makeService();
    expect(
      await registered(service, FOR_EVERYONE, (index) =>
        visitor(`2001:db8:1:2::${index.toString(16)}`),
      ),
    ).toBe(PER_NETWORK);
    expect(await register(service, visitor("2001:db8:9:9::1"))).toBe(201);
  });

  it("stops at the brain's own limit, however many networks ask", async () => {
    const service = await makeService();
    expect(
      await registered(service, FOR_EVERYONE + 10, (index) =>
        visitor(`198.51.${index % 11}.7`),
      ),
    ).toBe(FOR_EVERYONE);
  });
});

describe("registering apps behind a proxy the brain was not told about", () => {
  const visitor = (address: string): string | undefined =>
    behindProxy({ "x-forwarded-for": address });

  it("is not closed to everyone by one visitor's limit, and stops at the brain's own", async () => {
    const service = await makeService();
    expect(
      await registered(service, PER_NETWORK, () => visitor("203.0.113.5")),
    ).toBe(PER_NETWORK);
    expect(await register(service, visitor("198.51.100.9"))).toBe(201);
    expect(
      await registered(service, FOR_EVERYONE, () => visitor("203.0.113.5")),
    ).toBe(FOR_EVERYONE - PER_NETWORK - 1);
  });
});
