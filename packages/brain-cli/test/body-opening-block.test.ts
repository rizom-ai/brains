import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recordFields } from "@brains/contracts";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import {
  canonicalEntityStore,
  type CanonicalEntityStore,
} from "./helpers/canonical-entity-store";

/**
 * A body is text, whatever it opens with: a write that hands in a body, and
 * a reader that holds one, never reads its opening `---` block as the
 * record's header. Each type here retires a field, which is the path that
 * read a written body for a header.
 */

const GOLDEN = join(import.meta.dir, "fixtures", "stored-form");

/** A type and a field it retires. */
const TYPES = [
  { type: "post", retired: "twitterCard: summary" },
  { type: "doc", retired: "sourcePath: docs/a.md" },
  { type: "link", retired: "domain: example.com" },
] as const;

function bodies(retired: string): Record<string, string> {
  return {
    "a block of fields": "---\nkey: value\n---\n\nText under an example.",
    "a block holding only a retired field": `---\n${retired}\n---\n\nText under an example.`,
    "a block holding a retired field among others": `---\ntitle: Example\n${retired}\n---\n\nText under an example.`,
    "a rule, with a later rule and no YAML between":
      "---\n\nKey: value\nthen a line of prose\n\n- [a link](https://example.com)\n\n---\n\nThe end.",
    "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
    "an empty block": "---\n---\n\nText under two rules.",
  };
}

function golden(type: string): { id: string; markdown: string } {
  return {
    id: readFileSync(join(GOLDEN, type, "id.txt"), "utf8").trim(),
    markdown: readFileSync(join(GOLDEN, type, "current.md"), "utf8"),
  };
}

describe("a body that opens with a `---` block", () => {
  const open: CanonicalEntityStore[] = [];
  afterEach(async () => {
    await Promise.all(open.splice(0).map((store) => store.close()));
  });

  async function seeded(type: string): Promise<{
    store: CanonicalEntityStore;
    id: string;
    headerOf: (stored: string) => unknown;
  }> {
    const store = await canonicalEntityStore();
    open.push(store);
    const { id, markdown } = golden(type);
    await store.service.createEntityFromMarkdown({
      input: { entityType: type, id, markdown },
    });
    return {
      store,
      id,
      headerOf: (stored) => readMarkdownFrontmatter(stored).data,
    };
  }

  async function read(
    store: CanonicalEntityStore,
    type: string,
    id: string,
  ): Promise<NonNullable<Awaited<ReturnType<typeof store.service.getEntity>>>> {
    const entity = await store.service.getEntity({
      entityType: type,
      id,
      visibilityScope: "restricted",
    });
    if (!entity) throw new Error(`No ${type} ${id}`);
    return entity;
  }

  for (const { type, retired } of TYPES) {
    for (const [name, body] of Object.entries(bodies(retired))) {
      test(`${type}: an update keeps ${name}`, async () => {
        const { store, id, headerOf } = await seeded(type);
        expect(store.service.getEntityReadForm(type)).toBe("body");
        const before = await read(store, type, id);
        const header = headerOf((await store.stored(type, id))?.content ?? "");

        await store.service.updateEntity({
          entity: { ...before, content: body },
        });

        expect((await read(store, type, id)).content).toBe(body);
        const stored = (await store.stored(type, id))?.content ?? "";
        expect(headerOf(stored)).toEqual(header);
        expect(readMarkdownFrontmatter(stored).content.trim()).toBe(body);
      });

      test(`${type}: a create keeps ${name}`, async () => {
        const { store, id } = await seeded(type);
        const before = await read(store, type, id);
        await store.service.deleteEntity({ entityType: type, id });

        await store.service.createEntity({
          entity: { ...before, content: body },
        });

        expect((await read(store, type, id)).content).toBe(body);
      });

      test(`${type}: a reader that holds the body reads ${name} as text`, async () => {
        const { store, id } = await seeded(type);
        const before = await read(store, type, id);
        await store.service.updateEntity({
          entity: { ...before, content: body },
        });
        const held = await read(store, type, id);

        const { fields, body: text } = recordFields(
          held,
          store.service.getEntityReadForm(type),
        );

        expect(text).toBe(body);
        expect(fields).toEqual(held.metadata);
      });
    }
  }
});
