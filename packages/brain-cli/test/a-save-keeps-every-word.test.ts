import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  type BaseEntity,
  contentOfYamlFile,
  isEntityValidationError,
} from "@brains/entity-service";
import {
  generateMarkdown,
  readMarkdownFrontmatter,
} from "@brains/utils/markdown-frontmatter";
import { isRecord } from "@brains/utils/is-record";
import {
  canonicalEntityStore,
  type CanonicalEntityStore,
} from "./helpers/canonical-entity-store";

/**
 * The brain never answers that it saved an entry while dropping words a
 * person wrote in it. Every text type's golden document, and the body a new
 * one opens with, gets loose text at every place a person can type: above
 * the first heading, under each heading, between items and after the last.
 * Each word is then in what is stored, or the save is refused and says why.
 */

const GOLDEN = join(import.meta.dir, "fixtures", "stored-form");

const LOOSE = "Qualoose wordling tarrywhile";

/** Loose text, in each form a person types it. */
const FORMS: Record<string, string> = {
  "a paragraph": `${LOOSE}.`,
  "a list": `- ${LOOSE}`,
  "a quote": `> ${LOOSE}`,
  "a small heading": `#### ${LOOSE}\n\nAnd ${LOOSE} under it.`,
  "a page heading": `# ${LOOSE}\n\nAnd ${LOOSE} under it.`,
  "a comment": `<!-- ${LOOSE} -->`,
};

const textOf = (type: string, file: string): string | undefined => {
  const path = join(GOLDEN, type, file);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
};

/** A type's golden document as it is stored; a YAML type's, its header. */
function goldenOf(type: string): string | undefined {
  const yaml = textOf(type, "current.yaml");
  return yaml === undefined
    ? textOf(type, "current.md")
    : contentOfYamlFile(yaml);
}

const types = readdirSync(GOLDEN)
  .filter((type) => goldenOf(type) !== undefined)
  .sort();

/** The lines a block can be put at: around each heading and each blank line. */
function places(body: string): number[] {
  const lines = body.split("\n");
  const fenced = lines.reduce<boolean[]>((state, line, index) => {
    const before = state[index - 1] ?? false;
    return [...state, /^\s*(```|~~~)/u.test(line) ? !before : before];
  }, []);
  return [
    ...new Set([
      0,
      ...lines.flatMap((line, index) => {
        if (fenced[index]) return [];
        if (/^#{1,6}\s/u.test(line)) return [index, index + 1];
        return line.trim() === "" ? [index] : [];
      }),
      lines.length,
    ]),
  ];
}

const wordsOf = (text: string): string[] =>
  text
    .normalize("NFC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** The words of a body a stored document does not hold, each as often as it was written. */
function missingWords(body: string, stored: string): string[] {
  const held = wordsOf(stored).reduce(
    (times, word) => times.set(word, (times.get(word) ?? 0) + 1),
    new Map<string, number>(),
  );
  return wordsOf(body).filter((word) => {
    const left = held.get(word) ?? 0;
    held.set(word, left - 1);
    return left <= 0;
  });
}

let store: CanonicalEntityStore;

beforeAll(async () => {
  store = await canonicalEntityStore();
}, 60_000);

afterAll(async () => {
  await store.close();
});

interface Outcome {
  place: number;
  form: string;
  /** The words lost by a save that was answered as done. */
  lost: string[];
  /** Why it was refused; undefined when it was saved. */
  refused?: string;
}

/** Save a document with the text in it, and say what became of its words. */
async function saving(
  type: string,
  body: string,
  write: () => Promise<unknown>,
  id: string,
): Promise<Pick<Outcome, "lost" | "refused">> {
  try {
    await write();
  } catch (error) {
    if (!isEntityValidationError(error)) throw error;
    return {
      lost: [],
      refused: error instanceof Error ? error.message : String(error),
    };
  }
  const row = await store.stored(type, id);
  return { lost: missingWords(body, row?.content ?? "") };
}

test("a field changed on its own replaces the words its body states it in", async () => {
  const golden = goldenOf("guide") ?? "";
  const at = { entityType: "guide", id: "fields-alone" };
  await store.service.createEntityFromMarkdown({
    input: { ...at, markdown: golden },
  });
  const held = await store.service.getEntity({
    ...at,
    visibilityScope: "restricted",
    source: true,
  });
  if (!held) throw new Error("No guide");

  await store.service.updateEntity({
    entity: {
      ...held,
      metadata: { ...held.metadata, for: "Say it once, here." },
    },
    options: { contentForm: "document" },
  });

  const row = await store.stored(at.entityType, at.id);
  expect(row?.content).toContain("## For\n\nSay it once, here.\n");
  expect(row?.content).not.toContain("locked in client work");
});

describe.each(types)("%s", (type) => {
  const golden = goldenOf(type) ?? "";
  const id = (textOf(type, "id.txt") ?? "").trim();
  const { data, content } = readMarkdownFrontmatter(golden);
  const header = isRecord(data) ? data : {};
  const document = (body: string): string =>
    Object.keys(header).length > 0 ? generateMarkdown(header, body) : body;

  /** The body with the text put at every place, in every form. */
  const written = (
    body: string,
  ): { place: number; form: string; body: string }[] => {
    const lines = body.split("\n");
    return places(body).flatMap((place) =>
      Object.entries(FORMS).map(([form, text]) => ({
        place,
        form,
        body: [
          ...lines.slice(0, place),
          "",
          text,
          "",
          ...lines.slice(place),
        ].join("\n"),
      })),
    );
  };

  const remove = (): Promise<unknown> =>
    store.service.deleteEntity({ entityType: type, id });

  const outcomes = (
    bodies: ReturnType<typeof written>,
    write: (markdown: string) => Promise<unknown>,
  ): Promise<Outcome[]> =>
    bodies.reduce<Promise<Outcome[]>>(async (previous, { body, ...at }) => {
      const before = await previous;
      const outcome = await saving(type, body, () => write(document(body)), id);
      return [...before, { ...at, ...outcome }];
    }, Promise.resolve([]));

  const create = async (markdown: string): Promise<void> => {
    await remove();
    await store.service.createEntityFromMarkdown({
      input: { entityType: type, id, markdown },
    });
  };

  test("a new entry keeps every word, or is refused", async () => {
    const template = store.bodyTemplate(type);
    const answered = await outcomes(
      [...written(content), ...(template.trim() ? written(template) : [])],
      create,
    );

    expect(answered.filter(({ lost }) => lost.length > 0)).toEqual([]);
    // A refusal says something a person can act on.
    expect(
      answered.filter(
        ({ refused }) =>
          refused !== undefined && !/[“".][^“"]{3,}/u.test(refused),
      ),
    ).toEqual([]);
  }, 60_000);

  test("an edit of a stored one keeps every word, or is refused", async () => {
    await create(golden);

    const answered = await outcomes(
      written(content).filter(({ form }) => form === "a paragraph"),
      async (markdown) => {
        const entity = await store.service.getEntity({
          entityType: type,
          id,
          visibilityScope: "restricted",
          source: true,
        });
        if (!entity) throw new Error(`No ${type} ${id}`);
        await store.service.updateEntity({
          entity: {
            ...entity,
            ...store.service.deserializeEntity(markdown, type),
            id,
            entityType: type,
            content: markdown,
          },
          options: { contentForm: "document" },
        });
      },
    );

    expect(answered.filter(({ lost }) => lost.length > 0)).toEqual([]);
  }, 60_000);

  /**
   * A document as its type reads it; none for one it cannot read, or write
   * again: that is no entry, whoever wrote it.
   */
  const readAs = (markdown: string): Partial<BaseEntity> | undefined => {
    try {
      const read = store.service.deserializeEntity(markdown, type);
      const at = "2026-01-01T00:00:00.000Z";
      store.service.serializeEntity({
        contentHash: "",
        metadata: {},
        visibility: "restricted",
        created: at,
        updated: at,
        ...read,
        id,
        entityType: type,
        content: markdown,
      });
      return read;
    } catch {
      return undefined;
    }
  };

  test("a document the brain wrote itself is stored, fitted to the type", async () => {
    const answered = await outcomes(written(content), async (markdown) => {
      await remove();
      await store.service.createEntityFromMarkdown({
        input: { entityType: type, id, markdown },
        options: { bodyWrittenBy: "brain" },
      });
    });
    const bodies = written(content);

    expect(
      answered.filter(
        ({ refused }, index) =>
          refused !== undefined &&
          readAs(document(bodies[index]?.body ?? "")) !== undefined,
      ),
    ).toEqual([]);
  }, 60_000);

  test.each([
    ["as it is stored", true],
    ["as an ordinary read hands it back", false],
  ])(
    "an older one keeps its text when only its readers change, %s",
    async (_, source) => {
      await create(golden);
      const older = written(content).filter(
        ({ body }) => readAs(document(body)) !== undefined,
      );

      const answered = await outcomes(older, async (markdown) => {
        await store.storeAsBefore(
          type,
          id,
          markdown,
          readAs(markdown)?.metadata,
        );
        const entity = await store.service.getEntity({
          entityType: type,
          id,
          visibilityScope: "restricted",
          source,
        });
        if (!entity) throw new Error(`No ${type} ${id}`);
        await store.service.updateEntity({
          entity: {
            ...entity,
            visibility:
              entity.visibility === "restricted" ? "shared" : "restricted",
          },
          ...(source && { options: { contentForm: "document" as const } }),
        });
      });

      expect(
        answered.filter(
          ({ lost, refused }) =>
            lost.length > 0 ||
            (refused !== undefined && !refused.includes("is always")),
        ),
      ).toEqual([]);
    },
    60_000,
  );
});
