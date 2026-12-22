import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService } from "../src";

const HTTPS = "https://brain.example.com";
const LOCAL = "http://localhost:8080";

const tempDirs: string[] = [];
const services: AuthService[] = [];

afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.close()));
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function brainAt(issuer: string): Promise<AuthService> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-host-cookies-"));
  tempDirs.push(storageDir);
  const service = new AuthService({ storageDir, issuer });
  services.push(service);
  return service;
}

/** The `name=value` a browser sends back. */
const pairOf = (cookie: string): string => cookie.split(";", 1)[0] ?? "";
const valueOf = (cookie: string): string => pairOf(cookie).split("=")[1] ?? "";

const visit = (origin: string, cookie: string, path = "/studio"): Request =>
  new Request(`${origin}${path}`, { headers: { cookie } });

const logout = (origin: string, cookie: string): Request =>
  new Request(`${origin}/logout`, {
    method: "POST",
    headers: { origin, cookie },
  });

describe("the session cookie over HTTPS", () => {
  it("is bound to this host by its name and the attributes the name requires", async () => {
    const service = await brainAt(HTTPS);
    const { cookie } = await service.createAuthSession();

    expect(cookie).toMatch(/^__Host-brains_auth_session=sess_/);
    expect(cookie).toContain("; Path=/;");
    expect(cookie).toContain("; HttpOnly");
    expect(cookie).toContain("; Secure");
    expect(cookie).toContain("; SameSite=Lax");
    expect(cookie).not.toMatch(/domain=/i);
    expect(
      await service.resolveSession(visit(HTTPS, pairOf(cookie))),
    ).toBeDefined();
  });

  it("authenticates nobody under the old name", async () => {
    const service = await brainAt(HTTPS);
    const { cookie } = await service.createAuthSession();
    const old = `brains_auth_session=${valueOf(cookie)}`;

    expect(await service.resolveSession(visit(HTTPS, old))).toBeUndefined();
    const account = await service.handleRequest(
      visit(HTTPS, old, "/auth/account"),
    );
    expect(account.status).toBe(401);
  });

  it("is not displaced by an old-named cookie a sibling host planted", async () => {
    const service = await brainAt(HTTPS);
    const { cookie, subject } = await service.createAuthSession();

    const principal = await service.resolveSession(
      visit(HTTPS, `brains_auth_session=sess_planted; ${pairOf(cookie)}`),
    );
    expect(principal?.userId).toBe(subject);
  });

  it("reads the visitor's scheme and host through the TLS proxy", async () => {
    const service = await brainAt(HTTPS);
    const { cookie } = await service.createAuthSession();
    const proxied = (sent: string): Request =>
      new Request("http://brain.example.com/studio", {
        headers: { cookie: sent, "x-forwarded-proto": "https" },
      });

    expect(await service.resolveSession(proxied(pairOf(cookie)))).toBeDefined();
    expect(
      await service.resolveSession(
        proxied(`brains_auth_session=${valueOf(cookie)}`),
      ),
    ).toBeUndefined();
  });

  it("is cleared under its own name on logout", async () => {
    const service = await brainAt(HTTPS);
    const { cookie } = await service.createAuthSession();
    const response = await service.handleRequest(logout(HTTPS, pairOf(cookie)));

    expect(response.headers.getSetCookie()).toEqual([
      "__Host-brains_auth_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });
});

describe("a cookie left from before the prefix", () => {
  it("is cleared by the login page a signed-out browser lands on", async () => {
    const service = await brainAt(HTTPS);
    const response = await service.handleRequest(
      visit(HTTPS, "brains_auth_session=sess_old", "/login"),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<html");
    expect(response.headers.getSetCookie()).toEqual([
      "brains_auth_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });

  it("is cleared at the path the brain sign-in cookie was set for", async () => {
    const service = await brainAt(HTTPS);
    const response = await service.handleRequest(
      visit(
        HTTPS,
        "brains_brain_sign_in=old",
        "/auth/brain-sign-in/client.json",
      ),
    );

    expect(response.headers.getSetCookie()).toEqual([
      "brains_brain_sign_in=; Path=/auth/brain-sign-in; HttpOnly; SameSite=Lax; Max-Age=0; Secure",
    ]);
  });

  it("goes together with the new one on logout", async () => {
    const service = await brainAt(HTTPS);
    const { cookie } = await service.createAuthSession();
    const response = await service.handleRequest(
      logout(HTTPS, `${pairOf(cookie)}; brains_auth_session=sess_old`),
    );

    const names = response.headers
      .getSetCookie()
      .map((cleared) => cleared.split("=", 1)[0]);
    expect(names).toEqual([
      "__Host-brains_auth_session",
      "brains_auth_session",
    ]);
  });

  it("is not mentioned to a browser that holds none", async () => {
    const service = await brainAt(HTTPS);
    const response = await service.handleRequest(new Request(`${HTTPS}/login`));
    expect(response.headers.has("set-cookie")).toBe(false);
  });
});

describe("the session cookie on plain http://localhost", () => {
  it("keeps the unprefixed name, which the prefix's Secure would forbid", async () => {
    const service = await brainAt(LOCAL);
    const { cookie } = await service.createAuthSession(undefined, {
      secure: false,
    });

    expect(cookie).toMatch(/^brains_auth_session=sess_/);
    expect(cookie).not.toContain("Secure");
    expect(
      await service.resolveSession(visit(LOCAL, pairOf(cookie))),
    ).toBeDefined();

    const login = await service.handleRequest(
      visit(LOCAL, pairOf(cookie), "/login"),
    );
    expect(login.headers.has("set-cookie")).toBe(false);
    const out = await service.handleRequest(logout(LOCAL, pairOf(cookie)));
    expect(out.headers.getSetCookie()).toEqual([
      "brains_auth_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    ]);
  });
});
