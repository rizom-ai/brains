import { afterEach, describe, expect, test } from "bun:test";
import blogPackage from "@brains/blog";
import {
  buildGenerationStubEntity,
  failedGeneration,
  heldFromPublic,
  type BaseEntity,
  type ContentVisibility,
  type EntityGrouping,
} from "@brains/entity-service";
import notePackage from "@brains/note";
import type { PluginPackageDefinition } from "@brains/plugins";
import refinedNotePackage from "@brains/refined-note";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * What a person writes in an entry the brain could not write, on the brain's
 * own entity store and with the types a brain has: a post, a note and a
 * refined note, saved as a body alone, as chat does, or as a whole document,
 * as Studio and a file do.
 */

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

const projects: EntityGrouping = {
  key: "projects",
  label: "Projects",
  field: "projects",
  types: ["refined-note"],
  multiple: false,
  values: ["Lighthouse"],
};

const packages: Record<string, [PluginPackageDefinition, string, string]> = {
  note: [notePackage, "@brains/note", "note"],
  post: [blogPackage, "@brains/blog", "blog"],
  "refined-note": [refinedNotePackage, "@brains/refined-note", "refined-note"],
};

/** A brain that could not write an entry somebody asked for. */
async function failed(
  entityType: string,
  visibility: ContentVisibility,
): Promise<DeclaredEntityStore> {
  const definition = packages[entityType];
  if (!definition) throw new Error(`No package for ${entityType}`);
  const refined = entityType === "refined-note";
  const opened = await declaredEntityStore(
    ...definition,
    { requiresGroupingMembership: refined },
    [],
    {},
    (registry) => {
      if (refined) registry.registerGrouping(projects);
    },
  );
  stores.push(opened);
  const registry = opened.shell.getEntityRegistry();
  // The type's checks read the groupings off the shell's one registry.
  registry.getGroupings = (): EntityGrouping[] => (refined ? [projects] : []);
  const stub = buildGenerationStubEntity(registry, {
    entityType,
    id: "harvest",
    title: "Harvest",
    visibility,
  });
  if (!stub) throw new Error(`No placeholder for ${entityType}`);
  await opened.service.createEntity({
    entity: stub,
    options: { generationStub: "generation" },
  });
  const failure = failedGeneration(
    await read(opened, entityType),
    "No reply",
    registry.getAdapter(entityType),
  );
  if (!failure) throw new Error("Nothing to fail");
  await opened.service.updateEntity({
    entity: failure,
    options: { generationFailure: true },
  });
  return opened;
}

async function read(
  opened: DeclaredEntityStore,
  entityType: string,
): Promise<BaseEntity> {
  const entity = await opened.service.getEntity({
    entityType,
    id: "harvest",
    visibilityScope: "restricted",
  });
  if (!entity) throw new Error("The entry is gone");
  return entity;
}

/** Save the text alone, or in the document as it is stored. */
async function write(
  opened: DeclaredEntityStore,
  entityType: string,
  text: string,
  form: "body" | "document",
): Promise<string | undefined> {
  const stored = (await opened.stored(entityType, "harvest"))?.content ?? "";
  await opened.service.updateEntity({
    entity: {
      ...(await read(opened, entityType)),
      content: form === "body" ? text : `${stored.trimEnd()}\n${text}`,
    },
    options: { contentForm: form },
  });
  return (await opened.stored(entityType, "harvest"))?.content;
}

/** What visitors of the site can read, or find. */
async function shown(
  opened: DeclaredEntityStore,
  entityType: string,
): Promise<string[]> {
  const listed = await opened.service.listEntities({
    entityType,
    options: { publishedOnly: true, filter: { visibilityScope: "public" } },
  });
  const found = await opened.service.search({
    query: "apples",
    options: { publishedOnly: true, visibilityScope: "public" },
  });
  return [...listed, ...found.map(({ entity }) => entity)].map(({ id }) => id);
}

/** Whether what somebody wrote is held back from everyone, as Studio asks. */
async function held(
  opened: DeclaredEntityStore,
  entityType: string,
): Promise<boolean> {
  const entity = await opened.service.getEntityRaw({
    entityType,
    id: "harvest",
    visibilityScope: "restricted",
    source: true,
  });
  if (!entity) throw new Error("The entry is gone");
  const { frontmatterSchema } = opened.shell
    .getEntityRegistry()
    .getAdapter(entityType);
  return heldFromPublic(entity, frontmatterSchema);
}

describe.each(["body", "document"] as const)(
  "text a person writes in what the brain could not write, as a %s",
  (form) => {
    test("makes a post a draft, whoever may read it", async () => {
      const opened = await failed("post", "public");

      const content = await write(opened, "post", "The apples are in.", form);

      expect(content).toContain("status: draft\n");
      expect(content).not.toContain("No reply");
      expect(content).toContain("The apples are in.");
      expect((await read(opened, "post")).metadata).toMatchObject({
        status: "draft",
      });
      expect(await shown(opened, "post")).toEqual([]);
      expect(await held(opened, "post")).toBe(false);
    });

    test("makes a post a draft whose title was changed before", async () => {
      const opened = await failed("post", "public");
      const stored = await read(opened, "post");
      await opened.service.updateEntity({
        entity: {
          ...stored,
          metadata: { ...stored.metadata, title: "Autumn" },
        },
      });

      const content = await write(opened, "post", "The apples are in.", form);

      expect(content).toContain("title: Autumn\n");
      expect(content).toContain("status: draft\n");
      expect(content).not.toContain("No reply");
    });

    test("makes a note a note like any other, once it is not public", async () => {
      const opened = await failed("note", "shared");

      expect(await write(opened, "note", "The apples are in.", form)).toBe(
        "---\ntitle: Harvest\nvisibility: shared\n---\nThe apples are in.\n",
      );
      expect((await read(opened, "note")).metadata).toEqual({
        title: "Harvest",
        titleStated: true,
      });
    });

    test("keeps a public note off the site until its author shows it", async () => {
      const opened = await failed("note", "public");
      const save = async (visibility: ContentVisibility): Promise<unknown> => {
        await opened.service.updateEntity({
          entity: { ...(await read(opened, "note")), visibility },
        });
        return (await read(opened, "note")).metadata["status"];
      };

      expect(await held(opened, "note")).toBe(false);
      const content = await write(opened, "note", "The apples are in.", form);
      expect(content).toContain("status: failed\n");
      expect(content).toContain("The apples are in.");
      expect(await shown(opened, "note")).toEqual([]);
      expect(await held(opened, "note")).toBe(true);

      expect(await save("shared")).toBeUndefined();
      expect(await shown(opened, "note")).toEqual([]);
      expect(await held(opened, "note")).toBe(false);

      expect(await save("public")).toBeUndefined();
      expect(await shown(opened, "note")).toEqual(["harvest", "harvest"]);
      expect(await held(opened, "note")).toBe(false);
    });
  },
);

test("asks of a refined note a person writes what any save of one is asked", async () => {
  const opened = await failed("refined-note", "shared");
  const save = async (fields: string): Promise<void> => {
    await opened.service.updateEntity({
      entity: {
        ...(await read(opened, "refined-note")),
        content: `---\ntitle: Harvest\n${fields}status: failed\nerror: No reply\nvisibility: shared\n---\nThe apples are in.`,
      },
      options: { contentForm: "document" },
    });
  };

  await expect(save("")).rejects.toThrow(
    "A refined note says in one sentence what it is",
  );
  await expect(save("summary: The apples are in.\n")).rejects.toThrow(
    "belongs to at least one of: Projects",
  );

  await save("summary: The apples are in.\nprojects:\n  - Lighthouse\n");
  expect((await read(opened, "refined-note")).metadata).not.toHaveProperty(
    "status",
  );
});
