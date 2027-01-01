import { describe, expect, it } from "bun:test";
import { PAGE_HEADERS, linkPage } from "../src/page";
import { pressed } from "./pressed";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { pastePageRoute } from "../src";
import {
  ACCESS_PATH,
  DRAW_CODE_PATH,
  DrawAccess,
  SIGN_IN_PATH,
  type LinkPurpose,
  type ListChange,
} from "../src/access";

const ORIGIN = "https://paperstage.test";
const VISITOR = { remoteAddress: "203.0.113.9" };

interface Mailed {
  /** Opens an address, as a browser or a mail scanner does. */
  open(link: string): Promise<Response>;
  access: DrawAccess;
  link: string;
  code: string;
  /** The cookie that lets the browser that asked use the code. */
  pending: string;
  changes: ListChange[];
  signedIn: string[];
}

/** A brain that mailed somebody a link for this. */
async function mailed(purpose: LinkPurpose): Promise<Mailed> {
  const changes: ListChange[] = [];
  const signedIn: string[] = [];
  const mail = { link: "", code: "" };
  const access = new DrawAccess({
    state: createMemoryRuntimeStateNamespace(),
    origins: [ORIGIN],
    sendLink: async (_email, link, _purpose, code): Promise<"sent"> => {
      Object.assign(mail, { link, code });
      return "sent";
    },
    insecurePage: (asked): Response => new Response(asked, { status: 403 }),
    linkPage: (purpose, path, token): Response =>
      linkPage({ themeCSS: "", purpose, path, token }),
    changeList: async (change): Promise<"done"> => {
      changes.push(change);
      return "done";
    },
    signedIn: async (how): Promise<void> => {
      signedIn.push(how);
    },
  });
  const email = "reader@example.com";
  const asked = await (purpose === "draw"
    ? access.requestLink(
        new Request(`${ORIGIN}${ACCESS_PATH}`, {
          method: "POST",
          headers: { origin: ORIGIN, "content-type": "application/json" },
          body: JSON.stringify({ email, news: true }),
        }),
        VISITOR,
      )
    : access.requestSignIn(
        new Request(`${ORIGIN}${SIGN_IN_PATH}`, {
          method: "POST",
          headers: { origin: ORIGIN },
          body: new URLSearchParams({ email }),
        }),
        VISITOR,
      ));
  const route = pastePageRoute(
    {
      entityReads: {
        getEntity: async () => null,
        listEntities: async () => [],
      },
      themeCSS: "",
      siteUrl: ORIGIN,
      localSiteUrl: undefined,
      preferLocalUrls: false,
    },
    { access },
  );
  return {
    ...mail,
    access,
    changes,
    signedIn,
    pending: (asked.headers.get("set-cookie") ?? "").split(";")[0] ?? "",
    open: async (link) => route.handler(new Request(link), VISITOR),
  };
}

describe.each(["draw", "sign-in"] as const)(
  "a mailed link to %s",
  (purpose) => {
    it("is not used by opening it, as a mail scanner does: nobody is signed in, and no newsletter chosen", async () => {
      const s = await mailed(purpose);
      const opened = await s.open(s.link);

      expect(opened.status).toBe(200);
      expect(opened.headers.get("set-cookie")).toBeNull();
      expect(s.changes).toEqual([]);
      expect(s.signedIn).toEqual([]);
    });

    it("is used by its page's button, once", async () => {
      const s = await mailed(purpose);
      const page = await (await s.open(s.link)).text();
      const { pathname, searchParams } = new URL(s.link);
      expect(page).toContain(`<form method="post" action="${pathname}">`);
      expect(page).toContain(
        `<input type="hidden" name="t" value="${searchParams.get("t")}">`,
      );

      const press = (): Promise<Response> =>
        s.access.verify(pressed(s.link), purpose, VISITOR);
      const used = await press();
      expect(used.status).toBe(303);
      expect(used.headers.get("set-cookie")).toMatch(/^__Host-ps_drawer=/);
      expect(s.signedIn).toEqual(["link"]);
      expect(s.changes).toHaveLength(purpose === "draw" ? 1 : 0);

      expect((await press()).headers.get("set-cookie")).toBeNull();
      // Opened again, it says so, as it did before it had a page.
      const again = await s.open(s.link);
      expect(again.status).toBe(303);
      expect(again.headers.get("location")).toEndWith("=expired");
    });

    it("is not used from another site's page", async () => {
      const s = await mailed(purpose);
      const refused = await s.access.verify(
        pressed(s.link, { origin: "https://elsewhere.test" }),
        purpose,
        VISITOR,
      );
      expect(refused.status).toBe(403);
      expect(s.signedIn).toEqual([]);
    });

    it("is told to nobody by its page: no cache, and not the analytics", async () => {
      const s = await mailed(purpose);
      const { headers } = await s.open(s.link);
      expect(headers.get("cache-control")).toBe("no-store");
      expect(headers.get("referrer-policy")).toBe("same-origin");
      const policy = headers.get("content-security-policy") ?? "";
      expect(PAGE_HEADERS["Content-Security-Policy"]).toContain("cloudflare");
      expect(policy).not.toContain("cloudflare");
      expect(policy).toContain("script-src 'self';");
      expect(policy).toContain("connect-src 'self';");
    });
  },
);

describe("the code in the mail", () => {
  it("still works once something else opened the link", async () => {
    const s = await mailed("draw");
    await s.open(s.link);

    const used = await s.access.useCode(
      new Request(`${ORIGIN}${DRAW_CODE_PATH}`, {
        method: "POST",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          cookie: s.pending,
        },
        body: JSON.stringify({ code: s.code }),
      }),
      VISITOR,
      "draw",
    );
    expect(used.status).toBe(200);
    expect(s.signedIn).toEqual(["code"]);
  });
});
