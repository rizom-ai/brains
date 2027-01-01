import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { USE_BEACON_SCRIPT } from "@brains/paperstage-format";
import {
  DrawAccess,
  SIGN_IN_CODE_PATH,
  SIGN_IN_PATH,
  type AccessRuntime,
} from "../src/access";
import { renderEditor } from "../src/editor";
import { NOTE_SCRIPT, pastedPage } from "../src/page";
import { scriptSrc } from "../src/scripts";
import { PASTE_FORM, pastePageRoute, type PageRuntime } from "../src";
import { editRuntime } from "../src/intake-claims";
import { useTalkAt } from "../src/intake-pages";
import { pastedPaperstageSchema, type PastedPaperstage } from "../src/paste";
import { pressed } from "./pressed";

const ORIGIN = "https://paperstage.test";
const PEER = "203.0.113.9";
const USE_SRC = scriptSrc("use.js", USE_BEACON_SCRIPT);

function signIns(): {
  access: DrawAccess;
  mails: { link: string; code: string }[];
  signedIn: string[];
} {
  const mails: { link: string; code: string }[] = [];
  const signedIn: string[] = [];
  const runtime: AccessRuntime = {
    state: createMemoryRuntimeStateNamespace(),
    origins: [ORIGIN],
    sendLink: async (_to, link, _purpose, code) => {
      mails.push({ link, code });
      return "sent";
    },
    insecurePage: (asked) => new Response(asked, { status: 403 }),
    linkPage: () => new Response("The link works"),
    changeList: async () => "unavailable",
    signedIn: async (how) => {
      signedIn.push(how);
    },
  };
  return { access: new DrawAccess(runtime), mails, signedIn };
}

const signInAsk = (email: string): Request =>
  new Request(`${ORIGIN}${SIGN_IN_PATH}`, {
    method: "POST",
    headers: {
      origin: ORIGIN,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ email }).toString(),
  });

describe("sign-ins are counted, by link and by code", () => {
  it("counts a link opened", async () => {
    const s = signIns();
    await s.access.requestSignIn(signInAsk("maker@example.com"), {
      remoteAddress: PEER,
    });
    await s.access.verify(pressed(s.mails[0]?.link ?? ""), "sign-in", {
      remoteAddress: PEER,
    });
    expect(s.signedIn).toEqual(["link"]);
  });

  it("counts a code typed, and not a link that no longer works", async () => {
    const s = signIns();
    const asked = await s.access.requestSignIn(signInAsk("maker@example.com"), {
      remoteAddress: PEER,
    });
    const pending = (asked.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    await s.access.useCode(
      new Request(`${ORIGIN}${SIGN_IN_CODE_PATH}`, {
        method: "POST",
        headers: {
          origin: ORIGIN,
          "content-type": "application/x-www-form-urlencoded",
          cookie: pending,
        },
        body: new URLSearchParams({ code: s.mails[0]?.code ?? "" }).toString(),
      }),
      { remoteAddress: PEER },
      "sign-in",
    );
    await s.access.verify(pressed(s.mails[0]?.link ?? ""), "sign-in", {
      remoteAddress: PEER,
    });
    expect(s.signedIn).toEqual(["code"]);
  });
});

const KEY = "b".repeat(64);
const pasted: PastedPaperstage = pastedPaperstageSchema.parse({
  id: `paperstage-paste-${KEY}`,
  entityType: "paperstage",
  content: "# A talk\n\n## One\n",
  contentHash: "h",
  created: "2026-12-01T00:00:00.000Z",
  updated: "2026-12-01T00:00:00.000Z",
  visibility: "restricted",
  metadata: { title: "A talk", slug: KEY, status: "draft" },
});

describe("the beacon on the talk's pages", () => {
  it("is on a pasted talk's page", () => {
    expect(
      pastedPage({
        paperstage: pasted,
        key: KEY,
        origin: ORIGIN,
        themeCSS: "",
        isNew: false,
      }),
    ).toContain(`<script src="${USE_SRC}" defer></script>`);
  });

  it("is in the editor", () => {
    expect(
      renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
        token: "t",
        draft: { markdown: "# A talk\n" },
      }),
    ).toContain(`<script src="${USE_SRC}" defer></script>`);
  });

  it("is served beside the other scripts", async () => {
    const runtime: PageRuntime = {
      entityReads: {
        getEntity: async () => null,
        listEntities: async () => [],
      },
      themeCSS: "",
      siteUrl: ORIGIN,
      localSiteUrl: undefined,
      preferLocalUrls: false,
    };
    const response = await pastePageRoute(runtime).handler(
      new Request(`${ORIGIN}${USE_SRC}`),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("javascript");
    expect(await response.text()).toBe(USE_BEACON_SCRIPT);
  });
});

describe("the talk a page shows, for its plays", () => {
  const reads = (asked: unknown[]): PageRuntime["entityReads"] => ({
    getEntity: async ({ id }): Promise<PastedPaperstage | null> =>
      id === pasted.id ? pasted : null,
    listEntities: async (request): Promise<PastedPaperstage[]> => {
      asked.push(request);
      const { metadata } = request.options?.filter ?? {};
      if (metadata?.["home"] === true) return [{ ...pasted, id: "home-talk" }];
      return metadata?.["slug"] === "a-talk"
        ? [{ ...pasted, id: "a-talk" }]
        : [];
    },
  });

  it("finds a pasted talk by its link, and a published one by its slug", async () => {
    const asked: unknown[] = [];
    const talkAt = useTalkAt({ entityReads: reads(asked) });
    expect(await talkAt(`/paperstage/${KEY}`)).toBe(pasted.id);
    expect(await talkAt(`/paperstage/${"c".repeat(64)}`)).toBeUndefined();
    expect(await talkAt("/paperstages/a-talk")).toBe("a-talk");
    expect(await talkAt("/paperstages/no-talk")).toBeUndefined();
    // Only published, public talks are found by their slug.
    expect(asked[0]).toMatchObject({
      options: {
        filter: {
          visibilityScope: "public",
          metadata: { slug: "a-talk", status: "published" },
        },
      },
    });
  });

  it("counts the homepage against the public talk marked home, not a hard-coded slug", async () => {
    const asked: unknown[] = [];
    const talkAt = useTalkAt({ entityReads: reads(asked) });
    expect(await talkAt("/")).toBe("home-talk");
    expect(asked[0]).toMatchObject({
      options: {
        filter: {
          visibilityScope: "public",
          metadata: { home: true, status: "published" },
        },
      },
    });
  });

  it("finds none at the editor's starter pages", async () => {
    const talkAt = useTalkAt({ entityReads: reads([]) });
    expect(await talkAt("/paperstage/opening/a-talk")).toBeUndefined();
    expect(await talkAt("/paperstage/mine")).toBeUndefined();
  });
});

describe("edits are counted", () => {
  it("counts a save that was written, and not one that was not", async () => {
    const counted: string[] = [];
    const written = { skipped: false };
    const edits = editRuntime(
      {
        entityReads: {
          getEntity: async () => null,
          listEntities: async () => [],
        },
        entityWrites: {
          updateEntity: async () => ({
            ...written,
            entityId: pasted.id,
            jobId: "",
          }),
          deleteEntity: async () => true,
          createEntity: async () => ({
            entityId: "x",
            jobId: "",
            skipped: false,
          }),
        },
        classRuntimeState: createMemoryRuntimeStateNamespace(),
      },
      { count: async (kind) => void counted.push(kind) },
    );
    expect(await edits.write(pasted, "h")).toBe(true);
    written.skipped = true;
    expect(await edits.write(pasted, "h")).toBe(false);
    expect(counted).toEqual(["edited"]);
  });
});

describe("keeping what this browser made, on a new talk's page", () => {
  const page = (signedIn: boolean): string =>
    pastedPage({
      paperstage: pasted,
      key: KEY,
      origin: ORIGIN,
      themeCSS: "",
      isNew: true,
      signedIn,
    });

  it("marks the page signed in only for a signed-in browser", () => {
    expect(page(true)).toContain("data-signed-in");
    expect(page(false)).not.toContain("data-signed-in");
  });

  it("asks to keep it only where the page says the browser is signed in", () => {
    expect(NOTE_SCRIPT).toMatch(
      /querySelector\("\[data-signed-in\]"\)[\s\S]*keepMade\(key\)/,
    );
  });
});
