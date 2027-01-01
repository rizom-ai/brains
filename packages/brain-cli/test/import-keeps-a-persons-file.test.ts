import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { RecordConflictRequest } from "@brains/contracts";
import { DirectorySync, type ImportResult } from "@brains/directory-sync";
import type { BaseEntity } from "@brains/entity-service";
import { createSilentLogger, createTestDirectory } from "@brains/test-utils";
import { updateFrontmatterField } from "@brains/utils/markdown-frontmatter";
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
/** The edits that lost to a newer version, as the Inbox is given them. */
let conflicts: RecordConflictRequest[];
/** Whether there is an Inbox to give them to. */
let holds: boolean;
let cleanup: () => Promise<void>;

beforeEach(async () => {
  store = await canonicalEntityStore();
  const directory = await createTestDirectory();
  cleanup = directory.cleanup;
  folder = directory.dir;
  conflicts = [];
  holds = true;
  const bases = new Map<string, { hash: string; fileBytes?: string }>();
  const at = (entityType: string, id: string): string => `${entityType}:${id}`;
  sync = new DirectorySync({
    syncPath: folder,
    entityService: store.service,
    logger: createSilentLogger(),
    conflicts: {
      base: {
        get: async (type, id): Promise<string | undefined> =>
          bases.get(at(type, id))?.hash,
        fileBytes: async (type, id): Promise<string | undefined> =>
          bases.get(at(type, id))?.fileBytes,
        set: async (type, id, hash, fileBytes): Promise<void> => {
          bases.set(at(type, id), { hash, ...(fileBytes && { fileBytes }) });
        },
        delete: async (type, id): Promise<void> => {
          bases.delete(at(type, id));
        },
      },
      record: async (request): Promise<boolean> => {
        if (holds) conflicts.push(request);
        return holds;
      },
      report: async (): Promise<void> => undefined,
    },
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
  await stored(entity);
  await writtenBack();
}

/** The same, with its file not written yet. */
async function stored(entity: BaseEntity): Promise<void> {
  await store.service.updateEntity({
    entity,
    options: { contentForm: "document" },
  });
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

describe("a file with text its type has no place for", () => {
  const LOOSE = "Ask Mira for the old notes.";
  const guide = (under: string): string =>
    `---\ntitle: Hosting a dinner\nslug: hosting-a-dinner\norder: 1\npersona: host\n---\n## For\n\nPeople who host.\n\n## Material\n${under}\n### The menu\n\n- **Where:** Three courses\n- **Becomes:** note\n- **How:** Paste it in chat\n`;
  const withLoose = guide(`\n${LOOSE}\n`);
  const path = "guide/hosting.md";

  /** The guide as someone edits it in the brain. */
  async function fourCourses(): Promise<BaseEntity> {
    const held = await entry("guide", "hosting");
    const content = held.content.replace("Three courses", "Four courses");
    return {
      ...held,
      ...store.service.deserializeEntity(content, "guide"),
      content,
    };
  }

  test("is imported without it, left as written, and its author is told where it stands", async () => {
    const first = await imported(path, withLoose);

    expect(first).toMatchObject({ imported: 1, quarantined: 0, failed: 0 });
    expect(first.issues).toEqual([
      { path, message: expect.stringContaining(LOOSE) },
    ]);
    expect(first.issues?.[0]?.message).toContain("under “Material”");
    expect(fileOf(path)).toBe(withLoose);

    // Each look at the file says so again, and no export writes over it.
    const second = await sync.importEntities([path]);
    expect(second.issues).toEqual(first.issues);
    await sync.exportEntities(["guide"]);
    expect(fileOf(path)).toBe(withLoose);
    expect(conflicts).toEqual([]);
  });

  test("keeps its text as a conflict when the brain's newer version replaces it", async () => {
    await imported(path, withLoose);

    await saved(await fourCourses());

    expect(conflicts).toMatchObject([
      { entityType: "guide", entityId: "hosting", text: withLoose },
    ]);
    expect(fileOf(path)).toContain("Four courses");
  });

  test("keeps its text as a conflict when it is read again before the newer version is exported", async () => {
    await imported(path, withLoose);
    await stored(await fourCourses());

    await sync.importEntities([path]);

    expect(conflicts).toMatchObject([{ text: withLoose }]);
    expect((await entry("guide", "hosting")).content).toContain("Four courses");
  });

  test("is exported with the text of an entry an earlier release stored with it", async () => {
    await imported(path, withLoose);
    await store.storeAsBefore("guide", "hosting", withLoose);

    const held = await entry("guide", "hosting");
    await saved({ ...held, metadata: { ...held.metadata, order: 2 } });

    expect(fileOf(path)).toBe(withLoose.replace("order: 1", "order: 2"));
    expect(conflicts).toEqual([]);
  });

  test("is exported as private as the entry, whatever its older text says", async () => {
    await imported(path, withLoose);
    await saved({
      ...(await entry("guide", "hosting")),
      visibility: "restricted",
    });
    await store.storeAsBefore("guide", "hosting", withLoose);
    await sync.writeEntityFile(await entry("guide", "hosting"));

    expect(fileOf(path)).toContain("visibility: restricted");
    expect(fileOf(path)).toContain(LOOSE);
  });

  test("is an ordinary file once its author gives the text a place", async () => {
    await imported(path, withLoose);
    const settled = guide("").replace("host.", `host. ${LOOSE}`);

    const result = await imported(path, settled);

    expect(result.issues ?? []).toEqual([]);
    expect((await entry("guide", "hosting")).content).toContain(LOOSE);
    expect(conflicts).toEqual([]);
  });
});

/** A type's golden file: its path, and its text with `change` made. */
function goldenFile(
  type: string,
  change: (golden: string) => string,
): { path: string; id: string; text: string } {
  const at = (name: string): string =>
    readFileSync(
      join(import.meta.dir, "fixtures", "stored-form", type, name),
      "utf8",
    );
  const id = at("id.txt").trim();
  return { path: `${type}/${id}.md`, id, text: change(at("current.md")) };
}

// People write comments and a title in files of their own, and the brain has
// always read past them. They are no problem to list on a brain that has
// such files, and the file is as safe as one with any other text.
describe.each([
  "brain-character",
  "faq",
  "quiz-result",
  "seminar",
  "site-info",
])("a %s file with comments and a title of its author's own", (type) => {
  const { path, id, text } = goldenFile(type, (golden) =>
    golden
      .replace(
        /^(---\n[\s\S]*?\n---\n)?/u,
        "$1<!-- From my vault -->\n\n# My own title\n\n<!--\nTwo lines,\n\nand a third.\n-->\n\n",
      )
      .trimEnd()
      .concat("\n\n<!-- Ask Mira. -->\n"),
  );

  test("is no problem to list, however often it is read", async () => {
    const looks = [
      await imported(path, text),
      await sync.importEntities([path]),
    ];
    await sync.exportEntities([type]);

    expect(
      looks.map(({ issues, failed, quarantined }) => ({
        issues: issues ?? [],
        failed,
        quarantined,
      })),
    ).toEqual([
      { issues: [], failed: 0, quarantined: 0 },
      { issues: [], failed: 0, quarantined: 0 },
    ]);
    expect(fileOf(path)).toBe(text);
    expect(conflicts).toEqual([]);
  });

  test("keeps them as a conflict when the brain's newer version replaces it", async () => {
    await imported(path, text);

    const held = await entry(type, id);
    const visibility =
      held.visibility === "restricted" ? "shared" : "restricted";
    await saved({ ...held, visibility });

    expect(conflicts).toMatchObject([{ entityType: type, text }]);
    // The file always says who may read the entry.
    expect(fileOf(path)).toContain(`visibility: ${visibility}\n`);
  });
});

// A field the brain reads past is its author's as much as text is.
describe.each([
  ["action-item", "requestedByAliases:\n  - external:discord_mira"],
  ["decision", "decidedByAliases:\n  - external:discord_mira"],
  ["insight", "statedByAliases:\n  - external:discord_mira"],
  ["paperstage", "status: done"],
  ["summary", "participantsAliases:\n  - external:discord_mira"],
])(
  "a %s file whose header says what the brain does not keep",
  (type, field) => {
    // Other names for people it does not list, or a state its type has not.
    const { path, id, text } = goldenFile(type, (golden) =>
      golden
        .replace(/\n## People\n[\s\S]*$/u, "")
        .replace(
          /^(?:status: published|\w+(?:By|To|ants)(?:Aliases)?:).*\n(?: .*\n)*/gmu,
          "",
        )
        .replace(/^---\n/u, `---\n${field}\n`),
    );
    /** The entry as someone edits it in the brain. */
    async function edited(): Promise<BaseEntity> {
      const held = await entry(type, id);
      const content = held.content.trimEnd().concat(" And more.\n");
      return {
        ...held,
        ...store.service.deserializeEntity(content, type),
        content,
      };
    }

    test("is left as written by every export", async () => {
      const first = await imported(path, text);
      expect(first).toMatchObject({ imported: 1, quarantined: 0, failed: 0 });
      expect(first.issues).toEqual([
        { path, message: expect.stringContaining(field.split(":")[0] ?? "") },
      ]);
      expect(fileOf(path)).toBe(text);

      await sync.exportEntities([type]);
      await sync.importEntities([path]);
      await sync.writeEntityFile(await entry(type, id));

      expect(fileOf(path)).toBe(text);
      expect(conflicts).toEqual([]);
    });

    test("is kept as a conflict when the brain's newer version replaces it", async () => {
      await imported(path, text);

      await saved(await edited());

      expect(conflicts).toMatchObject([{ entityType: type, text }]);
      expect(fileOf(path)).toContain("And more.");
    });

    test("is kept as a conflict when it is read again before the newer version is exported", async () => {
      await imported(path, text);
      await stored(await edited());

      await sync.importEntities([path]);

      expect(conflicts).toMatchObject([{ entityType: type, text }]);
    });

    test("stays as written when nobody can hold the conflict", async () => {
      holds = false;
      await imported(path, text);

      await saved(await edited());

      expect(fileOf(path)).toBe(text);
    });
  },
);

// An event, a decision and an insight are not public to begin with, and say
// so when they are. Files were silent about it once.
describe("a public entry whose file does not say it is public", () => {
  const LINE = "visibility: public\n";
  const path = "event/walk.md";
  const silent =
    '---\n# The walk\ntitle: "Harbor walk"\n\nstart: 2030-05-07T14:00:00+02:00 # at the crane\nmood: calm\n# Ask Mira.\n---\n\nBring something warm.';
  const stating = silent.replace("# Ask Mira.", `${LINE}# Ask Mira.`);

  /** As an earlier release left it: its row silent, and last written long ago. */
  async function silentRow(
    type: string,
    id: string,
    content?: string,
  ): Promise<BaseEntity> {
    const held = await entry(type, id);
    await store.storeAsBefore(
      type,
      id,
      content ?? updateFrontmatterField(held.content, "visibility", undefined),
    );
    return entry(type, id);
  }

  test("gains that line, when the start that restated the entry was cut off before its export", async () => {
    await imported(path, stating);
    const { updated } = await silentRow("event", "walk");
    writeFileSync(join(folder, path), silent);
    await sync.importEntities([path]);
    await store.service.rewriteStoredForms();

    const again = await sync.importEntities([path]);
    await writtenBack();

    expect(again).toMatchObject({ imported: 0, skipped: 1, issues: [] });
    expect(fileOf(path)).toBe(stating);
    expect(await entry("event", "walk")).toMatchObject({
      visibility: "public",
      updated,
    });
    expect(conflicts).toEqual([]);
  });

  test("gains it again when its author took it away, and nothing else changes", async () => {
    await imported(path, stating);
    const { updated } = await entry("event", "walk");

    await imported(path, silent);

    expect(fileOf(path)).toBe(stating);
    expect((await entry("event", "walk")).updated).toBe(updated);
  });

  test("gains it beside what its author edited meanwhile", async () => {
    await imported(path, stating);

    await imported(path, silent.replace("warm", "dry"));

    expect(fileOf(path)).toBe(stating.replace("warm", "dry"));
    expect((await entry("event", "walk")).content).toContain("dry");
  });

  test("keeps the line its author wrote where they wrote it", async () => {
    const own = silent.replace("# The walk\n", `# The walk\n${LINE}`);
    await imported(path, own);
    await silentRow("event", "walk");
    await sync.importEntities([path]);

    await store.service.rewriteStoredForms();
    await writtenBack();

    const restated = await entry("event", "walk");
    expect(restated.content).toContain(LINE);
    expect(fileOf(path)).toBe(own);

    await sync.importEntities([path]);
    expect(await entry("event", "walk")).toEqual(restated);
    await sync.importEntities([path]);
    expect(fileOf(path)).toBe(own);
  });

  test("gains it when the brain opens an entry that was not public", async () => {
    await imported(path, stating.replace("public", "restricted"));
    const held = await entry("event", "walk");
    writeFileSync(join(folder, path), silent);
    await sync.importEntities([path]);

    await saved({ ...held, visibility: "public" });

    expect(fileOf(path)).toContain(LINE);
    expect(conflicts).toEqual([]);
  });

  test("stays public, its file as written and its author told, when its header takes no line", async () => {
    const braces = (fields: string): string =>
      `---\n{ title: Harbor walk, start: "2030-05-07T14:00:00+02:00"${fields} }\n---\nBring something warm.\n`;
    await imported(path, braces(", visibility: public"));
    const { updated } = await silentRow("event", "walk");
    writeFileSync(join(folder, path), braces(""));

    const first = await sync.importEntities([path]);
    await store.service.rewriteStoredForms();
    await writtenBack();
    const second = await sync.importEntities([path]);
    await writtenBack();

    expect(first.issues).toEqual([
      { path, message: expect.stringContaining("Add “visibility: public”") },
    ]);
    expect(second).toMatchObject({ imported: 0, issues: first.issues });
    expect(fileOf(path)).toBe(braces(""));
    expect(await entry("event", "walk")).toMatchObject({
      visibility: "public",
      updated,
    });

    // An edit is an edit as ever, and the line its author adds settles it.
    const edited = braces("").replace("warm", "dry");
    await imported(path, edited);
    expect(fileOf(path)).toBe(edited);
    expect(await entry("event", "walk")).toMatchObject({
      visibility: "public",
      content: expect.stringContaining("dry"),
    });
    const settled = await imported(path, braces(", visibility: public"));
    expect(settled.issues).toEqual([]);
    expect(conflicts).toEqual([]);
  });

  test("gains it when its entry holds text an earlier release stored without a place", async () => {
    const decision = (line: string): string =>
      `---\nstatus: "active"\n${line}---\n# Meet on Mondays\n\nIt suits everyone.\n\n## People\n\n### Decided by\n\n- Mira\n`;
    const at = "decision/mondays.md";
    await imported(at, decision(LINE));
    const { updated } = await silentRow("decision", "mondays", decision(""));
    writeFileSync(join(folder, at), decision(""));

    await sync.importEntities([at]);
    await store.service.rewriteStoredForms();
    await writtenBack();
    await sync.importEntities([at]);

    expect(fileOf(at)).toBe(decision(LINE));
    expect(await entry("decision", "mondays")).toMatchObject({
      visibility: "public",
      content: decision(""),
      updated,
    });
    expect(conflicts).toEqual([]);
  });
});

// These types have always left a file whose text does not read as their
// sections where it is. Others set such a file aside; see Quarantine.
test.each(["faq", "quiz-result", "seminar", "site-info", "swot"])(
  "a %s file whose text does not read as its sections stays where it is, and is listed",
  async (type) => {
    const { path, text } = goldenFile(type, (golden) =>
      golden.trimEnd().concat("\n\n## My own notes\n\nCall Mira.\n"),
    );

    const result = await imported(path, text);

    expect(result).toMatchObject({ imported: 0, quarantined: 0, failed: 1 });
    expect(result.errors).toEqual([
      { path, error: expect.stringMatching(/left as written.*My own notes/u) },
    ]);
    expect(fileOf(path)).toBe(text);
  },
);
