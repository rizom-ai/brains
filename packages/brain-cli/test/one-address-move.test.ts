import { contentOfYamlFile } from "@brains/entity-service";
import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import {
  canonicalEntityStore,
  type CanonicalEntityStore,
} from "./helpers/canonical-entity-store";

/**
 * References and shared copies hold their source as one address,
 * `@brain/type/id`, where releases before held three fields. A brain that
 * starts on this release moves every stored one, document and metadata
 * alike, in the passes it runs on start, and nothing reads the three fields
 * after that.
 */

const GOLDEN = join(import.meta.dir, "fixtures", "stored-form");
const OLD_FIELDS = ["sourceBrain", "sourceEntityType", "sourceEntityId"];

function golden(type: string): {
  id: string;
  previous: string;
  current: string;
} {
  const yamlPath = join(GOLDEN, type, "current.yaml");
  return {
    id: readFileSync(join(GOLDEN, type, "id.txt"), "utf8").trim(),
    previous: readFileSync(join(GOLDEN, type, "previous.md"), "utf8"),
    current: existsSync(yamlPath)
      ? contentOfYamlFile(readFileSync(yamlPath, "utf8"))
      : readFileSync(join(GOLDEN, type, "current.md"), "utf8"),
  };
}

function header(markdown: string): Record<string, unknown> {
  const { data } = readMarkdownFrontmatter(markdown);
  return typeof data === "object" && data !== null ? { ...data } : {};
}

let store: CanonicalEntityStore | undefined;
afterEach(async () => {
  await store?.close();
  store = undefined;
});

/** The passes a brain runs on start, in the order it runs them. */
async function start(opened: CanonicalEntityStore): Promise<void> {
  await opened.service.rewriteRetiredFields();
  await opened.service.reconcileDeclaredMetadata();
  await opened.service.rewriteStoredForms();
}

describe.each([
  ["reference", "@author.example/post/scale-without-a-centre"],
  ["shared-copy", "@peer.example/note/pricing"],
] as const)("a %s stored before one address", (type, address) => {
  test("is moved on start, its document and its metadata, once and quietly", async () => {
    const { id, previous, current } = golden(type);
    store = await canonicalEntityStore();
    await store.service.createEntityFromMarkdown({
      input: { entityType: type, id, markdown: current },
    });
    // As the release before stored it: its document and metadata column.
    await store.storeAsBefore(type, id, previous, header(previous));
    const before = await store.stored(type, id);

    await start(store);

    const after = await store.stored(type, id);
    expect(after?.content).toBe(current);
    expect(after?.updated).toBe(before?.updated);
    expect(after?.metadata).toMatchObject({ address });
    expect(
      OLD_FIELDS.filter((field) =>
        Object.hasOwn(Object(after?.metadata), field),
      ),
    ).toEqual([]);
    const read = await store.service.getEntity({
      entityType: type,
      id,
      visibilityScope: "restricted",
    });
    expect(read?.metadata).toMatchObject({ address });

    // Moved once: a second start finds nothing to do.
    expect(await store.service.rewriteStoredForms()).toMatchObject({
      rewritten: 0,
    });
    expect(await store.service.reconcileDeclaredMetadata()).toEqual({
      reconciled: 0,
    });
  });
});
