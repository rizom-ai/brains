import { describe, expect, it } from "bun:test";
import { pastePageRoute } from "../src";
import { embedRoute } from "../src/intake-pages";
import type { PageRuntime } from "../src/intake-reads";
import { brain, handlers, origin, submit, DAY, type Harness } from "./brain";

const OUTLINE = `---
title: Own the brain
stage: riso
---

# Own the brain

Opening.

## Files

<!-- .actor: src="https://tracker.example/pixel.png" -->
<!-- .actor: src="landscape-pines" alt="A stand of pines" place="bottom-left" -->

Words.
`;

const runtime = (harness: Harness): PageRuntime => ({
  entityReads: harness.getEntityService(),
  themeCSS: ":root { --color-brand: #c45a08; }",
  siteUrl: origin,
  localSiteUrl: undefined,
  preferLocalUrls: false,
});

async function open(harness: Harness, path: string): Promise<Response> {
  return embedRoute(runtime(harness)).handler(new Request(`${origin}${path}`));
}

async function pasted(): Promise<{
  harness: Harness;
  now: { value: number };
  key: string;
}> {
  const { harness, now } = await brain();
  const { http } = handlers(harness, now, "paste");
  const response = await submit(http, "/write", { markdown: OUTLINE });
  const key = /\/paperstage\/([a-f0-9]{64})/.exec(
    response.headers.get("location") ?? "",
  )?.[1];
  if (!key) throw new Error("No key");
  return { harness, now, key };
}

async function published(): Promise<Harness> {
  const { harness } = await brain();
  const entities = harness.getEntityService();
  await entities.createEntity({
    entity: {
      id: "own-the-brain",
      entityType: "paperstage",
      visibility: "public",
      content: "# Own the brain\n\nOpening.\n\n## Files\n\nWords.\n",
      metadata: {
        title: "Own the brain",
        slug: "own-the-brain",
        status: "published",
        stage: "riso",
        author: "Jan",
      },
    },
  });
  await entities.createEntity({
    entity: {
      id: "a-draft",
      entityType: "paperstage",
      visibility: "public",
      content: "# Not yet\n",
      metadata: { title: "Not yet", slug: "a-draft", status: "draft" },
    },
  });
  return harness;
}

describe("the embed page", () => {
  it("plays a published paperstage alone, framable anywhere, cacheable and without cookies", async () => {
    const harness = await published();
    const response = await open(harness, "/embed/own-the-brain");
    expect(response.status).toBe(200);
    const csp = response.headers.get("content-security-policy") ?? "";
    expect(csp).toContain("frame-ancestors *");
    expect(csp).not.toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    // The site's analytics count it.
    expect(csp).toMatch(
      /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/,
    );
    expect(csp).toMatch(/connect-src [^;]*https:\/\/cloudflareinsights\.com/);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(response.headers.get("set-cookie")).toBeNull();
    const html = await response.text();
    expect(html).toContain('data-stage="riso"');
    expect(html).toContain("/paperstage/paperstage.js");
    // Stage only: no site bar, no note, no ways out under ⋯, no Embed in itself.
    expect(html).not.toContain("ps-paste-note");
    expect(html).not.toContain("data-links");
    expect(html).not.toContain("data-embed");
    // A small link back to the talk.
    expect(html).toMatch(
      /<a class="ps-embed-credit" href="https:\/\/brain\.test\/paperstages\/own-the-brain" target="_blank" rel="noopener">Made with Paperstage<\/a>/,
    );
  });

  it("plays an unlisted paperstage by its key, linking back to its page", async () => {
    const { harness, key } = await pasted();
    const response = await open(harness, `/embed/${key}`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`href="https://brain.test/paperstage/${key}"`);
    // Only the pictures the site serves.
    expect(html).not.toContain("tracker.example");
  });

  it("has nothing for a draft, an expired paperstage or a name it does not know", async () => {
    const harness = await published();
    expect((await open(harness, "/embed/a-draft")).status).toBe(404);
    expect((await open(harness, "/embed/nothing")).status).toBe(404);
    expect((await open(harness, "/embed/a-draft.md")).status).toBe(404);
    const { harness: other, now, key } = await pasted();
    now.value += 31 * DAY;
    const realNow = Date.now;
    Date.now = (): number => now.value;
    try {
      expect((await open(other, `/embed/${key}`)).status).toBe(404);
    } finally {
      Date.now = realNow;
    }
  });
});

describe("the embed markdown", () => {
  it("is the published paperstage's file, readable from any site", async () => {
    const harness = await published();
    const response = await open(harness, "/embed/own-the-brain.md");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    const text = await response.text();
    expect(text).toStartWith(
      "---\ntitle: Own the brain\nstage: riso\nauthor: Jan\n---\n\n# Own the brain",
    );
  });

  it("names an unlisted paperstage's pictures by their whole address on this site", async () => {
    const { harness, key } = await pasted();
    const text = await (await open(harness, `/embed/${key}.md`)).text();
    expect(text).toContain(
      '<!-- .actor: src="https://brain.test/paperstage/cutouts/',
    );
    expect(text).toContain("landscape-pines.svg");
    expect(text).not.toContain("tracker.example");
  });
});

describe("the talk's own page", () => {
  it("offers Embed, from its key", async () => {
    const { harness, key } = await pasted();
    const page = pastePageRoute(runtime(harness));
    const html = await (
      await page.handler(new Request(`${origin}/paperstage/${key}`))
    ).text();
    expect(html).toContain(`/embed/${key}.md`);
    expect(html).toContain("data-embed=");
  });
});
