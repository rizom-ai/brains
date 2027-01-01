import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DirectorySync, type ImportResult } from "@brains/directory-sync";
import type { BaseEntity } from "@brains/entity-service";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import {
  canonicalEntityStore,
  type CanonicalEntityStore,
} from "./helpers/canonical-entity-store";

/**
 * A file in a brain's folder is its author's: an import never writes it back
 * with less in it than they wrote. What a type does not accept stays in the
 * file as written, or the file is left alone and an issue names the field.
 */

let store: CanonicalEntityStore;
let sync: DirectorySync;
let folder: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
  store = await canonicalEntityStore();
  const directory = await createTestDirectory();
  cleanup = directory.cleanup;
  folder = directory.dir;
  sync = new DirectorySync({
    syncPath: folder,
    entityService: store.service,
    logger: createSilentLogger(),
  });
});

afterEach(async () => {
  await store.close();
  await cleanup();
});

const fileOf = (path: string): string =>
  readFileSync(join(folder, path), "utf8");

/** Write to disk every entry the store holds something newer of than its file. */
async function writtenBack(): Promise<void> {
  const intents = await store.service.listPendingEntityExports();
  await Promise.all(
    intents.map(async ({ entityType, entityId }) =>
      sync.writeEntityFile(await entry(entityType, entityId)),
    ),
  );
  await store.service.acknowledgeEntityExports({ intents });
}

async function imported(path: string, text: string): Promise<ImportResult> {
  mkdirSync(dirname(join(folder, path)), { recursive: true });
  writeFileSync(join(folder, path), text);
  const result = await sync.importEntities([path]);
  await writtenBack();
  return result;
}

/** An entry as it is stored, its header included. */
async function entry(entityType: string, id: string): Promise<BaseEntity> {
  const held = await store.service.getEntity({
    entityType,
    id,
    visibilityScope: "restricted",
    source: true,
  });
  if (!held) throw new Error(`No ${entityType} ${id}`);
  return held;
}

/** Save a stored document, as Studio and a drive do. */
async function saved(entity: BaseEntity): Promise<void> {
  await store.service.updateEntity({
    entity,
    options: { contentForm: "document" },
  });
  await writtenBack();
}

/** What a person writes above a note, and the title the brain gives it. */
const headers: [string, string, string][] = [
  [
    "a status of their own",
    "title: My plan for the year\nstatus: done\ntags:\n  - work",
    "My plan for the year",
  ],
  ["a number as the title", "title: 2026\ntags: [work]", "First line"],
  ["a list as the title", "title:\n  - Plan", "First line"],
  ["an id of their own", "id: 20260101-plan\ntitle: Plan", "Plan"],
  ["a date as they write it", "title: Plan\ncreated: 01/02/2026", "Plan"],
  ["a day unquoted", "title: Plan\ncreated: 2026-01-02", "Plan"],
  ["a field named like the body", "title: Plan\ncontent: outline", "Plan"],
  ["properties left empty", "title:\nstatus:\ntags: []", "First line"],
  ["an empty title in quotes", "title: ''\naliases:", "First line"],
  [
    "values YAML reads as numbers, and comments",
    "title: Plan\n# The office\nphone: 0612345678\ncode: 01234\nversion: 1.10\nday: 2026-03-04",
    "Plan",
  ],
];

describe("a note whose header says what the brain does not accept", () => {
  describe.each(headers)("%s", (_, header, title) => {
    const text = `---\n${header}\n---\nFirst line\n\nMore.\n`;

    test("is imported and its file left as written", async () => {
      const result = await imported("plan.md", text);

      expect(result).toMatchObject({ imported: 1, quarantined: 0, failed: 0 });
      expect(fileOf("plan.md")).toBe(text);
      expect((await entry("note", "plan")).metadata["title"]).toBe(title);
    });

    test("keeps its header when the brain edits its text", async () => {
      await imported("plan.md", text);

      const note = await entry("note", "plan");
      await saved({ ...note, content: note.content.replace("More", "Less") });

      expect(fileOf("plan.md")).toBe(text.replace("More", "Less"));
    });

    test("keeps its header when the brain makes it private", async () => {
      await imported("plan.md", text);

      const note = await entry("note", "plan");
      await saved({ ...note, visibility: "restricted" });

      expect(fileOf("plan.md")).toBe(
        text.replace("\n---\nFirst", "\nvisibility: restricted\n---\nFirst"),
      );
    });
  });
});

test("a private header under a blank first line makes the note private", async () => {
  await imported(
    "salaries.md",
    "\n---\ntitle: Salaries\nvisibility: restricted\n---\nAmounts.\n",
  );

  const note = await entry("note", "salaries");
  expect(note.visibility).toBe("restricted");
  expect(note.metadata["title"]).toBe("Salaries");
});

test("a private note keeps the indentation of its first line", async () => {
  const text =
    "---\nvisibility: restricted\ngroups:\n  - board\n---\n    const a = 1;\n    const b = 2;\n";
  await imported("code.md", text);
  expect(fileOf("code.md")).toBe(text);

  const note = await entry("note", "code");
  await saved({ ...note, content: note.content.replace("b = 2", "b = 3") });
  expect(fileOf("code.md")).toBe(text.replace("b = 2", "b = 3"));
});

test("a type that reads past a value leaves the file alone and names the field", async () => {
  const text =
    "---\ntitle: Lantern night\nstatus: done\nauthor: Noor\n---\n# Lantern night\n\nThe story.\n";

  const first = await imported("paperstage/lantern-night.md", text);
  expect(first).toMatchObject({ imported: 1, quarantined: 0 });
  expect(first.issues).toEqual([
    {
      path: "paperstage/lantern-night.md",
      message: expect.stringContaining("status"),
    },
  ]);
  expect(fileOf("paperstage/lantern-night.md")).toBe(text);

  // Each look at the file says so again: an issue lasts as long as its cause.
  const second = await sync.importEntities(["paperstage/lantern-night.md"]);
  expect(second.issues).toEqual(first.issues);
});
