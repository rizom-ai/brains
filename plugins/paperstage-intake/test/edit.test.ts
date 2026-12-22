import { describe, expect, it } from "bun:test";
import { formDefinitionSchema, type FormHttpHandlers } from "@brains/forms";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import {
  PASTE_FORM,
  applyClaim,
  galleryActions,
  pastePageRoute,
  paperstageClaimTarget,
  type PaperstageClaim,
} from "../src";
import { personKey } from "../src/access";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import {
  EDIT_PATH,
  MADE_PATH,
  PaperstageEditing,
  SAVE_PATH,
  SAVES_PER_HOUR,
  type EditRuntime,
} from "../src/edit";
import { editRuntime } from "../src/intake-claims";
import { pastedPaperstageSchema, type PastedPaperstage } from "../src/paste";
import {
  DAY,
  brain,
  formToken,
  handlers,
  origin,
  peer,
  submit,
  type Harness,
} from "./brain";

const OUTLINE = `---
title: Pasted with a title
stage: night
paper: kraft
---

# How a brain works

## Files

Plain text.
`;

const MAKER = "maker@example.com";
/** A browser signed in as the maker, as the session cookie names them. */
const SIGNED_IN = "ps_drawer=maker";
const OTHER = "ps_drawer=other";

interface Setup {
  harness: Harness;
  now: { value: number };
  editing: PaperstageEditing;
  paste: FormHttpHandlers;
  claim: FormHttpHandlers;
}

async function setup(): Promise<Setup> {
  const { harness, now } = await brain();
  const entities = harness.getEntityService();
  const sessions = {
    personOf: async (request: Request): Promise<string | undefined> => {
      const cookie = request.headers.get("cookie");
      if (cookie === SIGNED_IN) return personKey(MAKER);
      if (cookie === OTHER) return personKey("other@example.com");
      return undefined;
    },
    emailOf: async (request: Request): Promise<string | undefined> => {
      const cookie = request.headers.get("cookie");
      if (cookie === SIGNED_IN) return MAKER;
      if (cookie === OTHER) return "other@example.com";
      return undefined;
    },
  };
  const editing = new PaperstageEditing(
    editRuntime({
      entityReads: entities,
      entityWrites: entities,
      classRuntimeState: harness.getMockShell().getRuntimeState(),
    }),
    sessions,
    () => now.value,
  );
  return {
    harness,
    now,
    editing,
    paste: handlers(harness, now, "paste").http,
    claim: handlers(harness, now, "claim").http,
  };
}

/** Make a paperstage as a browser does: the key in its link, and the form's token it kept. */
async function make(
  s: Setup,
  markdown = OUTLINE,
): Promise<{ key: string; secret: string }> {
  const secret = await formToken(s.paste, "/write");
  const made = await s.paste.handle(
    new Request(`${origin}/write`, {
      method: "POST",
      body: new URLSearchParams({
        token: secret,
        markdown,
        website: "",
      }).toString(),
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    }),
    { remoteAddress: peer },
  );
  const key = /\/paperstage\/([a-f0-9]{64})/.exec(
    made.headers.get("location") ?? "",
  )?.[1];
  if (!key) throw new Error("No key");
  return { key, secret };
}

async function claimIt(
  s: Setup,
  key: string,
  email = MAKER,
  gallery = false,
): Promise<void> {
  await submit(s.claim, "/paperstage/claim", {
    link: `${origin}/paperstage/${key}`,
    email,
    ...(gallery && { gallery: "show" }),
  });
}

const post = (
  path: string,
  body: unknown,
  { cookie, from = origin }: { cookie?: string; from?: string } = {},
): Request =>
  new Request(`${origin}${path}`, {
    method: "POST",
    headers: {
      origin: from,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });

const loaded = z.object({ markdown: z.string(), version: z.string() });

async function load(
  s: Setup,
  body: unknown,
  options: { cookie?: string } = {},
): Promise<Response> {
  return s.editing.load(post(EDIT_PATH, body, options), {
    remoteAddress: peer,
  });
}

async function keepMade(
  s: Setup,
  secrets: string[],
  cookie?: string,
): Promise<Response> {
  return s.editing.keepMade(
    post(MADE_PATH, { secrets }, cookie ? { cookie } : {}),
    { remoteAddress: peer },
  );
}

async function claims(
  s: Setup,
): Promise<{ content: string; metadata: Record<string, unknown> }[]> {
  return s.harness.getEntityService().listEntities({
    entityType: "paperstage-claim",
    options: { filter: { visibilityScope: "restricted" } },
  });
}

function storedPaste(
  s: Setup,
  key: string,
): ReturnType<ReturnType<Harness["getEntityService"]>["getEntity"]> {
  return s.harness.getEntityService().getEntity({
    entityType: "paperstage",
    id: `paperstage-paste-${key}`,
    visibilityScope: "restricted",
  });
}

async function save(
  s: Setup,
  body: unknown,
  options: { cookie?: string; from?: string; peer?: string } = {},
): Promise<Response> {
  return s.editing.save(post(SAVE_PATH, body, options), {
    remoteAddress: options.peer ?? peer,
  });
}

function pageRoute(s: Setup): ReturnType<typeof pastePageRoute> {
  return pastePageRoute(
    {
      entityReads: s.harness.getEntityService(),
      themeCSS: "",
      siteUrl: origin,
      localSiteUrl: undefined,
      preferLocalUrls: false,
    },
    { editing: s.editing },
  );
}

async function open(
  s: Setup,
  path: string,
  cookie?: string,
): Promise<Response> {
  return pageRoute(s).handler(
    new Request(`${origin}${path}`, cookie ? { headers: { cookie } } : {}),
  );
}

describe("editing a paperstage in the browser that made it", () => {
  it("loads its outline, with its title, stage and paper", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const response = await load(s, { key, secret });
    expect(response.status).toBe(200);
    const body = loaded.parse(await response.json());
    expect(body.markdown).toContain("title: Pasted with a title");
    expect(body.markdown).toContain("stage: night");
    expect(body.markdown).toContain("paper: kraft");
    expect(body.markdown).toContain("## Files");
    expect(body.version).toMatch(/^[a-f0-9]{16,}$/);
  });

  it("leaves out a title its first heading already gives", async () => {
    const s = await setup();
    const { key, secret } = await make(s, "# Just a heading\n\n## One\n");
    const body = loaded.parse(await (await load(s, { key, secret })).json());
    expect(body.markdown).toBe("# Just a heading\n\n## One\n");
  });

  it("saves over the same link, and the link shows the newest version", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    const saved = await save(s, {
      key,
      secret,
      version,
      markdown: "---\ntitle: Renamed\npaper: kraft\n---\n\n# X\n\n## Fresh\n",
    });
    expect(saved.status).toBe(200);
    const html = await (await open(s, `/paperstage/${key}`)).text();
    expect(html).toContain("Fresh");
    expect(html).toContain("<title>Renamed · Paperstage</title>");
    const stored = await s.harness.getEntityService().getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "restricted",
    });
    expect(stored?.metadata["stage"]).toBeUndefined();
    expect(stored?.metadata["paper"]).toBe("kraft");
    // An edit keeps its time: an unclaimed paperstage still expires.
    expect(stored?.metadata["expiresAt"]).toBeDefined();
    expect(stored?.visibility).toBe("restricted");
  });

  it("refuses a save that started from an older version", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    expect(
      (await save(s, { key, secret, version, markdown: "# A\n\n## First\n" }))
        .status,
    ).toBe(200);
    const late = await save(s, {
      key,
      secret,
      version,
      markdown: "# B\n\n## Second\n",
    });
    expect(late.status).toBe(409);
    expect(await late.json()).toEqual({ error: "changed" });
    const html = await (await open(s, `/paperstage/${key}`)).text();
    expect(html).toContain("First");
    expect(html).not.toContain("Second");
  });

  it("takes a save that changes nothing", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { markdown, version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    expect((await save(s, { key, secret, version, markdown })).status).toBe(
      200,
    );
  });

  it("refuses another browser, a wrong secret, and a signed-in stranger", async () => {
    const s = await setup();
    const { key } = await make(s);
    const other = await make(s, "# Other\n\n## B\n");
    for (const response of [
      await load(s, { key }),
      await load(s, { key, secret: other.secret }),
      await load(s, { key }, { cookie: SIGNED_IN }),
      await save(s, { key, version: "x", markdown: "# Mine now\n" }),
    ]) {
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "sign-in" });
    }
  });

  it("refuses an empty or over-long outline, another site, and links to nothing or to an expired paperstage", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    expect(
      (await save(s, { key, secret, version, markdown: "  " })).status,
    ).toBe(400);
    expect(
      (await save(s, { key, secret, version, markdown: "x".repeat(60_001) }))
        .status,
    ).toBe(400);
    expect(
      (
        await save(
          s,
          { key, secret, version, markdown: "# Hi\n" },
          { from: "https://evil.test" },
        )
      ).status,
    ).toBe(403);
    expect((await load(s, { key: "b".repeat(64), secret })).status).toBe(404);
    s.now.value += 31 * DAY;
    expect((await load(s, { key, secret })).status).toBe(410);
  });

  it("holds one network to its saves an hour", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { markdown, version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    const statuses: number[] = [];
    for (let i = 0; i <= SAVES_PER_HOUR; i++)
      statuses.push((await save(s, { key, secret, version, markdown })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.slice(0, -1).every((status) => status === 200)).toBe(true);
  });
});

describe("editing a claimed paperstage by its email", () => {
  it("lets the claim's email load and save it from any browser, and no one else", async () => {
    const s = await setup();
    const { key, secret } = await make(s);
    const { version } = loaded.parse(
      await (await load(s, { key, secret })).json(),
    );
    // Claiming changes no word, so a save started before it still goes.
    await claimIt(s, key);
    const mine = await load(s, { key }, { cookie: SIGNED_IN });
    expect(mine.status).toBe(200);
    expect(
      (
        await save(
          s,
          { key, version, markdown: "# Mine\n\n## From my phone\n" },
          { cookie: SIGNED_IN },
        )
      ).status,
    ).toBe(200);
    expect((await load(s, { key }, { cookie: OTHER })).status).toBe(401);
    // The browser that made it still may.
    expect((await load(s, { key, secret })).status).toBe(200);
  });
});

describe("My paperstages", () => {
  it("asks a browser that is not signed in for its email", async () => {
    const s = await setup();
    const key = "c".repeat(64);
    const page = await open(s, `/paperstage/mine?edit=${key}`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain('action="/paperstage/signin"');
    expect(html).toContain('type="email"');
    expect(html).toContain(`name="edit" value="${key}"`);
    const sent = await (await open(s, "/paperstage/mine?sent=1")).text();
    expect(sent).toContain("Check your inbox");
    expect(sent).not.toContain('name="email"');
    const expired = await (
      await open(s, "/paperstage/mine?link=expired")
    ).text();
    expect(expired).toContain("That link expired");
  });

  it("lists every paperstage claimed with the signed-in email, each with Open and Edit", async () => {
    const s = await setup();
    const first = await make(s);
    const second = await make(s, "# Second talk\n\n## B\n");
    const theirs = await make(s, "# Theirs\n\n## C\n");
    await claimIt(s, first.key);
    await claimIt(s, second.key, "MAKER@example.com");
    await claimIt(s, theirs.key, "other@example.com");
    const html = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(html).toContain("Pasted with a title");
    expect(html).toContain("Second talk");
    expect(html).not.toContain("Theirs");
    for (const key of [first.key, second.key]) {
      expect(html).toContain(`href="/paperstage/${key}"`);
      expect(html).toContain(`href="/write?edit=${key}"`);
    }
    expect(html).toContain('action="/paperstage/signout"');
  });

  it("tells a new talk's page whether the browser is signed in, so a visitor asks to keep nothing", async () => {
    const s = await setup();
    const made = await make(s);
    const page = (cookie?: string): Promise<string> =>
      open(s, `/paperstage/${made.key}?new=1`, cookie).then((r) => r.text());
    expect(await page(SIGNED_IN)).toContain("data-signed-in");
    expect(await page()).not.toContain("data-signed-in");
  });

  it("claims for the signed-in email what this browser made: kept, listed, editable anywhere, no alert", async () => {
    const s = await setup();
    const made = await make(s);
    const other = await make(s, "# Not sent\n\n## X\n");
    const before = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(before).not.toContain("Pasted with a title");

    const kept = await keepMade(s, [made.secret, "f".repeat(64)], SIGNED_IN);
    expect(kept.status).toBe(200);
    expect(await kept.json()).toEqual({
      kept: 1,
      settled: [made.key, sha256Hex("f".repeat(64))],
    });

    const after = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(after).toContain("Pasted with a title");
    expect(after).toContain(`href="/write?edit=${made.key}"`);
    expect(after).not.toContain(other.key);
    // Kept as a claim keeps it: it no longer expires.
    expect(
      (await storedPaste(s, made.key))?.metadata["expiresAt"],
    ).toBeUndefined();
    expect(
      (await storedPaste(s, other.key))?.metadata["expiresAt"],
    ).toBeDefined();
    // The same claim record a claim makes, with nothing to do and no alert.
    const [claim, ...more] = await claims(s);
    expect(more).toEqual([]);
    expect(claim?.content).toContain(`paperstage-paste-${made.key}`);
    expect(claim?.content).toContain(new Date(s.now.value).toISOString());
    expect(claim?.metadata).toMatchObject({
      status: "handled",
      notification: "none",
    });
    expect(claim?.content).toContain(MAKER);
    // Any browser signed in with that email may edit it now; no one else.
    expect(
      (await load(s, { key: made.key }, { cookie: SIGNED_IN })).status,
    ).toBe(200);
    expect((await load(s, { key: made.key }, { cookie: OTHER })).status).toBe(
      401,
    );
  });

  it("claims each once: again, or after a save, makes no second claim", async () => {
    const s = await setup();
    const made = await make(s);
    await keepMade(s, [made.secret], SIGNED_IN);
    const again = await keepMade(s, [made.secret, made.secret], SIGNED_IN);
    expect(await again.json()).toEqual({ kept: 0, settled: [made.key] });
    const opened = loaded.parse(
      await (await load(s, { key: made.key }, { cookie: SIGNED_IN })).json(),
    );
    const saved = await save(
      s,
      {
        key: made.key,
        version: opened.version,
        markdown: "# Changed\n\n## Y\n",
      },
      { cookie: SIGNED_IN },
    );
    expect(saved.status).toBe(200);
    expect(await claims(s)).toHaveLength(1);
  });

  it("leaves a paperstage claimed with another email to that email", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made.key, "other@example.com");
    const kept = await keepMade(s, [made.secret], SIGNED_IN);
    expect(await kept.json()).toEqual({ kept: 0, settled: [made.key] });
    const html = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(html).not.toContain(made.key);
    expect(await claims(s)).toHaveLength(1);
  });

  it("claims nothing for a browser that is not signed in, or from another site", async () => {
    const s = await setup();
    const { secret } = await make(s);
    expect((await keepMade(s, [secret])).status).toBe(401);
    const forged = await s.editing.keepMade(
      post(
        MADE_PATH,
        { secrets: [secret] },
        { cookie: SIGNED_IN, from: "https://elsewhere.test" },
      ),
      { remoteAddress: peer },
    );
    expect(forged.status).toBe(403);
    expect((await keepMade(s, ["nope"], SIGNED_IN)).status).toBe(400);
    expect(await claims(s)).toEqual([]);
  });

  it("sends what this browser made from My paperstages and from a new paperstage, once", async () => {
    const s = await setup();
    const html = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(html).toMatch(
      /<script src="\/paperstage\/mine\.js\?v=[a-f0-9]+" defer>/,
    );
    const signedOut = await (await open(s, "/paperstage/mine")).text();
    expect(signedOut).not.toContain("mine.js");
    for (const script of ["/paperstage/mine.js", "/paperstage/note.js"]) {
      const body = await (await open(s, script)).text();
      expect(body).toContain("paperstage-made");
      expect(body).toContain("paperstage-settled");
      expect(body).toContain(MADE_PATH);
    }
    const note = await (await open(s, "/paperstage/note.js")).text();
    expect(note).toContain('get("new") === "1"');
    // Both load on My paperstages: neither may declare what the other does.
    const mine = await (await open(s, "/paperstage/mine.js")).text();
    expect(() => new Function(`${note}\n${mine}`)).not.toThrow();
  });

  it("says when the paperstage asked for is not kept with this email", async () => {
    const s = await setup();
    const { key } = await make(s);
    const html = await (
      await open(s, `/paperstage/mine?edit=${key}`, SIGNED_IN)
    ).text();
    expect(html).toContain("isn't kept with this email");
  });
});

describe("Edit, where it shows", () => {
  it("shows Edit to the claim's email at once, and keeps it from anyone the talk is sent to", async () => {
    const s = await setup();
    const { key } = await make(s);
    await claimIt(s, key);
    const edit = `<a class="ps-paste-edit" href="/write?edit=${key}">Edit</a>`;
    const owners = await (
      await open(s, `/paperstage/${key}`, SIGNED_IN)
    ).text();
    expect(owners).toContain(
      `<aside class="ps-paste-note" data-owner-only data-signed-in>${edit}`,
    );
    const others = await (await open(s, `/paperstage/${key}`)).text();
    expect(others).toContain(
      `<aside class="ps-paste-note" data-owner-only hidden>${edit}`,
    );
  });

  it("keeps the note hidden on an unclaimed paperstage, for the browser that made it to show", async () => {
    const s = await setup();
    const { key } = await make(s);
    const html = await (await open(s, `/paperstage/${key}`)).text();
    expect(html).toContain(
      `<aside class="ps-paste-note" data-owner-only hidden>`,
    );
    expect(html).toContain(
      `<a class="ps-paste-edit" href="/write?edit=${key}">Edit</a>`,
    );
    const note = await (await open(s, "/paperstage/note.js")).text();
    expect(note).toContain("paperstage-made");
    expect(note).toContain("crypto.subtle");
  });

  it("opens the editor on the paperstage, saving instead of making", () => {
    const key = "d".repeat(64);
    const draft = PASTE_FORM.prefill?.(new URL(`${origin}/write?edit=${key}`));
    expect(draft).toEqual({ edit: key });
    expect(PASTE_FORM.prefill?.(new URL(`${origin}/write?edit=nope`))).toEqual(
      {},
    );
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      {
        token: "t",
        draft: { edit: key },
      },
    );
    expect(html).toContain(`data-edit="${key}"`);
    expect(html).not.toContain("data-starter ");
    expect(html).toContain(">Save</button>");
    // The script loads it, saves with the version it started from, keeps
    // the token it made a paperstage with, and sends a stranger to sign in.
    expect(EDITOR_SCRIPT).toContain('"/paperstage/edit"');
    expect(EDITOR_SCRIPT).toContain('"/paperstage/save"');
    expect(EDITOR_SCRIPT).toContain("paperstage-made");
    expect(EDITOR_SCRIPT).toContain("changed elsewhere");
    expect(EDITOR_SCRIPT).toContain("/paperstage/mine?edit=");
  });
});

describe("editing a paperstage shown in the gallery", () => {
  const entities = (s: Setup): ReturnType<Harness["getEntityService"]> =>
    s.harness.getEntityService();
  const gallery = (s: Setup): ReturnType<typeof galleryActions> =>
    galleryActions({ entityReads: entities(s), entityWrites: entities(s) });

  async function onlyClaim(s: Setup): Promise<PaperstageClaim> {
    const claims = await entities(s).listEntities({
      entityType: "paperstage-claim",
      options: { filter: { visibilityScope: "restricted" } },
    });
    const parsed = paperstageClaimTarget.schema.safeParse(claims[0]);
    if (claims.length !== 1 || !parsed.success) throw new Error("No claim");
    return parsed.data;
  }

  const stored = (
    s: Setup,
    key: string,
  ): ReturnType<ReturnType<Harness["getEntityService"]>["getEntity"]> =>
    entities(s).getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "restricted",
    });

  /** Made, claimed with the gallery box ticked, and approved by the owner. */
  async function shown(s: Setup): Promise<{ key: string; secret: string }> {
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    expect(await gallery(s).take(await onlyClaim(s), "show-in-gallery")).toBe(
      true,
    );
    expect((await stored(s, made.key))?.visibility).toBe("public");
    return made;
  }

  async function edit(
    s: Setup,
    made: { key: string; secret: string },
    markdown: string,
  ): Promise<Response> {
    const { version } = loaded.parse(await (await load(s, made)).json());
    return save(s, { ...made, version, markdown });
  }

  /** Made, and shown by the owner in Studio without any claim. */
  async function shownUnclaimed(
    s: Setup,
  ): Promise<{ key: string; secret: string }> {
    const made = await make(s);
    const paperstage = await stored(s, made.key);
    if (!paperstage) throw new Error("No paperstage");
    await entities(s).updateEntity({
      entity: {
        ...paperstage,
        visibility: "public",
        metadata: {
          ...paperstage.metadata,
          slug: "a-talk",
          status: "published",
        },
      },
    });
    return made;
  }

  it("puts a to-do in the Inbox for a gallery paperstage no one claimed", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    const saved = await edit(s, made, "# Swapped\n\n## Something else\n");
    expect(await saved.json()).toEqual({ saved: 1, review: true });
    expect((await stored(s, made.key))?.visibility).toBe("restricted");

    const review = await onlyClaim(s);
    expect(review.metadata.status).toBe("new");
    expect(review.metadata.notification).toBe("none");
    expect(paperstageClaimTarget.inbox.item(review)?.summary).toBe(
      "A paperstage in the gallery was edited and needs review again.",
    );
    expect(paperstageClaimTarget.inbox.detail(review)).toContain(
      "Email: none, not claimed",
    );
    expect(paperstageClaimTarget.inbox.detail(review)).toContain(
      `/paperstage/${made.key}`,
    );
    expect(await gallery(s).take(review, "show-in-gallery")).toBe(true);
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);

    // Edited again: the same to-do opens again, not a second one.
    await edit(s, made, "# Swapped twice\n\n## Again\n");
    expect((await onlyClaim(s)).metadata.status).toBe("new");
  });

  it("does not let the review to-do keep a paperstage or list it as anyone's", async () => {
    const s = await setup();
    const made = await shownUnclaimed(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");
    const review = await onlyClaim(s);
    const runtime = { entityReads: entities(s), entityWrites: entities(s) };
    expect(await applyClaim(runtime, review.id)).toBe(false);
    expect((await stored(s, made.key))?.metadata["expiresAt"]).toBeDefined();
    const html = await (await open(s, "/paperstage/mine", SIGNED_IN)).text();
    expect(html).not.toContain(`href="/paperstage/${made.key}"`);
    // Edit stays the making browser's: the to-do is no claim.
    expect(await (await open(s, `/paperstage/${made.key}`)).text()).toContain(
      "data-owner-only hidden",
    );
  });

  it("takes it out of the gallery for review again, and the link shows the new version", async () => {
    const s = await setup();
    const made = await shown(s);
    const saved = await edit(s, made, "# Swapped\n\n## Something else\n");
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ saved: 1, review: true });

    const after = await stored(s, made.key);
    expect(after?.visibility).toBe("restricted");
    expect(after?.metadata["status"]).toBe("draft");
    expect(after?.metadata["slug"]).toBe("pasted");
    expect(after?.metadata["publishedAt"]).toBeUndefined();
    // Kept: the claim's keeping stands.
    expect(after?.metadata["expiresAt"]).toBeUndefined();
    const inGallery = await entities(s).listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(inGallery).toHaveLength(0);

    const html = await (await open(s, `/paperstage/${made.key}`)).text();
    expect(html).toContain("Something else");
  });

  it("puts a to-do in the Inbox, and approving it shows the new version again", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");

    const claim = await onlyClaim(s);
    expect(paperstageClaimTarget.handled(claim)).toBe(false);
    expect(claim.metadata.status).toBe("new");
    expect(paperstageClaimTarget.inbox.item(claim)?.summary).toBe(
      "A paperstage in the gallery was edited and needs review again.",
    );
    expect(paperstageClaimTarget.inbox.detail(claim)).toContain(
      "Gallery: edited, review again",
    );
    expect((await gallery(s).offered([claim])).get(claim.id)).toEqual([
      { id: "show-in-gallery", label: "Show in the gallery" },
    ]);

    expect(await gallery(s).take(claim, "show-in-gallery")).toBe(true);
    const back = await entities(s).listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(back).toHaveLength(1);
    expect(back[0]?.content).toContain("Something else");
    expect(back[0]?.metadata["slug"]).toBe("swapped");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);
  });

  it("tells the maker it is back in the gallery once looked at again", async () => {
    const s = await setup();
    const made = await shown(s);
    await edit(s, made, "# Swapped\n\n## Something else\n");
    const html = await (
      await open(s, `/paperstage/${made.key}?review=1`)
    ).text();
    expect(html).toContain(
      "Saved. It's back in the gallery once it's been looked at again.",
    );
    // Not on a plain visit, nor once it is shown again.
    expect(
      await (await open(s, `/paperstage/${made.key}`)).text(),
    ).not.toContain("looked at again");
    await gallery(s).take(await onlyClaim(s), "show-in-gallery");
    expect(
      await (await open(s, `/paperstage/${made.key}?review=1`)).text(),
    ).not.toContain("looked at again");
    expect(EDITOR_SCRIPT).toContain("?review=1");
  });

  it("leaves the gallery alone on a save that changes nothing", async () => {
    const s = await setup();
    const made = await shown(s);
    const { markdown, version } = loaded.parse(
      await (await load(s, made)).json(),
    );
    const saved = await save(s, { ...made, version, markdown });
    expect(await saved.json()).toEqual({ saved: 1 });
    expect((await stored(s, made.key))?.visibility).toBe("public");
    expect(paperstageClaimTarget.handled(await onlyClaim(s))).toBe(true);
  });

  it("changes nothing else for a paperstage not in the gallery", async () => {
    const s = await setup();
    const made = await make(s);
    await claimIt(s, made.key, MAKER, true);
    const saved = await edit(s, made, "# Waiting\n\n## Still waiting\n");
    expect(await saved.json()).toEqual({ saved: 1 });
    const claim = await onlyClaim(s);
    expect(paperstageClaimTarget.inbox.item(claim)?.summary).toContain(
      "asks to show it in the gallery",
    );
    expect((await stored(s, made.key))?.visibility).toBe("restricted");
  });
});

describe("making a paperstage in the editor", () => {
  it("asks for the form's token at Make, then sends the form with it", () => {
    expect(EDITOR_SCRIPT).toContain('fetch("/write/token", { method: "POST"');
    expect(EDITOR_SCRIPT).toContain("form.requestSubmit(");
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});

describe("a paperstage whose body opens with a `---` block", () => {
  const secret = "a".repeat(64);
  const key = sha256Hex(secret);
  const id = `paperstage-paste-${key}`;

  /** The editing routes over one stored paperstage, as the store hands its body back. */
  async function editingOf(content: string): Promise<{
    editing: PaperstageEditing;
    stored: () => PastedPaperstage;
  }> {
    const { harness, now } = await brain();
    let stored = pastedPaperstageSchema.parse({
      id,
      entityType: "paperstage",
      content,
      contentHash: sha256Hex(content),
      created: new Date(now.value).toISOString(),
      updated: new Date(now.value).toISOString(),
      visibility: "restricted",
      metadata: { title: "Heading", slug: "pasted", status: "draft" },
    });
    const runtime: EditRuntime = {
      read: async (wanted) => (wanted === id ? stored : null),
      write: async (next, expectedContentHash) => {
        if (expectedContentHash !== stored.contentHash) return false;
        stored = { ...next, contentHash: sha256Hex(next.content) };
        return true;
      },
      reviewAgain: async () => {},
      claimedBy: async () => [],
      claimantsOf: async () => [],
      keep: async () => {},
      state: harness.getMockShell().getRuntimeState(),
    };
    const sessions = {
      personOf: async (): Promise<string | undefined> => undefined,
      emailOf: async (): Promise<string | undefined> => undefined,
    };
    return {
      editing: new PaperstageEditing(runtime, sessions, () => now.value),
      stored: () => stored,
    };
  }

  // A body is text, whatever it opens with: the editor holds it under a
  // header that states nothing, so a save never reads its opening block as
  // the header and drops it.
  for (const [name, body] of Object.entries({
    "a block of fields": "---\nkey: value\n---\n\n# Heading\n\n## One",
    "a block naming a title and a stage":
      "---\ntitle: Not mine\nstage: night\n---\n\n# Heading\n\n## One",
    "a rule, with a later rule and no YAML between":
      "---\n\nKey: value\nthen a line of prose\n\n- [a link](https://example.com)\n\n---\n\n# Heading\n\n## One",
    "a block labeled js": "---js\nfoo\n---\n\n# Heading\n\n## One",
    "an empty block": "---\n---\n\n# Heading\n\n## One",
  })) {
    it(`keeps ${name} through a save`, async () => {
      const { editing, stored } = await editingOf(body);
      const { markdown, version } = loaded.parse(
        await (
          await editing.load(post(EDIT_PATH, { key, secret }), {
            remoteAddress: peer,
          })
        ).json(),
      );
      const saved = await editing.save(
        post(SAVE_PATH, { key, secret, version, markdown }),
        { remoteAddress: peer },
      );
      expect(saved.status).toBe(200);
      expect(stored().content).toBe(body);
      expect(stored().metadata.title).toBe("Heading");
      expect(stored().metadata.stage).toBeUndefined();
    });
  }
});
