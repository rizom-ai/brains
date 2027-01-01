import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { WebRouteTransportContext } from "@brains/sdk/internal/interface-runtime";
import {
  ACCESS_PATH,
  DRAW_CODE_PATH,
  DrawAccess,
  SIGN_IN_CODE_PATH,
  SIGN_IN_PATH,
  SIGN_IN_VERIFY_PATH,
  VERIFY_PATH,
  type AccessRuntime,
} from "../src/access";
import { DRAWING_LOGIC, DRAW_FIELDS } from "../src/editor-drawing";
import { PaperstageEditing } from "../src/edit";
import { pastePageRoute } from "../src";
import { editRuntime } from "../src/intake-claims";
import { insecurePage, linkPage } from "../src/page";
import { pressed } from "./pressed";
import { brain } from "./brain";

const SITE = "https://paperstage.test";
const LAN = "http://192.168.1.20:8080";
const VISITOR = { remoteAddress: "192.168.1.31" };

/** A brain that would mail a link to anywhere it is asked at. */
function setup(): {
  access: DrawAccess;
  mails: { link: string; code: string }[];
} {
  const mails: { link: string; code: string }[] = [];
  const runtime: AccessRuntime = {
    state: createMemoryRuntimeStateNamespace(),
    origins: [SITE, LAN],
    sendLink: async (_to, link, _purpose, code) => {
      mails.push({ link, code });
      return "sent";
    },
    changeList: async () => "unavailable",
    insecurePage: (asked) =>
      insecurePage({ themeCSS: "", asked, secure: SITE }),
    linkPage: (purpose, path, token) =>
      linkPage({ themeCSS: "", purpose, path, token }),
  };
  return { access: new DrawAccess(runtime), mails };
}

const post = (
  url: string,
  body: URLSearchParams | Record<string, unknown>,
  headers: Record<string, string> = {},
): Request =>
  new Request(url, {
    method: "POST",
    headers: {
      origin: new URL(url).origin,
      "content-type":
        body instanceof URLSearchParams
          ? "application/x-www-form-urlencoded"
          : "application/json",
      ...headers,
    },
    body:
      body instanceof URLSearchParams ? body.toString() : JSON.stringify(body),
  });

const signIn = (
  s: ReturnType<typeof setup>,
  at: string,
  headers: Record<string, string> = {},
  transport: WebRouteTransportContext = VISITOR,
): Promise<Response> =>
  s.access.requestSignIn(
    post(
      `${at}${SIGN_IN_PATH}`,
      new URLSearchParams({ email: "maker@example.com" }),
      headers,
    ),
    transport,
  );

/** The page that says why, and what to set up. */
async function expectRefused(response: Response): Promise<void> {
  expect(response.status).toBe(403);
  expect(response.headers.get("content-type")).toContain("text/html");
  expect(response.headers.get("set-cookie")).toBeNull();
  const html = await response.text();
  expect(html).toContain("needs a secure address");
  expect(html).toContain(LAN);
  expect(html).toContain("<code>domain</code>");
  expect(html).toContain("https");
}

describe("signing in over plain http, away from this machine", () => {
  it("mails nothing and says why, on a page", async () => {
    const s = setup();
    await expectRefused(await signIn(s, LAN));
    expect(s.mails).toEqual([]);
  });

  it("shows that page instead of the form that asks for the email", async () => {
    const s = setup();
    const { harness } = await brain();
    const entities = harness.getEntityService();
    const mine = pastePageRoute(
      {
        entityReads: entities,
        themeCSS: "",
        siteUrl: SITE,
        localSiteUrl: undefined,
        preferLocalUrls: false,
      },
      {
        access: s.access,
        editing: new PaperstageEditing(
          editRuntime({
            entityReads: entities,
            entityWrites: entities,
            classRuntimeState: harness.getMockShell().getRuntimeState(),
          }),
          s.access,
        ),
      },
    );
    const open = (at: string): Response | Promise<Response> =>
      mine.handler(new Request(`${at}/paperstage/mine`), VISITOR);
    await expectRefused(await open(LAN));
    for (const at of [SITE, "http://localhost:8080"])
      expect(await (await open(at)).text()).toContain('type="email"');
    await harness.reset();
  });

  it("takes no code, and leaves it good at the secure address", async () => {
    const s = setup();
    const asked = await signIn(s, SITE);
    const cookie = asked.headers.get("set-cookie")?.split(";")[0] ?? "";
    const code = s.mails[0]?.code ?? "";
    await expectRefused(
      await s.access.useCode(
        post(`${LAN}${SIGN_IN_CODE_PATH}`, new URLSearchParams({ code }), {
          cookie,
        }),
        VISITOR,
        "sign-in",
      ),
    );
    const used = await s.access.useCode(
      post(`${SITE}${SIGN_IN_CODE_PATH}`, new URLSearchParams({ code }), {
        cookie,
      }),
      VISITOR,
      "sign-in",
    );
    expect(used.headers.get("location")).toBe("/paperstage/mine");
  });

  it.each([
    [SIGN_IN_VERIFY_PATH, "sign-in"],
    [VERIFY_PATH, "draw"],
  ] as const)(
    "takes no link at %s, and leaves it good at the secure address",
    async (path, purpose) => {
      const s = setup();
      await (purpose === "sign-in"
        ? signIn(s, SITE)
        : s.access.requestLink(
            post(`${SITE}${ACCESS_PATH}`, {
              email: "maker@example.com",
              news: false,
            }),
            VISITOR,
          ));
      const link = s.mails[0]?.link ?? "";
      expect(new URL(link).pathname).toBe(path);
      const plain = link.replace(SITE, LAN);
      await expectRefused(
        await s.access.openLink(new Request(plain), purpose, VISITOR),
      );
      await expectRefused(
        await s.access.verify(pressed(plain), purpose, VISITOR),
      );
      const used = await s.access.verify(pressed(link), purpose, VISITOR);
      expect(used.headers.get("set-cookie")).toMatch(/^__Host-ps_drawer=/);
    },
  );

  it("tells the editor, which asks for the email to draw, the same", async () => {
    const s = setup();
    const asked = await s.access.requestLink(
      post(`${LAN}${ACCESS_PATH}`, { email: "maker@example.com", news: true }),
      VISITOR,
    );
    const code = await s.access.useCode(
      post(`${LAN}${DRAW_CODE_PATH}`, { code: "123456" }),
      VISITOR,
      "draw",
    );
    for (const refused of [asked, code]) {
      expect(refused.status).toBe(403);
      expect(await refused.json()).toEqual({ error: "insecure" });
    }
    expect(s.mails).toEqual([]);
    expect(DRAW_FIELDS).toMatch(/insecure: "[^"]*https[^"]*domain/);
    expect(DRAWING_LOGIC).toContain(
      "CODE_SAYS[answer.error] ?? ACCESS_SAYS[answer.error] ?? ACCESS_SAYS.failed",
    );
  });
});

describe("signing in where the address is secure", () => {
  it("works behind the brain's proxy, which forwards https as http", async () => {
    const s = setup();
    const asked = await signIn(
      s,
      SITE.replace("https", "http"),
      { origin: SITE, "x-forwarded-proto": "https" },
      { remoteAddress: "10.0.0.2", visitorAddress: "203.0.113.9" },
    );
    expect(asked.headers.get("location")).toBe("/paperstage/mine?sent=1");
    expect(asked.headers.get("set-cookie")).toMatch(/^__Host-ps_pending=/);
  });

  it("is not made secure by a visitor who only says so", async () => {
    const s = setup();
    const link = `${LAN}${SIGN_IN_VERIFY_PATH}?t=x`;
    await expectRefused(
      await s.access.openLink(
        new Request(link, { headers: { "x-forwarded-proto": "https" } }),
        "sign-in",
        { remoteAddress: "203.0.113.9" },
      ),
    );
  });
});

describe("the page that refuses", () => {
  it("escapes the address it was opened at", async () => {
    const html = await insecurePage({
      themeCSS: "",
      asked: "http://<script>",
      secure: undefined,
    }).text();
    expect(html).toContain("http://&lt;script&gt;");
    expect(html).not.toContain("http://<script>");
    expect(html).not.toContain(SITE);
  });

  it("leads to the secure address where the brain has one", async () => {
    const page = insecurePage({ themeCSS: "", asked: LAN, secure: SITE });
    expect(await page.text()).toContain(`href="${SITE}/paperstage/mine"`);
  });
});
