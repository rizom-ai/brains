import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import {
  PHONE_QUERY,
  paperstageSetMetadataSchema,
} from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { defineEntity, defineEntityPackage } from "@brains/sdk/entities";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  PASTE_FORM,
  galleryActions,
  paperstageClaimTarget,
  pastePageRoute,
  removeExpired,
} from "../src";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import type { PaperstageClaim } from "../src/claim";
import {
  DAY,
  brain,
  formToken,
  handlers,
  origin,
  peer,
  start,
  submit,
  type Harness,
} from "./brain";

const OUTLINE = `---
title: Pasted with a title
stage: night
paper: kraft
---

# How a brain works

What you know.

## Files

<!-- .actor: src="https://tracker.example/pixel.png" -->
<!-- .actor: src="landscape-pines" alt="A stand of pines" place="bottom-left" -->

Plain text. <script>alert("x")</script>

### Underneath

Markdown.
`;

function pageRoute(harness: Harness): ReturnType<typeof pastePageRoute> {
  return pastePageRoute({
    entityReads: harness.getEntityService(),
    themeCSS: ":root { --color-brand: #c45a08; }",
    siteUrl: origin,
    localSiteUrl: undefined,
    preferLocalUrls: false,
  });
}

async function open(harness: Harness, path: string): Promise<Response> {
  return pageRoute(harness).handler(new Request(`${origin}${path}`));
}

describe("pasting a paperstage", () => {
  it("titles the editor's page with what it does and the brand", () => {
    expect(formDefinitionSchema.parse(PASTE_FORM.definition).pageTitle).toBe(
      "Write a talk — Paperstage",
    );
  });

  it("is written at /write; the old address leads there, keeping what it asked", async () => {
    const { harness } = await brain();
    const moved = await open(harness, "/paperstage/new?edit=abc");
    expect(moved.status).toBe(301);
    expect(moved.headers.get("Location")).toBe("/write?edit=abc");
  });

  it("serves the scene workshop with versioned scripts and only its packaged drawings", async () => {
    const { harness } = await brain();
    const page = await open(harness, "/paperstage/workshop");
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Scene workshop");
    for (const name of ["paperstage", "workshop"]) {
      const path = new RegExp(`/paperstage/${name}\\.js\\?v=[a-f0-9]{12}`).exec(
        html,
      )?.[0];
      if (!path) throw new Error(`Missing ${name} script`);
      const script = await open(harness, path);
      expect(script.headers.get("cache-control")).toContain("immutable");
    }
    const art = await open(harness, "/paperstage/art/sightlines.svg");
    expect(art.headers.get("content-type")).toBe("image/svg+xml");
    expect(await art.text()).toContain("<svg");
    expect(
      (await open(harness, "/paperstage/art/les-stars.webp")).headers.get(
        "content-type",
      ),
    ).toBe("image/webp");
    expect((await open(harness, "/paperstage/art/constructor")).status).toBe(
      404,
    );
    expect((await open(harness, "/paperstage/art/private.webp")).status).toBe(
      404,
    );
  });

  it("offers writing one's own up front, alongside generation, import and examples", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const page = await http.handle(new Request(`${origin}/write`), {
      remoteAddress: peer,
    });
    const html = await page.text();
    expect(html).toContain("<title>Write a talk — Paperstage</title>");
    expect(html).toContain('maxlength="60000"');
    // The outline starts empty; the starter stands over it.
    expect(html).toMatch(/<textarea name="markdown"[^>]*><\/textarea>/);
    const starter =
      /<section class="ps-editor__starter"[^>]*data-starter[\s\S]*?<\/section>/.exec(
        html,
      )?.[0] ?? "";
    expect(starter).toContain("Make a talk, your way");
    expect(starter).toContain("Write it myself →");
    expect(starter).not.toContain('href="/paperstage/workshop#sky"');
    expect(starter).toContain("Drag pictures on stage");
    expect(starter.indexOf("data-starter-own")).toBeLessThan(
      starter.indexOf("data-starter-ask"),
    );
    expect(starter).toContain("data-starter-ask");
    expect(starter).toContain("Write it for me");
    expect(starter).toContain("data-starter-examples");
    expect(starter).toContain("data-starter-own");
    // Over everything, so it wears the site's bar.
    expect(starter).toContain('<header class="ps-bar">');
    // No dropdown of samples any more.
    expect(html).not.toContain("data-start-from");
    expect(html).not.toContain("Start from…");
  });

  it("skips the starter when the visitor comes back to their own outline", () => {
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      {
        token: "t",
        draft: { markdown: "# Mine\n\n## One\n" },
      },
    );
    expect(html).not.toContain("data-starter");
    expect(html).toContain("# Mine");
  });

  it("says things once, in one way", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    // How to write a screen sits beside the outline, at every width.
    expect(html).not.toContain("ps-editor__hint");
    expect(html).toMatch(
      /class="ps-editor__label">Your outline, in markdown<small class="ps-editor__how">[^<]*<code>##<\/code> starts a screen/,
    );
    expect(html).toContain("<code>---</code> starts one without a heading");
    // The paper's color is not named like the stage called Paper.
    expect(html).toContain(">Paper color <select data-paper-pick>");
    expect(html).not.toContain(">Paper <select");
    // Each picture is found by a search, not under a set's name.
    expect(html).toContain("Find a picture");
    expect(html).not.toContain("data-set-pick");
  });

  it("is an editor: the outline on one side, the stage playing it on the other", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain('class="ps-editor"');
    expect(html).toMatch(/<textarea name="markdown"[^>]*required/);
    expect(html).toContain("data-paperstage-preview");
    expect(html).toContain("data-onstage");
    // The token comes at Make, so opening the editor counts against no limit.
    expect(html).toContain('name="token" value=""');
    expect(html).toContain('name="website"');
    // Each script is named by its content, so a browser or an edge never
    // runs an old copy against a new page after an update.
    for (const script of ["paperstage.js", "live.js", "editor.js"])
      expect(html).toMatch(
        new RegExp(
          `<script src="/paperstage/${script.replace(".", "\\.")}\\?v=[0-9a-f]{12}" defer></script>`,
        ),
      );
  });

  it("offers the stages to play on, and writes the choice into the outline", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    const picker = /<select[^>]*data-stage-pick[^>]*>([\s\S]*?)<\/select>/.exec(
      html,
    );
    expect(picker?.[0]).not.toContain("name=");
    for (const stage of ["paper", "night", "dusk", "theatre", "riso"])
      expect(picker?.[1]).toContain(`<option value="${stage}">`);
    // Site plays in the site's own colors, under Flat.
    expect(picker?.[1]).toMatch(
      /<optgroup label="Flat"><option value="flat">Flat<\/option><option value="site">/,
    );
    expect(EDITOR_SCRIPT).toContain("data-stage-pick");
    // A stage's typefaces come from the site, never a font host.
    expect(EDITOR_SCRIPT).toContain("/fonts/stage-riso.css");
    expect(EDITOR_SCRIPT).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it("offers papers to play on, and writes the choice into the outline", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    const picker = /<select[^>]*data-paper-pick[^>]*>([\s\S]*?)<\/select>/.exec(
      html,
    );
    expect(picker?.[0]).not.toContain("name=");
    for (const paper of ["", "cream", "white", "kraft", "black", "indigo"])
      expect(picker?.[1]).toContain(`<option value="${paper}">`);
    expect(EDITOR_SCRIPT).toContain("data-paper-pick");
    expect(html).not.toContain("data-backdrop-pick");
  });

  it("groups its three tools, and keeps where to start and how it looks in a panel of their own", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    const tools = /<div class="ps-editor__tools">([\s\S]*?)<\/div>/.exec(
      html,
    )?.[1];
    for (const toggle of ["pictures", "effects", "look"])
      expect(tools).toContain(`data-${toggle}-toggle`);
    expect(tools).toContain('aria-controls="ps-editor-look"');
    const look =
      /<div class="ps-editor__looks" id="ps-editor-look" data-look>([\s\S]*?)<\/label><\/div>/.exec(
        html,
      )?.[1];
    for (const control of ["data-stage-pick", "data-paper-pick"])
      expect(look).toContain(control);
    expect(EDITOR_SCRIPT).toContain("data-look-toggle");
    // A phone's keyboard shrinks what is visible, not the page: the editor
    // fits itself to what is left, so the tools stay above the keys.
    expect(EDITOR_SCRIPT).toContain("visualViewport");
  });

  it("has a Screen panel for the screen being written", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain("data-effects");
    for (const kind of ["claim", "context", "counter"])
      expect(html).toContain(`data-screen-kind="${kind}"`);
    for (const control of [
      "data-screen-detail",
      "data-screen-clear",
      "data-screen-view",
    ])
      expect(html).toContain(control);
    expect(EDITOR_SCRIPT).toContain("setScreenAttrs(text.value");
  });

  it("has a drawer that shelves the drawn cut-outs to put on a screen", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain("data-pictures");
    for (const piece of [
      "mountains",
      "hills",
      "pines",
      "moon",
      "cloud",
      "star",
    ])
      expect(EDITOR_SCRIPT).toContain(`"id":"landscape-${piece}"`);
    expect(EDITOR_SCRIPT).toContain("/paperstage/cutouts/");
  });

  it("draws a piece, or a layer of scenery at the depth a visitor picks", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain("data-draw-kind");
    expect(html).toContain('value="piece"');
    for (const depth of ["far", "back", "middle", "near", "front"])
      expect(html).toContain(`value="strip ${depth}"`);
    expect(EDITOR_SCRIPT).toContain('place="bottom" size="full" depth="');
    expect(EDITOR_SCRIPT).toContain('enter="rise" keep');
  });

  it("escapes the outline it holds", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const refused = await submit(http, "/write", {
      markdown: "</textarea><script>alert(1)</script>" + "x".repeat(60001),
    });
    const html = await refused.text();
    expect(html).not.toContain("</textarea><script>alert(1)");
    expect(html).toContain("&lt;/textarea&gt;&lt;script&gt;");
    expect(html).toContain('role="alert"');
  });

  it("stores a restricted paperstage with an unguessable link, and sends the visitor to it", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE,
    });
    expect(response.status).toBe(303);
    const location = response.headers.get("location") ?? "";
    expect(location).toMatch(/^\/paperstage\/[a-f0-9]{64}\?new=1$/);

    const key = /\/paperstage\/([a-f0-9]{64})/.exec(location)?.[1];
    const stored = await harness.getEntityService().getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "restricted",
    });
    expect(stored?.visibility).toBe("restricted");
    expect(stored?.metadata).toMatchObject({
      title: "Pasted with a title",
      status: "draft",
      expiresAt: new Date(start + 30 * DAY).toISOString(),
    });
    expect(stored?.content.startsWith("# How a brain works")).toBe(true);
  });

  it("makes one paperstage of a draft posted twice with its token", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const token = await formToken(http, "/write");
    const post = (): Promise<Response> =>
      http.handle(
        new Request(`${origin}/write`, {
          method: "POST",
          body: new URLSearchParams({
            token,
            markdown: OUTLINE,
            website: "",
          }).toString(),
          headers: {
            origin,
            "content-type": "application/x-www-form-urlencoded",
          },
        }),
        { remoteAddress: peer },
      );
    const [first, second] = await Promise.all([post(), post()]);
    expect(first.status).toBe(303);
    expect(second.status).toBe(303);
    expect(second.headers.get("location")).toBe(first.headers.get("location"));
    const made = await harness.getEntityService().listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "restricted" } },
    });
    expect(
      made.filter((entity) => entity.id.startsWith("paperstage-paste-")),
    ).toHaveLength(1);
  });

  it("refuses an empty paste and one past the limit, keeping the text", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const empty = await submit(http, "/write", { markdown: "   " });
    expect(empty.status).toBe(400);
    const long = "## A\n\n" + "x".repeat(60001);
    const tooLong = await submit(http, "/write", { markdown: long });
    expect(tooLong.status).toBe(400);
    expect(await tooLong.text()).toContain("x".repeat(100));
  });

  it("takes a long outline whole", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const long = `# Long\n\n${"## Screen\n\nA line of text & more, ".repeat(1500)}`;
    expect(long.length).toBeGreaterThan(40000);
    const response = await submit(http, "/write", {
      markdown: long.slice(0, 59000),
    });
    expect(response.status).toBe(303);
  });
});

describe("a pasted paperstage's page", () => {
  async function pasted(): Promise<{
    harness: Harness;
    now: { value: number };
    key: string;
  }> {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE,
    });
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];
    if (!key) throw new Error("No key");
    return { harness, now, key };
  }

  it("shows the paperstage, its link and how to keep it, and stays out of search", async () => {
    const { harness, key } = await pasted();
    const response = await open(harness, `/paperstage/${key}?new=1`);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect(html).toContain('class="ps-screen ps-curtain"');
    expect(html).toContain('id="files--underneath"');
    expect(html).toContain("Your paperstage is ready.");
    // The note folds away, so it never hides words placed at the top
    // right: open at first, it closes once the visitor presents.
    expect(html).toContain(
      '<aside class="ps-paste-note" data-owner-only hidden><details open data-new><summary><strong>Your paperstage is ready.</strong></summary>',
    );
    const note = await (await open(harness, "/paperstage/note.js")).text();
    expect(note).toContain("details[data-new]");
    expect(note).toContain("keydown");
    expect(html).toContain(`value="${origin}/paperstage/${key}"`);
    expect(html).toContain(`href="/paperstage/claim?link=${key}"`);
    expect(html).toMatch(
      /<script src="\/paperstage\/paperstage\.js\?v=[0-9a-f]{12}" defer>/,
    );
    expect(html).toMatch(
      /<script src="\/paperstage\/theme\.js\?v=[0-9a-f]{12}">/,
    );
    expect(html).toMatch(
      /<script src="\/paperstage\/note\.js\?v=[0-9a-f]{12}" defer>/,
    );
    // Its stage and its paper are kept.
    expect(html).toContain('data-stage="night"');
    expect(/<div class="paperstage"[^>]*>/.exec(html)?.[0]).toContain(
      'data-paper="kraft"',
    );
    // A shared link previews with its title and the Paperstage card.
    expect(html).toContain(
      '<meta property="og:title" content="Pasted with a title">',
    );
    expect(html).toContain(
      `<meta property="og:image" content="${origin}/paperstage/card.jpg">`,
    );
    expect(html).toContain(
      '<meta name="twitter:card" content="summary_large_image">',
    );
    expect(html).toContain("data-copy-link");
    // Copy is inked as the theme inks on its accent: white fails on a dark theme's light orange.
    expect(html).toMatch(
      /\.ps-paste-note button \{[^}]*color: var\(--color-on-accent, var\(--color-bg, #fff\)\)/,
    );
    expect(html).not.toContain("ps-ridge");
  });

  it("drops a malformed paper", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE.replace("paper: kraft", "paper: Brown Bag"),
    });
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];
    if (!key) throw new Error("No key");
    const html = await (await open(harness, `/paperstage/${key}`)).text();
    expect(/<div class="paperstage"[^>]*>/.exec(html)?.[0]).not.toContain(
      "data-paper=",
    );
  });

  it("shows the drawn cut-outs in its stage's inks, no other pictures, no raw HTML", async () => {
    const { harness, key } = await pasted();
    const html = await (await open(harness, `/paperstage/${key}`)).text();
    expect(html).toContain(
      'src="/paperstage/cutouts/night/landscape-pines.svg"',
    );
    expect(html).not.toContain("tracker.example");
    expect(html).not.toContain('<script>alert("x")</script>');
  });

  it("checks alternate artwork before preloading a shared scene", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE.replace(
        'src="landscape-pines"',
        'id="tree" src="landscape-pines"',
      ).replace(
        "Plain text.",
        `<!-- .change: tree beat="1" src="https://tracker.example/alternate.png" -->
<!-- .change: tree beat="2" src="landscape-moon" -->
<!-- .change: tree beat="3" src="drawn-a1b2c3d4e5f6a1b2c3d4" -->

Plain text.`,
      ),
    });
    const path = response.headers.get("location");
    if (!path) throw new Error("No page");
    const html = await (
      await open(harness, new URL(path, origin).pathname)
    ).text();
    expect(html).not.toContain("tracker.example");
    expect(html).toContain("/paperstage/cutouts/night/landscape-moon.svg");
    expect(html).toContain("/paperstage/drawn/drawn-a1b2c3d4e5f6a1b2c3d4.webp");
  });

  it("keeps a script named by its content for good, and revalidates one that is not", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const page = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    for (const name of ["paperstage.js", "live.js", "editor.js"]) {
      const src = new RegExp(
        `/paperstage/${name.replace(".", "\\.")}\\?v=[0-9a-f]{12}`,
      ).exec(page)?.[0];
      if (src === undefined) throw new Error(`no versioned ${name}`);
      const named = await open(harness, src);
      expect(named.headers.get("cache-control")).toBe(
        "public, max-age=31536000, immutable",
      );
      const bare = await open(harness, `/paperstage/${name}`);
      expect(bare.headers.get("cache-control")).toBe("no-cache");
      expect(await bare.text()).toBe(await named.text());
      // An old version asked for gets today's script, but not for good.
      const old = await open(harness, `/paperstage/${name}?v=000000000000`);
      expect(old.headers.get("cache-control")).toBe("no-cache");
    }
  });

  it("serves its script", async () => {
    const { harness } = await brain();
    const response = await open(harness, "/paperstage/paperstage.js");
    expect(response.headers.get("content-type")).toContain("javascript");
    expect(await response.text()).toContain("class Paperstage");
    const theme = await open(harness, "/paperstage/theme.js");
    expect(await theme.text()).toContain('localStorage.getItem("theme")');
    const live = await open(harness, "/paperstage/live.js");
    expect(await live.text()).toContain("PaperstageLive");
    const editor = await open(harness, "/paperstage/editor.js");
    expect(editor.headers.get("content-type")).toContain("javascript");
    expect(await editor.text()).toContain("window.PaperstageLive");
    const card = await open(harness, "/paperstage/card.jpg");
    expect(card.headers.get("content-type")).toBe("image/jpeg");
    expect(new Uint8Array(await card.arrayBuffer()).slice(0, 3)).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff]),
    );
    const pines = await open(
      harness,
      "/paperstage/cutouts/riso/landscape-pines.svg",
    );
    expect(pines.headers.get("content-type")).toContain("image/svg+xml");
    expect(await pines.text()).toContain("#FF48B0");
    expect(
      (await open(harness, "/paperstage/cutouts/riso/nothing.svg")).status,
    ).toBe(404);
    expect(
      (await open(harness, "/paperstage/cutouts/plaid/landscape-pines.svg"))
        .status,
    ).toBe(404);
  });

  it("says a link names nothing, and that an expired paperstage expired", async () => {
    const { harness, key } = await pasted();
    expect((await open(harness, `/paperstage/${"0".repeat(64)}`)).status).toBe(
      404,
    );
    expect((await open(harness, "/paperstage/not-a-key")).status).toBe(404);
    // An owner's own paperstage is never reachable through a pasted link.
    expect((await open(harness, "/paperstage/how-a-brain-works")).status).toBe(
      404,
    );

    const realNow = Date.now;
    Date.now = (): number => start + 31 * DAY;
    try {
      const response = await open(harness, `/paperstage/${key}`);
      expect(response.status).toBe(410);
      expect(await response.text()).toContain("This paperstage has expired");
    } finally {
      Date.now = realNow;
    }
  });
});

describe("expiry and claiming", () => {
  it("removes unclaimed paperstage once their time runs out, and only those", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const first = await submit(http, "/write", {
      markdown: "# One\n\n## A\n",
    });
    now.value += 2 * DAY;
    await submit(http, "/write", { markdown: "# Two\n\n## B\n" });
    const entities = harness.getEntityService();
    const runtime = { entityReads: entities, entityWrites: entities };
    const signal = new AbortController().signal;

    expect(await removeExpired(runtime, signal, start + 29 * DAY)).toBe(0);
    expect(await removeExpired(runtime, signal, start + 31 * DAY)).toBe(1);
    const firstKey = /\/paperstage\/([a-f0-9]{64})/.exec(
      first.headers.get("location") ?? "",
    )?.[1];
    expect((await open(harness, `/paperstage/${firstKey}`)).status).toBe(404);
  });

  it("keeps a claimed paperstage: its expiry goes, and the claim is an Inbox to-do", async () => {
    const { harness, now } = await brain();
    const paste = handlers(harness, now, "paste");
    const made = await formToken(paste.http, "/write");
    const response = await submit(
      paste.http,
      "/write",
      { markdown: OUTLINE },
      made,
    );
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];

    const claim = handlers(harness, now, "claim");
    const form = await claim.http.handle(
      new Request(`${origin}/paperstage/claim?link=${key}`),
      { remoteAddress: peer },
    );
    expect(await form.text()).toContain(`value="${origin}/paperstage/${key}"`);
    const claimed = await submit(claim.http, "/paperstage/claim", {
      link: `${origin}/paperstage/${key}`,
      email: "visitor@example.com",
      made,
    });
    expect(claimed.status).toBe(303);
    expect(claimed.headers.get("location")).toBe(
      "/paperstage/claim/thanks?sent=1",
    );

    const entities = harness.getEntityService();
    const paperstage = await entities.getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "restricted",
    });
    if (!paperstage) throw new Error("The claimed paperstage is gone");
    expect(paperstage.metadata["expiresAt"]).toBeUndefined();
    const runtime = { entityReads: entities, entityWrites: entities };
    expect(
      await removeExpired(
        runtime,
        new AbortController().signal,
        start + 365 * DAY,
      ),
    ).toBe(0);

    const claims = await entities.listEntities({
      entityType: "paperstage-claim",
      options: { filter: { visibilityScope: "restricted" } },
    });
    expect(claims).toHaveLength(1);
    expect(claims[0]?.visibility).toBe("restricted");
    expect(claims[0]?.content).toContain("visitor@example.com");
    expect(claims[0]?.metadata).not.toHaveProperty("email");
    // Once kept, the page shows no expiry.
    const html = await (await open(harness, `/paperstage/${key}`)).text();
    expect(html).not.toContain("Kept until");
    // The signed-in auto-keep reload should still offer the owner a copyable link.
    const ready = await (
      await open(harness, `/paperstage/${key}?new=1`)
    ).text();
    expect(ready).toContain("This link does not expire.");
    expect(ready).toContain('type="button" data-copy-link>Copy');
    expect(ready).toContain('type="button" data-present>View my talk');
  });
});

describe("starting from a published paperstage", () => {
  const EXAMPLE = `---
title: A pitch in five screens
slug: a-pitch
status: published
stage: riso
---

# A pitch in five screens

## The problem
`;

  async function withExamples(): Promise<Harness> {
    const { harness } = await brain();
    const entities = harness.getEntityService();
    await entities.createEntity({
      entity: {
        id: "a-pitch",
        entityType: "paperstage",
        visibility: "public",
        content: EXAMPLE,
        metadata: {
          title: "A pitch in five screens",
          slug: "a-pitch",
          status: "published",
          stage: "riso",
        },
      },
    });
    await entities.createEntity({
      entity: {
        id: "a-draft",
        entityType: "paperstage",
        visibility: "public",
        content:
          "---\ntitle: Not yet\nslug: a-draft\nstatus: draft\n---\n\n# Not yet\n",
        metadata: { title: "Not yet", slug: "a-draft", status: "draft" },
      },
    });
    return harness;
  }

  it("lists the published paperstages, and no drafts or pastes", async () => {
    const harness = await withExamples();
    const response = await open(harness, "/paperstage/examples.json");
    expect(response.headers.get("content-type")).toContain("application/json");
    const list = await response.json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      slug: "a-pitch",
      title: "A pitch in five screens",
    });
    // Each with its poster: its opening, drawn light, on its own stage.
    expect(list[0].poster).toContain('class="ps-poster"');
    expect(list[0].poster).toContain('data-stage="riso"');
    expect(list[0].poster).toContain("A pitch in five screens");
    expect(list[0].poster).not.toContain("<iframe");
  });

  async function withSiteTalks(): Promise<Harness> {
    const harness = await withExamples();
    const entities = harness.getEntityService();
    for (const [id, marker] of [
      ["the-intro", "home"],
      ["the-tutorial", "tutorial"],
    ] as const) {
      await entities.createEntity({
        entity: {
          id,
          entityType: "paperstage",
          visibility: "public",
          content: `---\ntitle: ${id}\nslug: ${id}\nstatus: published\n${marker}: true\n---\n\n# ${id}\n`,
          metadata: {
            title: id,
            slug: id,
            status: "published",
            [marker]: true,
          },
        },
        options: { contentForm: "document" },
      });
    }
    return harness;
  }

  it("leaves the home page's talk and the tutorial out of the samples", async () => {
    const harness = await withSiteTalks();
    const list = await (
      await open(harness, "/paperstage/examples.json")
    ).json();
    expect(list.map((example: { slug: string }) => example.slug)).toEqual([
      "a-pitch",
    ]);
  });

  it("allows an explicit copy of the home demo without listing it as a sample", async () => {
    const harness = await withSiteTalks();
    const response = await open(harness, "/paperstage/source/the-intro.md");
    expect(response.status).toBe(200);
    const outline = await response.text();
    expect(outline).toContain("# the-intro");
    expect(outline).not.toContain("home: true");
    expect(outline).not.toContain("actionHref:");
  });

  it("leads with featured examples, keeping the other examples", async () => {
    const harness = await withExamples();
    await harness.getEntityService().createEntity({
      entity: {
        id: "a-lesson",
        entityType: "paperstage",
        visibility: "public",
        content: "# A lesson\n\n## A question\n",
        metadata: {
          title: "A lesson",
          slug: "a-lesson",
          status: "published",
          featured: true,
          paper: "cream",
        },
      },
    });
    const list = await (
      await open(harness, "/paperstage/examples.json")
    ).json();
    expect(list.map((item: { slug: string }) => item.slug)).toEqual([
      "a-lesson",
      "a-pitch",
    ]);
    const outline = await (
      await open(harness, "/paperstage/source/a-lesson.md")
    ).text();
    expect(outline).toContain("paper: cream");
    expect(outline).not.toContain("featured:");
  });

  it("never serves a restricted paperstage as an editable example", async () => {
    const harness = await withExamples();
    await harness.getEntityService().createEntity({
      entity: {
        id: "private-talk",
        entityType: "paperstage",
        visibility: "restricted",
        content: "# Private",
        metadata: {
          title: "Private",
          slug: "private-talk",
          status: "published",
          home: true,
        },
      },
    });
    expect(
      (await open(harness, "/paperstage/source/private-talk.md")).status,
    ).toBe(404);
  });

  it("leads to the tutorial from one address, or to the gallery without one", async () => {
    const withTutorial = await open(
      await withSiteTalks(),
      "/paperstage/tutorial",
    );
    expect(withTutorial.status).toBe(302);
    expect(withTutorial.headers.get("location")).toBe(
      "/paperstages/the-tutorial",
    );
    const without = await open(await withExamples(), "/paperstage/tutorial");
    expect(without.headers.get("location")).toBe("/paperstages");
  });

  it("serves a published paperstage's outline to start from, and nothing else", async () => {
    const harness = await withExamples();
    const response = await open(harness, "/paperstage/source/a-pitch.md");
    expect(response.headers.get("content-type")).toContain("text/markdown");
    const text = await response.text();
    expect(text).toContain("stage: riso");
    expect(text).toContain("## The problem");
    expect((await open(harness, "/paperstage/source/a-draft.md")).status).toBe(
      404,
    );
    expect((await open(harness, "/paperstage/source/nothing.md")).status).toBe(
      404,
    );
  });

  it("opens explicit examples as copies, and guards against late responses replacing work", () => {
    expect(EDITOR_SCRIPT).toContain(
      'new URLSearchParams(location.search).get("from")',
    );
    expect(EDITOR_SCRIPT).toContain(
      "starter.hidden || request !== opening || text.value.trim()",
    );
    expect(EDITOR_SCRIPT).toContain('address.searchParams.delete("from")');
    expect(EDITOR_SCRIPT).toContain("This example could not be opened.");
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      { token: "t" },
    );
    expect(html).toContain('data-example-copy role="status" hidden');
    expect(html).toContain("The original stays unchanged.");
  });

  it("ships an editor script the browser can parse", () => {
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });

  it("offers them in the starter, each as a picture of its opening", () => {
    expect(EDITOR_SCRIPT).toContain("/paperstage/examples.json");
    expect(EDITOR_SCRIPT).toContain("/paperstage/source/");
    expect(EDITOR_SCRIPT).toContain("/paperstage/opening/");
    expect(EDITOR_SCRIPT).toContain("data-starter-examples");
  });

  // A live opening at a screen's size closed the tab on an iPhone, six at once:
  // a phone gets each sample's poster and no frame.
  it("pictures the samples on a phone by their posters, never a frame", () => {
    expect(EDITOR_SCRIPT).toContain(
      `matchMedia?.(${JSON.stringify(PHONE_QUERY)})`,
    );
    expect(EDITOR_SCRIPT).toContain("example.poster");
    const html = renderEditor(
      formDefinitionSchema.parse(PASTE_FORM.definition),
      {
        token: "t",
      },
    );
    expect(html).toContain(".ps-poster");
  });

  it("serves a published paperstage's opening alone, to picture it, and nothing else", async () => {
    const harness = await withExamples();
    const response = await open(harness, "/paperstage/opening/a-pitch");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    const html = await response.text();
    expect(html).toContain('data-stage="riso"');
    expect(html).toContain("ps-curtain");
    // Only its opening: no screen after it.
    expect(html).not.toContain("The problem");
    expect((await open(harness, "/paperstage/opening/a-draft")).status).toBe(
      404,
    );
    expect((await open(harness, "/paperstage/opening/nothing")).status).toBe(
      404,
    );
  });
});

describe("asking to show a paperstage in the gallery", () => {
  async function claimed(
    gallery: boolean,
    markdown: string = OUTLINE,
  ): Promise<{
    harness: Harness;
    key: string;
    claimId: string;
  }> {
    const { harness, now } = await brain();
    const paste = handlers(harness, now, "paste");
    const made = await formToken(paste.http, "/write");
    const response = await submit(paste.http, "/write", { markdown }, made);
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];
    if (!key) throw new Error("No paste");
    const claim = handlers(harness, now, "claim");
    await submit(claim.http, "/paperstage/claim", {
      link: `${origin}/paperstage/${key}`,
      email: "visitor@example.com",
      made,
      ...(gallery && { gallery: "show" }),
    });
    const claims = await harness.getEntityService().listEntities({
      entityType: "paperstage-claim",
      options: { filter: { visibilityScope: "restricted" } },
    });
    const claimId = claims[0]?.id;
    if (!claimId) throw new Error("No claim");
    return { harness, key, claimId };
  }

  async function claimOf(
    harness: Harness,
    id: string,
  ): Promise<PaperstageClaim> {
    const entity = await harness.getEntityService().getEntity({
      entityType: "paperstage-claim",
      id,
      visibilityScope: "restricted",
    });
    const parsed = paperstageClaimTarget.schema.safeParse(entity);
    if (!parsed.success) throw new Error("No claim");
    return parsed.data;
  }

  function actions(harness: Harness): ReturnType<typeof galleryActions> {
    const entities = harness.getEntityService();
    return galleryActions({ entityReads: entities, entityWrites: entities });
  }

  /** The owner's approval of a to-do as the Inbox lists it. */
  async function approve(
    harness: Harness,
    claim: PaperstageClaim,
  ): Promise<boolean> {
    const offered = await actions(harness).offered([claim]);
    const id = offered.get(claim.id)?.[0]?.id;
    return id !== undefined && actions(harness).take(claim, id);
  }

  it("offers the claim form's visitor a box to ask for the gallery", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "claim");
    const html = await (
      await http.handle(new Request(`${origin}/paperstage/claim`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain('name="gallery"');
    expect(html).toContain('value="show"');
  });

  it("puts the ask in the Inbox, and the owner's approval publishes the paperstage", async () => {
    const { harness, key, claimId } = await claimed(true);
    const claim = await claimOf(harness, claimId);
    expect(paperstageClaimTarget.inbox.item(claim)?.summary).toContain(
      "gallery",
    );
    expect(paperstageClaimTarget.inbox.detail(claim)).toContain(
      "Gallery: asked",
    );

    const offered = await actions(harness).offered([claim]);
    expect(offered.get(claimId)).toEqual([
      {
        id: expect.stringMatching(/^show-in-gallery-[a-f0-9]{32}$/),
        label: "Show in the gallery",
      },
    ]);

    // Approved without saying which version: nothing is shown.
    expect(await actions(harness).take(claim, "show-in-gallery")).toBe(false);
    expect(await approve(harness, claim)).toBe(true);
    const shown = await harness.getEntityService().getEntity({
      entityType: "paperstage",
      id: `paperstage-paste-${key}`,
      visibilityScope: "public",
    });
    expect(shown?.visibility).toBe("public");
    expect(shown?.metadata["status"]).toBe("published");
    expect(shown?.metadata["slug"]).toBe("pasted-with-a-title");
    expect(typeof shown?.metadata["publishedAt"]).toBe("string");

    // Done once shown: the to-do is handled and offers nothing more.
    const after = await claimOf(harness, claimId);
    expect(paperstageClaimTarget.handled(after)).toBe(true);
    expect(
      (await actions(harness).offered([after])).get(claimId),
    ).toBeUndefined();
  });

  it("offers nothing on a claim that did not ask", async () => {
    const { harness, claimId } = await claimed(false);
    const claim = await claimOf(harness, claimId);
    expect(paperstageClaimTarget.inbox.detail(claim)).not.toContain("Gallery");
    expect(
      (await actions(harness).offered([claim])).get(claimId),
    ).toBeUndefined();
    expect(await actions(harness).take(claim, "show-in-gallery")).toBe(false);
  });

  it("gives a shown paperstage a slug of its own", async () => {
    const { harness, claimId } = await claimed(true);
    await harness.getEntityService().createEntity({
      entity: {
        id: "taken",
        entityType: "paperstage",
        content: "# Pasted with a title\n",
        visibility: "public",
        metadata: {
          title: "Pasted with a title",
          slug: "pasted-with-a-title",
          status: "published",
        },
      },
    });
    const claim = await claimOf(harness, claimId);
    expect(await approve(harness, claim)).toBe(true);
    const shown = await harness.getEntityService().listEntities({
      entityType: "paperstage",
      options: { filter: { visibilityScope: "public" } },
    });
    expect(shown.map((entity) => entity.metadata["slug"]).sort()).toEqual([
      "pasted-with-a-title",
      "pasted-with-a-title-2",
    ]);
  });
});

describe("sets of pieces from the brain", () => {
  const imageType = defineEntityPackage({
    id: "image",
    entities: [
      defineEntity({
        type: "image",
        purpose: "An image.",
        metadata: z.object({ format: z.string().optional() }),
      }),
    ],
  });
  const setType = defineEntityPackage({
    id: "paperstage-set",
    entities: [
      defineEntity({
        type: "paperstage-set",
        purpose: "A set of pieces.",
        metadata: paperstageSetMetadataSchema,
      }),
    ],
  });

  const pieceType = defineEntityPackage({
    id: "paperstage-piece",
    entities: [
      defineEntity({
        type: "paperstage-piece",
        purpose: "A drawn piece.",
        metadata: z.object({ format: z.string().optional() }),
      }),
    ],
  });
  const drawnId = "drawn-a1b2c3d4e5f6a1b2c3d4";

  async function withSets(): Promise<{
    harness: Harness;
    now: { value: number };
  }> {
    const made = await brain();
    for (const [definition, pluginId] of [
      [imageType, "image"],
      [setType, "paperstage-set"],
      [pieceType, "paperstage-piece"],
    ] as const) {
      const [plugin] = instantiatePluginPackageDefinition(
        definition,
        {},
        { name: `@brains/${pluginId}`, version: "0.0.0-test" },
        { pluginId },
      );
      if (!plugin) throw new Error("No plugin");
      await made.harness.installPlugin(plugin);
    }
    const entities = made.harness.getEntityService();
    for (const id of ["ag-lobster", "ag-kite"]) {
      await entities.createEntity({
        entity: {
          id,
          entityType: "image",
          visibility: "public",
          content: "bytes",
          metadata: { format: id === "ag-kite" ? "webp" : "png" },
        },
      });
    }
    await entities.createEntity({
      entity: {
        id: drawnId,
        entityType: "paperstage-piece",
        visibility: "public",
        content: "bytes",
        metadata: { format: "webp" },
      },
    });
    await entities.createEntity({
      entity: {
        id: "agents",
        entityType: "paperstage-set",
        visibility: "public",
        content: [
          '![A lobster](entity://image/ag-lobster "place=bottom-right size=s")',
          '![A kite](entity://image/ag-kite "shelf=sky")',
          "![Gone](entity://image/ag-missing)",
          `![A lighthouse](entity://paperstage-piece/${drawnId})`,
          "![Never drawn](entity://paperstage-piece/drawn-ffffffffffffffffffff)",
        ].join("\n"),
        metadata: { title: "Agents", status: "published", stages: ["night"] },
      },
    });
    await entities.createEntity({
      entity: {
        id: "unready",
        entityType: "paperstage-set",
        visibility: "public",
        content: "![A kite](entity://image/ag-kite)",
        metadata: { title: "Unready", status: "draft", stages: [] },
      },
    });
    return made;
  }

  it("lists the published sets and the pieces the site serves, and no drafts", async () => {
    const { harness } = await withSets();
    const response = await open(harness, "/paperstage/sets.json");
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({
      sets: [
        {
          id: "agents",
          title: "Agents",
          stages: ["night"],
          pieces: [
            {
              id: "ag-lobster",
              alt: "A lobster",
              url: "/images/ag-lobster.png",
              actor:
                '<!-- .actor: src="ag-lobster" alt="A lobster" place="bottom-right" size="s" -->',
            },
            {
              id: "ag-kite",
              alt: "A kite",
              url: "/images/ag-kite.webp",
              actor:
                '<!-- .actor: src="ag-kite" alt="A kite" size="m" enter="rise" -->',
              shelf: "sky",
            },
            {
              id: drawnId,
              alt: "A lighthouse",
              url: `/paperstage/drawn/${drawnId}.webp`,
              actor: `<!-- .actor: src="${drawnId}" alt="A lighthouse" size="m" enter="rise" -->`,
            },
          ],
        },
      ],
    });
  });

  it("shows a set's pieces on a pasted paperstage, and no other pictures", async () => {
    const { harness, now } = await withSets();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE.replace(
        '<!-- .actor: src="https://tracker.example/pixel.png" -->',
        '<!-- .actor: src="ag-lobster" alt="A lobster" -->\n<!-- .actor: src="unready-piece" -->',
      ),
    });
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];
    if (!key) throw new Error("No key");
    const html = await (await open(harness, `/paperstage/${key}`)).text();
    expect(html).toContain('src="/images/ag-lobster.png"');
    expect(html).not.toContain("unready-piece");
  });

  it("shows a piece drawn for it, by the file it is served as", async () => {
    const { harness, now } = await withSets();
    const { http } = handlers(harness, now, "paste");
    const response = await submit(http, "/write", {
      markdown: OUTLINE.replace(
        '<!-- .actor: src="https://tracker.example/pixel.png" -->',
        '<!-- .actor: src="drawn-a1b2c3d4e5f6a1b2c3d4" alt="A lighthouse" -->',
      ),
    });
    const key = /\/paperstage\/([a-f0-9]{64})/.exec(
      response.headers.get("location") ?? "",
    )?.[1];
    if (!key) throw new Error("No key");
    const html = await (await open(harness, `/paperstage/${key}`)).text();
    expect(html).toContain(
      'src="/paperstage/drawn/drawn-a1b2c3d4e5f6a1b2c3d4.webp"',
    );
  });

  it("offers their shelved pieces in the editor, by shelf and by search", () => {
    expect(EDITOR_SCRIPT).toContain("/paperstage/sets.json");
    expect(EDITOR_SCRIPT).toContain("data-shelf-pill");
    expect(EDITOR_SCRIPT).toContain("findPieces(bySuit(shelved)");
  });

  it("lets a visitor describe a piece and draws it in the stage's style", () => {
    expect(EDITOR_SCRIPT).toContain("/paperstage/draw");
    expect(EDITOR_SCRIPT).toContain("stage: named()");
  });

  it("writes an outline from a talk described, and keeps the visitor's own to put back", async () => {
    const { harness, now } = await brain();
    const { http } = handlers(harness, now, "paste");
    const html = await (
      await http.handle(new Request(`${origin}/write`), {
        remoteAddress: peer,
      })
    ).text();
    expect(html).toContain("data-writer-toggle");
    expect(html).toContain("data-writer");
    expect(EDITOR_SCRIPT).toContain("/paperstage/write");
    // Written over the outline as an edit, so undo brings it back, and a
    // button that puts it back on a phone with no undo key.
    expect(EDITOR_SCRIPT).toContain("insertText");
    expect(EDITOR_SCRIPT).toContain("data-writer-undo");
  });
});
