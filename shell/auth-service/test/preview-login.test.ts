import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService } from "../src";
import { PreviewLogin, type PreviewAccess } from "../src/preview-login";

const site = "https://tenant.rizom.ai";
const preview = "https://tenant-preview.rizom.ai";
const draft = "/notes/draft?section=a%26b&view=print";
let service: AuthService;
let dir: string;

async function start(issuer = site, previewUrl = preview): Promise<void> {
  dir = await mkdtemp(join(tmpdir(), "brain-preview-login-"));
  service = new AuthService({ storageDir: dir, issuer, previewUrl });
  await service.initialize();
}

function request(url: string, cookie = ""): Request {
  return new Request(url, { headers: { cookie } });
}

/** Sign out as the browser does: a same-origin POST. */
function logout(url: string, cookie: string): Request {
  return new Request(url, {
    method: "POST",
    headers: { cookie, origin: new URL(url).origin },
  });
}

async function adminSession(): Promise<{
  session: { id: string; expiresAt: number };
  access: PreviewAccess;
}> {
  return { session: { id: "session", expiresAt: 3600 }, access: "admin" };
}

function redirect(response: Response | null): string {
  expect(response?.status).toBe(303);
  expect(response?.headers.get("cache-control")).toContain("no-store");
  expect(response?.headers.get("referrer-policy")).toBe("no-referrer");
  const location = response?.headers.get("location");
  if (!location) throw new Error("Missing redirect");
  return location;
}

function cookieOf(response: Response | null): string {
  const cookie = response?.headers.get("set-cookie");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("SameSite=Lax");
  expect(cookie).not.toContain("Domain=");
  const pair = cookie?.split(";")[0];
  if (!pair) throw new Error("Missing cookie");
  return pair;
}

describe("preview login", () => {
  afterEach(async () => {
    await service.close();
    await rm(dir, { recursive: true, force: true });
  });
  it("uses the production passkey, never transfers its cookie, and follows logout", async () => {
    await start();
    const initial = await service.authorizePreview(request(preview + draft));
    const binding = cookieOf(initial);
    expect(binding).toStartWith("__Host-");
    expect(initial?.headers.get("set-cookie")).toContain("Secure");
    const approval = redirect(initial);
    expect(approval).toStartWith(`${site}/auth/preview?`);
    expect(approval).not.toContain("draft");
    const login = new URL(
      redirect(await service.handleRequest(request(approval))),
      site,
    );
    expect(login.origin).toBe(site);
    expect(login.pathname).toBe("/login");
    const back = login.searchParams.get("return_to");
    expect(`${site}${back}`).toBe(approval);
    const page = await service.handleRequest(request(login.href));
    expect(await page.text()).toContain(
      `location.href = ${JSON.stringify(back)}`,
    );

    const session = await service.createAuthSession(undefined, {
      secure: true,
    });
    const productionCookie = session.cookie.split(";")[0] ?? "";
    const answer = await service.handleRequest(
      request(approval, productionCookie),
    );
    const callback = redirect(answer);
    expect(callback).toStartWith(`${preview}/auth/preview?code=`);
    expect(callback).not.toContain("sess_");
    expect(answer.headers.has("set-cookie")).toBe(false);
    const accepted = await service.authorizePreview(request(callback, binding));
    expect(redirect(accepted)).toBe(draft);
    const grant = cookieOf(accepted);
    expect(grant).toStartWith("__Host-");
    expect(grant).not.toContain("sess_");
    expect(accepted?.headers.get("set-cookie")).toContain("Secure");
    expect(await service.resolveSession(request(site, grant))).toBeUndefined();
    expect(
      await service.authorizePreview(request(preview + draft, grant)),
    ).toBeNull();
    expect(
      await service.authorizePreview(request(preview, productionCookie)),
    ).not.toBeNull();
    expect(
      (await service.handleRequest(logout(`${site}/logout`, productionCookie)))
        .status,
    ).toBe(302);
    expect(
      redirect(await service.authorizePreview(request(preview, grant))),
    ).toStartWith(site);
  });

  it("requires the original browser and consumes both the approval and the code once", async () => {
    await start();
    const initial = await service.authorizePreview(request(preview + draft));
    const approval = redirect(initial);
    const { cookie } = await service.createAuthSession();
    const answers = await Promise.all(
      [1, 2].map(() => service.handleRequest(request(approval, cookie))),
    );
    expect(answers.map(({ status }) => status).sort()).toEqual([303, 400]);
    const callback = redirect(
      answers.find(({ status }) => status === 303) ?? null,
    );
    const another = await service.authorizePreview(request(preview));
    expect(
      (await service.authorizePreview(request(callback, cookieOf(another))))
        ?.status,
    ).toBe(400);
    const redeem = (): Promise<Response | null> =>
      service.authorizePreview(request(callback, cookieOf(initial)));
    const attempts = await Promise.all([redeem(), redeem()]);
    expect(attempts.map((response) => response?.status).sort()).toEqual([
      303, 400,
    ]);
    expect((await redeem())?.headers.has("set-cookie")).toBe(false);
  });

  it("does not trust a matching host pattern, forward a POST, or return to another origin", async () => {
    await start();
    const wrong = new Request("https://preview.other.test/", {
      headers: { "x-forwarded-host": new URL(preview).host },
    });
    expect((await service.authorizePreview(wrong))?.status).toBe(403);
    expect(
      (await service.authorizePreview(new Request(preview, { method: "POST" })))
        ?.status,
    ).toBe(401);
    const initial = await service.authorizePreview(
      request(`${preview}//other.test/path`),
    );
    const { cookie } = await service.createAuthSession();
    const callback = redirect(
      await service.handleRequest(request(redirect(initial), cookie)),
    );
    const accepted = await service.authorizePreview(
      request(callback, cookieOf(initial)),
    );
    expect(redirect(accepted)).toBe("/");
    expect(
      (
        await service.authorizePreview(
          request("https://preview.other.test/", cookieOf(accepted)),
        )
      )?.status,
    ).toBe(403);
  });

  it.each(["public", "trusted"] as const)(
    "keeps the draft build from an active %s account",
    async (role) => {
      await start();
      await service.createAuthSession();
      const member = await service.createUser({
        displayName: "Member",
        role,
        status: "active",
      });
      const { cookie } = await service.createAuthSession(member.userId, {
        secure: true,
      });
      const initial = await service.authorizePreview(request(preview + draft));
      const answer = await service.handleRequest(
        request(redirect(initial), cookie),
      );
      expect(answer.headers.get("location")).toBeNull();
      expect(answer.status).toBe(403);
      expect(answer.headers.get("x-frame-options")).toBe("DENY");
      expect(answer.headers.get("referrer-policy")).toBe("no-referrer");
      expect(answer.headers.get("content-security-policy")).toContain(
        "frame-ancestors 'none'",
      );
      const page = await answer.text();
      expect(page).toContain("The preview is for admins");
      expect(
        redirect(
          await service.authorizePreview(
            request(preview + draft, cookieOf(initial)),
          ),
        ),
      ).toStartWith(`${site}/auth/preview?`);

      // Switching accounts returns to this approval, now signed out.
      const action = /action="([^"]+)"/.exec(page)?.[1]?.replace(/&amp;/g, "&");
      expect(action).toStartWith("/logout?return_to=");
      const signedOut = await service.handleRequest(
        logout(`${site}${action}`, cookie),
      );
      expect(signedOut.status).toBe(302);
      const back = signedOut.headers.get("location") ?? "";
      expect(`${site}${back}`).toBe(redirect(initial));
      expect(
        redirect(await service.handleRequest(request(`${site}${back}`))),
      ).toStartWith("/login?");
    },
  );

  it("stops serving an admin who is demoted while holding the preview", async () => {
    await start();
    await service.createAuthSession();
    const second = await service.createUser({
      displayName: "Second admin",
      role: "admin",
      status: "active",
    });
    const { cookie } = await service.createAuthSession(second.userId);
    const initial = await service.authorizePreview(request(preview + draft));
    const callback = redirect(
      await service.handleRequest(request(redirect(initial), cookie)),
    );
    const grant = cookieOf(
      await service.authorizePreview(request(callback, cookieOf(initial))),
    );
    expect(
      await service.authorizePreview(request(preview + draft, grant)),
    ).toBeNull();
    await service.updateUserRole(second.userId, "trusted");
    expect(
      redirect(await service.authorizePreview(request(preview + draft, grant))),
    ).toStartWith(`${site}/auth/preview?`);
  });

  it("refuses suspended accounts and a session revoked before code redemption", async () => {
    await start();
    const { cookie } = await service.createAuthSession();
    const suspended = await service.createUser({
      displayName: "Suspended",
      role: "trusted",
      status: "suspended",
    });
    const stale = await service.createAuthSession(suspended.userId);
    const initial = await service.authorizePreview(request(preview));
    const approval = redirect(initial);
    expect(
      redirect(await service.handleRequest(request(approval, stale.cookie))),
    ).toStartWith("/login?");
    const callback = redirect(
      await service.handleRequest(request(approval, cookie)),
    );
    expect(
      (await service.handleRequest(logout(`${site}/logout`, cookie))).status,
    ).toBe(302);
    expect(
      (await service.authorizePreview(request(callback, cookieOf(initial))))
        ?.status,
    ).toBe(400);
  });

  it("uses the local listener port instead of the deploy domain for local passkeys", async () => {
    await start("http://localhost:8199");
    const initial = await service.authorizePreview(
      request("http://preview.localhost:8199/"),
    );
    expect(redirect(initial)).toStartWith(
      "http://localhost:8199/auth/preview?",
    );
    expect(initial?.headers.get("set-cookie")).not.toContain("Secure");
    const { cookie } = await service.createAuthSession(undefined, {
      secure: false,
    });
    const callback = redirect(
      await service.handleRequest(request(redirect(initial), cookie)),
    );
    expect(callback).toStartWith("http://preview.localhost:8199/");
    expect(
      redirect(
        await service.authorizePreview(request(callback, cookieOf(initial))),
      ),
    ).toBe("/");
  });
});

describe("the preview framed in Studio", () => {
  function framed(url: string, cookie = ""): Request {
    return new Request(url, {
      headers: { cookie, "sec-fetch-dest": "iframe" },
    });
  }
  function login(issuer: string, previewUrl: string): PreviewLogin {
    return new PreviewLogin({
      issuer,
      previewUrl,
      activeSession: adminSession,
      sessionAccess: async (): Promise<PreviewAccess> => "admin",
      now: (): number => 0,
    });
  }
  const local = "http://localhost:8199";
  const localPreview = "http://preview.localhost:8199";

  // To a browser localhost and preview.localhost are two sites, so in the
  // frame it neither keeps nor sends a Lax cookie.
  it("signs in locally with a cookie a cross-site frame keeps, for Studio alone", async () => {
    const auth = login(local, preview);
    const initial = await auth.authorize(framed(`${localPreview}${draft}`));
    const callback = redirect(
      await auth.approve(framed(redirect(initial)), local),
    );
    const binding = initial?.headers.get("set-cookie") ?? "";
    const accepted = await auth.authorize(
      framed(callback, binding.split(";")[0]),
    );
    expect(redirect(accepted)).toBe(draft);
    const grant = accepted?.headers.get("set-cookie") ?? "";
    for (const cookie of [binding, grant]) {
      expect(cookie).toContain("; HttpOnly");
      expect(cookie).toContain("; SameSite=None;");
      expect(cookie).toEndWith("; Secure; Partitioned");
    }
    expect(
      await auth.authorize(framed(localPreview, grant.split(";")[0])),
    ).toBeNull();
  });

  it("says what to do when the browser keeps no login in the frame", async () => {
    const auth = login(local, preview);
    const initial = await auth.authorize(framed(localPreview));
    const callback = redirect(
      await auth.approve(framed(redirect(initial)), local),
    );
    const answer = await auth.authorize(framed(callback));
    expect(answer?.status).toBe(400);
    expect(answer?.headers.has("set-cookie")).toBe(false);
    expect(await answer?.text()).toContain("Open preview");
  });

  it("keeps the Lax cookie in a local tab, and everywhere on a deployed brain", async () => {
    cookieOf(await login(local, preview).authorize(request(localPreview)));
    const deployed = await login(site, preview).authorize(framed(preview));
    expect(cookieOf(deployed)).toStartWith("__Host-");
    expect(deployed?.headers.get("set-cookie")).not.toContain("Partitioned");
  });
});

it("expires pending logins after five minutes and codes after one minute, including time in the session check", async () => {
  let now = 0;
  let delay = 0;
  const login = new PreviewLogin({
    issuer: site,
    previewUrl: preview,
    activeSession: adminSession,
    sessionAccess: async (): Promise<PreviewAccess> => {
      now += delay;
      return "admin";
    },
    now: (): number => now,
  });
  const stale = await login.authorize(request(preview));
  now += 300;
  expect((await login.approve(request(redirect(stale)), site)).status).toBe(
    400,
  );
  for (const seconds of [60, 59]) {
    const initial = await login.authorize(request(preview));
    const callback = redirect(
      await login.approve(request(redirect(initial)), site),
    );
    now += seconds;
    delay = 1;
    const expired = await login.authorize(request(callback, cookieOf(initial)));
    expect(expired?.status).toBe(400);
    expect(expired?.headers.has("set-cookie")).toBe(false);
  }
});

it("re-reads the role at code redemption and on every preview request", async () => {
  let access: PreviewAccess | undefined = "admin";
  const login = new PreviewLogin({
    issuer: site,
    previewUrl: preview,
    activeSession: adminSession,
    sessionAccess: async (): Promise<PreviewAccess | undefined> => access,
    now: (): number => 0,
  });
  const adminsOnly = async (response: Response | null): Promise<void> => {
    expect(response?.status).toBe(403);
    expect(response?.headers.has("set-cookie")).toBe(false);
    expect(response?.headers.get("x-frame-options")).toBe("DENY");
    expect(response?.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response?.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
    const page = (await response?.text()) ?? "";
    expect(page).toContain("The preview is for admins");
    expect(page).toContain(`href="${site}/"`);
    expect(page).not.toContain("/logout");
  };

  const initial = await login.authorize(request(preview + draft));
  const callback = redirect(
    await login.approve(request(redirect(initial)), site),
  );
  access = "member";
  await adminsOnly(await login.authorize(request(callback, cookieOf(initial))));

  access = "admin";
  const grantInitial = await login.authorize(request(preview + draft));
  const grantCallback = redirect(
    await login.approve(request(redirect(grantInitial)), site),
  );
  const grant = cookieOf(
    await login.authorize(request(grantCallback, cookieOf(grantInitial))),
  );
  expect(await login.authorize(request(preview + draft, grant))).toBeNull();
  access = "member";
  await adminsOnly(await login.authorize(request(preview + draft, grant)));
  access = "admin";
  expect(
    redirect(await login.authorize(request(preview + draft, grant))),
  ).toStartWith(`${site}/auth/preview?`);
});
