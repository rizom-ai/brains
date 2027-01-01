import {
  afterEach,
  describe,
  expect,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
import type { EntityGrouping, EntityRegistry } from "@brains/entity-service";
import notePackage from "@brains/note";
import refinedNotePackage from "@brains/refined-note";
import { PermissionService } from "@brains/templates";
import { createMockProgressReporter } from "@brains/test-utils";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";
import { declaredType } from "./helpers/declared-type";

/**
 * The declared refined notes on the brain's own entity store: a refined
 * note is stored as its title and summary over its body, is refused without
 * them, and, where a grouping applies to it, is refused unless its file
 * states a value in one. What the generation writes is placed in the
 * grouping the brain chooses, and the field is kept in the stored file.
 */

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

// A closed grouping the refined notes take part in.
const projects: EntityGrouping = {
  key: "projects",
  label: "Projects",
  field: "projects",
  types: ["refined-note"],
  multiple: false,
  values: ["Lighthouse", "Harbour"],
};

let reply: unknown;
let choice: unknown;

async function store(
  groupings: readonly EntityGrouping[] = [],
): Promise<DeclaredEntityStore> {
  const opened = await declaredEntityStore(
    refinedNotePackage,
    "@brains/refined-note",
    "refined-note",
    (entityType) =>
      entityType === "refined-note"
        ? {
            projectionSourceRole: "primary",
            supersedesSources: ["note"],
            requiresGroupingMembership: true,
          }
        : { projectionSourceRole: "primary", markdownImport: true },
    [],
    {},
    (registry: EntityRegistry): void => {
      // The declared note, as the canonical brain installs it.
      const note = declaredType(notePackage, "@brains/note", "note");
      registry.registerEntityType("note", note.schema, note.adapter);
      groupings.forEach((grouping) => registry.registerGrouping(grouping));
    },
  );
  // The type's checks read the groupings off the shell's one registry.
  opened.shell.getEntityRegistry().getGroupings = (): EntityGrouping[] => [
    ...groupings,
  ];
  opened.shell.generateContent = async (): Promise<unknown> => reply;
  opened.shell.generateObject = async <T>(
    _prompt: string,
    schema: { parse(input: unknown): T },
  ): Promise<{ object: T }> => ({ object: schema.parse(choice) });
  stores.push(opened);
  return opened;
}

async function imported(
  opened: DeclaredEntityStore,
  id: string,
  markdown: string,
): Promise<string | undefined> {
  await opened.service.createEntityFromMarkdown({
    input: { entityType: "refined-note", id, markdown },
  });
  return (await opened.stored("refined-note", id))?.content;
}

/** A generation the package queued for itself, as the runtime queues it. */
async function generate(
  opened: DeclaredEntityStore,
  input: { sourceEntityType: string; sourceEntityIds: string[] },
  entityId?: string,
  queuedIds = input.sourceEntityIds,
): Promise<unknown> {
  const handler = opened.shell
    .getJobQueueService()
    .getHandler("refined-note:generation");
  if (!handler) throw new Error("No refined note generation");
  return handler.process(
    handler.validateAndParse({
      authority: {
        actor: { kind: "service", serviceId: "refined-note" },
        permissionCeiling: opened.shell
          .getPermissionService()
          .determineUserLevel("service", "refined-note"),
      },
      input,
      source: { entityType: input.sourceEntityType, ids: queuedIds },
      byPackage: true,
      ...(entityId !== undefined && { entityId }),
    }),
    "job-under-test",
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

async function looseNote(opened: DeclaredEntityStore): Promise<void> {
  await opened.service.createEntityFromMarkdown({
    input: {
      entityType: "note",
      id: "dashboard",
      markdown: "Sam stopped using the dashboard after a week.",
    },
  });
}

// Bodies that open with a `---` block: each is text, never a header.
const bodies = [
  ["a block of key: value lines", "---\nkey: value\n---\nAfter the block."],
  [
    "a block naming a title and a status",
    "---\ntitle: Smuggled\nstatus: published\n---\nAfter the block.",
  ],
  [
    "a horizontal rule and a later rule",
    "---\n\nPart one.\n\n---\n\nPart two.",
  ],
  ["a ---js line", "---js\nconsole.log(1)\n---\nAfter."],
  ["an empty block", "---\n---\nAfter the empty block."],
] as const;

const refined = [
  "---",
  "title: Push beats pull",
  "summary: People use what comes to them.",
  "---",
  "The worked-out argument.",
  "",
].join("\n");

describe("the declared refined notes on the entity store", () => {
  test("stores a refined note as its title and summary over its body", async () => {
    const opened = await store();

    expect(await imported(opened, "push-beats-pull", refined)).toBe(refined);
  });

  test.each([
    ["no summary", "---\ntitle: Push beats pull\n---\nThe argument."],
    ["no title", "---\nsummary: People use what comes.\n---\nThe argument."],
    ["no frontmatter", "The argument."],
  ])("refuses a file with %s", async (_case, markdown) => {
    const opened = await store();

    await expect(imported(opened, "push-beats-pull", markdown)).rejects.toThrow(
      "Invalid entity data for refined-note",
    );
    expect(await opened.stored("refined-note", "push-beats-pull")).toBeNull();
  });
});

describe("a refined note where a grouping applies", () => {
  test("is refused when its file states a value in none", async () => {
    const opened = await store([projects]);

    await expect(imported(opened, "push-beats-pull", refined)).rejects.toThrow(
      "A refined-note belongs to at least one of: Projects.",
    );
    expect(await opened.stored("refined-note", "push-beats-pull")).toBeNull();
  });

  // A declared type's read hands back its body alone, and an update sends
  // the body back: its membership is the stored header's, kept as stored.
  test.each([...bodies, ["no block", "The rewritten argument."]])(
    "takes an update of its body alone that opens with %s",
    async (_case, body) => {
      const opened = await store([projects]);
      const placed = refined.replace(
        "---\nThe worked-out",
        "projects:\n  - Lighthouse\n---\nThe worked-out",
      );
      await imported(opened, "push-beats-pull", placed);
      const read = await opened.service.getEntity({
        entityType: "refined-note",
        id: "push-beats-pull",
      });
      if (!read) throw new Error("The refined note was not stored");

      await opened.service.updateEntity({ entity: { ...read, content: body } });

      const stored = await opened.stored("refined-note", "push-beats-pull");
      expect(stored?.content).toContain("projects:\n  - Lighthouse\n");
      expect(
        (
          await opened.service.getEntity({
            entityType: "refined-note",
            id: "push-beats-pull",
          })
        )?.content,
      ).toBe(body);
    },
  );

  // A whole document handed in, as an editor saves one: its header is read,
  // and the body under it is text, whatever it opens with.
  test.each(bodies)(
    "takes a whole document whose body opens with %s",
    async (_case, body) => {
      const opened = await store([projects]);
      const placed = refined.replace(
        "---\nThe worked-out",
        "projects:\n  - Lighthouse\n---\nThe worked-out",
      );
      await imported(opened, "push-beats-pull", placed);
      const read = await opened.service.getEntity({
        entityType: "refined-note",
        id: "push-beats-pull",
      });
      if (!read) throw new Error("The refined note was not stored");
      const document = [
        "---",
        "title: Push beats pull",
        "summary: Retitled in the editor.",
        "projects:",
        "  - Harbour",
        "---",
        body,
        "",
      ].join("\n");

      await opened.service.updateEntity({
        entity: { ...read, content: document },
        options: { contentForm: "document" },
      });

      expect(
        (await opened.stored("refined-note", "push-beats-pull"))?.content,
      ).toBe(document);
    },
  );

  test("is stored with its membership in the file", async () => {
    const opened = await store([projects]);
    const placed = refined.replace(
      "---\nThe worked-out",
      "projects:\n  - Lighthouse\n---\nThe worked-out",
    );

    expect(await imported(opened, "push-beats-pull", placed)).toBe(placed);
  });
});

describe("the declared refined note generation on the entity store", () => {
  const written = {
    title: "Push beats pull",
    summary: "People use what comes to them.",
    body: "The worked-out argument.",
  };

  test("writes the title and summary into the file, over the body", async () => {
    const opened = await store();
    await looseNote(opened);
    reply = written;

    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: ["dashboard"],
      }),
    ).toMatchObject({ success: true, entityId: "push-beats-pull" });

    expect(
      (await opened.stored("refined-note", "push-beats-pull"))?.content,
    ).toBe(refined);
    const original = await opened.stored("note", "dashboard");
    expect(original?.content).toContain(
      "supersededBy: refined-note/push-beats-pull",
    );
    expect(original?.content).toContain(
      "Sam stopped using the dashboard after a week.",
    );
    expect(JSON.parse(original?.metadata ?? "{}")).toMatchObject({
      superseded: true,
    });
    expect(
      await opened.service.listEntities({
        entityType: "note",
        options: { filter: { currentOnly: true } },
      }),
    ).toEqual([]);
    expect(
      await opened.service.listEntities({
        entityType: "note",
        options: { filter: { metadata: { superseded: true } } },
      }),
    ).toHaveLength(1);
  });

  test("refuses a queued source list that differs from the prompt", async () => {
    const opened = await store();
    await looseNote(opened);
    const model = spyOn(opened.shell, "generateContent");
    expect(
      await generate(
        opened,
        { sourceEntityType: "note", sourceEntityIds: ["dashboard"] },
        undefined,
        ["another-note"],
      ),
    ).toMatchObject({
      success: false,
      error: expect.stringContaining("source list"),
    });
    expect(model).not.toHaveBeenCalled();
  });

  test("does not put an unreadable note in the prompt or the result", async () => {
    const opened = await store();
    const source = { entityType: "note", id: "dashboard" };
    await opened.service.createEntityFromMarkdown({
      input: {
        ...source,
        markdown: "Private input.",
        visibility: "restricted",
      },
    });
    const model = spyOn(opened.shell, "generateContent");
    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: [source.id],
      }),
    ).toMatchObject({
      success: false,
      error: "Note not found: dashboard",
    });
    expect(model).not.toHaveBeenCalled();
    expect(await opened.stored("refined-note", "push-beats-pull")).toBeNull();
  });

  test("honors a tighter source visibility set while placing the new note", async () => {
    const opened = await store([projects]);
    await looseNote(opened);
    reply = written;
    const source = { entityType: "note", id: "dashboard" };
    opened.shell.generateObject = async <T>(
      _prompt: string,
      schema: { parse(input: unknown): T },
    ): Promise<{ object: T }> => {
      const note = await opened.service.getEntity(source);
      if (!note) throw new Error("Missing note");
      await opened.service.updateEntity({
        entity: { ...note, visibility: "restricted" },
      });
      return {
        object: schema.parse({ grouping: "projects", value: "Harbour" }),
      };
    };
    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: [source.id],
      }),
    ).toMatchObject({ success: false });
    const target = { entityType: "refined-note", id: "push-beats-pull" };
    expect(await opened.service.getEntity(target)).toBeNull();
    expect(
      await opened.service.getEntity({
        ...target,
        visibilityScope: "restricted",
      }),
    ).toMatchObject({ visibility: "restricted" });
  });

  test.each(["removed", "made public"] as const)(
    "keeps the result restricted when the private input is %s during generation",
    async (change) => {
      const opened = await store();
      const { service, shell } = opened;
      shell.getPermissionService = (): PermissionService =>
        new PermissionService({ admins: ["service:refined-note"] });
      await looseNote(opened);
      const secret = "Nobody opens the weekly digest.";
      const source = { entityType: "note", id: "digest" };
      await service.createEntityFromMarkdown({
        input: { ...source, markdown: secret, visibility: "restricted" },
      });
      const target = {
        entityType: "refined-note",
        id: change === "removed" ? "allocated" : "push-beats-pull",
      };
      if (change === "removed") {
        const stub = shell
          .getEntityRegistry()
          .getAdapter(target.entityType)
          .buildStub?.({ id: target.id, title: "Dashboard" });
        if (!stub) throw new Error("Missing stub");
        await service.createEntity({
          entity: { ...target, ...stub },
          options: { generationStub: "generation" },
        });
      }
      shell.generateContent = async ({ prompt }): Promise<unknown> => {
        expect(prompt).toContain(secret);
        if (change === "removed") await service.deleteEntity(source);
        else {
          const note = await service.getEntity({
            ...source,
            visibilityScope: "restricted",
          });
          if (!note) throw new Error("Missing private note");
          await service.updateEntity({
            entity: {
              ...note,
              visibility: "public",
              content: "Public replacement.",
            },
          });
        }
        return { ...written, body: secret };
      };
      const result = await generate(
        opened,
        {
          sourceEntityType: "note",
          sourceEntityIds: ["dashboard", "digest"],
        },
        change === "removed" ? target.id : undefined,
      );
      expect(result).toMatchObject({
        success: false,
        error: expect.stringContaining("changed since it was read"),
      });
      expect(await service.getEntity(target)).toBeNull();
      expect(
        await service.getEntity({ ...target, visibilityScope: "shared" }),
      ).toBeNull();
      expect(
        await service.getEntity({ ...target, visibilityScope: "restricted" }),
      ).toMatchObject({ visibility: "restricted", content: secret });
      const original = await service.getEntity({
        entityType: "note",
        id: "dashboard",
      });
      expect(original?.metadata["superseded"]).toBe(true);
      expect(original?.metadata).not.toHaveProperty("supersededBy");
    },
  );

  test.each([
    "during generation",
    "at the history write",
    "before retry",
  ] as const)("keeps an identical note recreated %s current", async (when) => {
    const opened = await store();
    const { service, shell } = opened;
    const source = { entityType: "note", id: "dashboard" };
    const input = { sourceEntityType: "note", sourceEntityIds: [source.id] };
    await looseNote(opened);
    await opened.setCreated(source.entityType, source.id, Date.now() - 1000);
    const before = await service.getEntityWriteSnapshot(source);
    const recreate = async (): Promise<void> => {
      await service.deleteEntity(source);
      await looseNote(opened);
      const after = await service.getEntityWriteSnapshot(source);
      expect(after?.revision).toBe(before?.revision);
      expect(after?.entity.created).not.toBe(before?.entity.created);
    };
    shell.generateContent = async (): Promise<unknown> => {
      if (when === "during generation") await recreate();
      return written;
    };
    const apply = service.applyEntityMutationOnce.bind(service);
    const write = spyOn(service, "applyEntityMutationOnce").mockImplementation(
      async (mutation) => {
        if (mutation.receipt.namespace === "generation.source-superseded") {
          if (when === "before retry") throw new Error("interrupted");
          if (when === "at the history write") await recreate();
        }
        return apply(mutation);
      },
    );
    let result: unknown;
    try {
      result = await generate(opened, input);
    } finally {
      write.mockRestore();
    }
    if (when === "before retry") {
      expect(result).toMatchObject({
        success: false,
        error: expect.stringContaining("interrupted"),
      });
      await recreate();
      result = await generate(opened, input);
    }
    expect(result).toMatchObject({
      success: false,
      error: expect.stringContaining("could not mark as history"),
    });
    expect((await service.getEntity(source))?.metadata).not.toHaveProperty(
      "superseded",
    );
    expect(
      (await opened.stored("refined-note", "push-beats-pull"))?.content,
    ).toBe(refined);
  });

  test("a retry finishes interrupted history updates just once, using the saved source version", async () => {
    const opened = await store();
    await looseNote(opened);
    reply = written;
    const input = { sourceEntityType: "note", sourceEntityIds: ["dashboard"] };
    const apply = opened.service.applyEntityMutationOnce.bind(opened.service);
    const interrupted = spyOn(
      opened.service,
      "applyEntityMutationOnce",
    ).mockImplementation(async (write) => {
      if (
        write.operation === "update" &&
        write.request.entity.entityType === "note"
      )
        throw new Error("interrupted");
      return apply(write);
    });
    try {
      expect(await generate(opened, input)).toMatchObject({
        success: false,
        error: expect.stringContaining("interrupted"),
      });
    } finally {
      interrupted.mockRestore();
    }
    const saved = { success: true, entityId: "push-beats-pull" };
    expect(await generate(opened, input)).toMatchObject(saved);
    expect((await opened.stored("note", "dashboard"))?.content).toContain(
      "superseded: true",
    );
    await opened.service.deleteEntity({ entityType: "note", id: "dashboard" });
    await looseNote(opened);
    expect(await generate(opened, input)).toMatchObject(saved);
    expect((await opened.stored("note", "dashboard"))?.content).not.toContain(
      "superseded",
    );
  });

  test("keeps authored frontmatter and incoming links when marking history", async () => {
    const opened = await store();
    await opened.service.createEntityFromMarkdown({
      input: {
        entityType: "note",
        id: "dashboard",
        markdown: "---\ntitle: Original\nproject: Launch\n---\nOriginal text",
      },
    });
    await opened.service.createEntityFromMarkdown({
      input: {
        entityType: "note",
        id: "index",
        markdown: "See [[note/dashboard]] and [[dashboard|original]].",
      },
    });
    const before = await opened.stored("note", "index");
    reply = written;
    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: ["dashboard"],
      }),
    ).toMatchObject({ success: true });
    const source = await opened.stored("note", "dashboard");
    expect(source?.content).toContain("title: Original");
    expect(source?.content).toContain("project: Launch");
    expect(source?.content).toContain("superseded: true");
    expect(await opened.stored("note", "index")).toEqual(before);
  });

  test("places what it wrote in the grouping the brain chooses", async () => {
    const opened = await store([projects]);
    await looseNote(opened);
    reply = written;
    choice = { grouping: "projects", value: "Lighthouse" };

    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: ["dashboard"],
      }),
    ).toMatchObject({ success: true, entityId: "push-beats-pull" });

    expect(
      (await opened.stored("refined-note", "push-beats-pull"))?.content,
    ).toBe(
      // The membership is the generated document's header; the note's
      // own fields follow it (docs/external-plugin-authoring.md, The stored format).
      refined.replace("---\n", "---\nprojects:\n  - Lighthouse\n"),
    );
  });

  test("writes nothing when the brain chooses a value the grouping refuses", async () => {
    const opened = await store([projects]);
    await looseNote(opened);
    reply = written;
    choice = { grouping: "projects", value: "Tides" };

    expect(
      await generate(opened, {
        sourceEntityType: "note",
        sourceEntityIds: ["dashboard"],
      }),
    ).toMatchObject({
      success: false,
      error: expect.stringContaining("could not be placed in a grouping"),
    });

    expect(await opened.stored("refined-note", "push-beats-pull")).toBeNull();
    expect(await opened.stored("note", "dashboard")).not.toBeNull();
  });

  // The record it fills is read as stored: its membership is its header's,
  // and its body, whatever it opens with, is never read for one.
  test.each(bodies)(
    "keeps the membership of the record it fills, whose body opens with %s",
    async (_case, body) => {
      const opened = await store([projects]);
      await looseNote(opened);
      await imported(
        opened,
        "held",
        [
          "---",
          "title: Held",
          "summary: Already placed.",
          "projects:",
          "  - Lighthouse",
          "---",
          body,
          "",
        ].join("\n"),
      );
      reply = written;
      choice = { grouping: "projects", value: "Harbour" };

      expect(
        await generate(
          opened,
          { sourceEntityType: "note", sourceEntityIds: ["dashboard"] },
          "held",
        ),
      ).toMatchObject({ success: true, entityId: "held" });

      const stored = (await opened.stored("refined-note", "held"))?.content;
      expect(stored).toContain("projects:\n  - Lighthouse\n");
      expect(stored).not.toContain("Harbour");
    },
  );

  test("a failed refinement expires only its untouched allocation", async () => {
    const opened = await store([projects]);
    await looseNote(opened);
    const adapter = opened.shell.getEntityRegistry().getAdapter("refined-note");
    const stub = adapter.buildStub?.({
      id: "failed-allocation",
      title: "Dashboard",
    });
    if (!stub) throw new Error("Missing stub");
    await opened.service.createEntity({
      entity: { id: "failed-allocation", entityType: "refined-note", ...stub },
      options: { generationStub: "generation" },
    });
    reply = written;
    choice = { grouping: "projects", value: "Tides" };
    expect(
      await generate(
        opened,
        { sourceEntityType: "note", sourceEntityIds: ["dashboard"] },
        "failed-allocation",
      ),
    ).toMatchObject({ success: false });
    expect(
      (await opened.stored("refined-note", "failed-allocation"))?.content,
    ).toContain("status: failed");
    try {
      setSystemTime(Date.now() + 31 * 86400000);
      expect(
        await opened.service.expireGenerationStubs(async () => false),
      ).toBe(1);
    } finally {
      setSystemTime();
    }
    expect(await opened.stored("refined-note", "failed-allocation")).toBeNull();
    expect((await opened.stored("note", "dashboard"))?.content).toContain(
      "Sam stopped",
    );
  });

  test("fills system_generate's placeholder and places it", async () => {
    const opened = await store([projects]);
    await looseNote(opened);
    const adapter = opened.shell.getEntityRegistry().getAdapter("refined-note");
    const stub = adapter.buildStub?.({ id: "alloc", title: "Dashboard" });
    if (!stub) throw new Error("The refined note builds no stub");
    await opened.service.createEntity({
      entity: { id: "alloc", entityType: "refined-note", ...stub },
    });
    // The placeholder is stored though it belongs nowhere yet.
    expect((await opened.stored("refined-note", "alloc"))?.content).toContain(
      "status: generating",
    );
    reply = written;
    choice = { grouping: "projects", value: "Harbour" };

    expect(
      await generate(
        opened,
        { sourceEntityType: "note", sourceEntityIds: ["dashboard"] },
        "alloc",
      ),
    ).toMatchObject({ success: true, entityId: "alloc" });

    expect((await opened.stored("refined-note", "alloc"))?.content).toBe(
      refined.replace(
        "---\nThe worked-out",
        "projects:\n  - Harbour\n---\nThe worked-out",
      ),
    );
  });
});
