import { withKeptHereConsent } from "@brains/entity-service/kept-here-consent";
import { describe, it, expect, mock, spyOn, type Mock } from "bun:test";
import {
  persistImportEntity,
  type ImportPersistenceDeps,
} from "../src/lib/import-persistence";
import { createSilentLogger } from "@brains/test-utils";
import { createMockShell } from "@brains/plugins/test";
import {
  EntityWriteConflictError,
  type BaseEntity,
  type EntityServiceClient,
} from "@brains/plugins";
import { computeContentHash } from "@brains/utils/hash";
import type { ImportResult, RawEntity } from "../src/types";

function makeExistingEntity(
  visibility: BaseEntity["visibility"] = "restricted",
): BaseEntity {
  return {
    id: "note-1",
    entityType: "note",
    content: "# Note\n\nOld body.",
    visibility,
    metadata: {},
    created: "2025-01-01T00:00:00.000Z",
    updated: "2025-01-02T00:00:00.000Z",
    contentHash: "old-hash",
  };
}
function setup(
  existing: BaseEntity | null = null,
  config: ReturnType<EntityServiceClient["getEntityTypeConfig"]> = {},
): {
  deps: ImportPersistenceDeps;
  upsert: Mock<EntityServiceClient["upsertEntity"]>;
  result: ImportResult;
  entity(): BaseEntity;
  importFile(
    visibility?: BaseEntity["visibility"],
    content?: string,
  ): Promise<void>;
} {
  const entityService = createMockShell().getEntityService();
  const upsert = spyOn(entityService, "upsertEntity");
  spyOn(entityService, "getEntityTypeConfig").mockReturnValue(config);
  spyOn(entityService, "serializeEntity").mockImplementation(
    (entity) => `canonical:${entity.visibility}:${entity.content}`,
  );
  const deps = {
    entityService,
    logger: createSilentLogger(),
    quarantine: {
      isValidationError: (): boolean => false,
      quarantineInvalidFile: mock(async (): Promise<void> => {}),
      markAsRecoveredIfNeeded: mock(async (): Promise<void> => {}),
    },
    imageJobQueue: { syncPath: "/tmp/sync" },
    maxAssetImportBytes: 25 * 1024 * 1024,
  };
  const snapshot = existing
    ? { entity: existing, revision: "observed-revision" }
    : null;
  const result: ImportResult = {
    imported: 0,
    skipped: 0,
    failed: 0,
    quarantined: 0,
    quarantinedFiles: [],
    errors: [],
    jobIds: [],
  };
  const importFile = async (
    visibility?: BaseEntity["visibility"],
    content = "# Note\n\nUpdated body.",
  ): Promise<void> => {
    const raw: RawEntity = {
      entityType: "note",
      id: "note-1",
      content,
      created: new Date("2026-01-01T00:00:00Z"),
      updated: new Date("2026-01-02T00:00:00Z"),
    };
    await persistImportEntity(
      deps,
      raw,
      {
        entityType: "note",
        content,
        metadata: { title: "Note" },
        ...(visibility && { visibility }),
      },
      "note/note-1.md",
      result,
      snapshot,
    );
  };
  return {
    deps,
    upsert,
    result,
    importFile,
    entity: (): BaseEntity => {
      const call = upsert.mock.calls[0];
      if (!call) throw new Error("Import did not persist");
      return call[0].entity;
    },
  };
}

describe("persistImportEntity authority", () => {
  const note = { entityType: "note", id: "note-1" };
  it("persists an admitted metadata-only import without a second content-only skip", async () => {
    const existing = makeExistingEntity();
    const f = setup(existing);
    await f.importFile(undefined, existing.content);
    expect(f.entity().metadata).toEqual({ title: "Note" });
    expect(f.result.imported).toBe(1);
  });
  it("creates only while the admitted destination is absent", async () => {
    const f = setup();
    await f.importFile();
    expect(f.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        options: withKeptHereConsent(note, [], {
          persistenceOrigin: "directory-sync",
          conditionalWrite: { expectedRevision: null },
          contentForm: "document",
          statesFromBrains: true,
          guardedFields: "all",
        }),
      }),
    );
  });
  it("updates only the admitted full revision", async () => {
    const f = setup(makeExistingEntity("public"));
    await f.importFile();
    expect(f.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        options: withKeptHereConsent(note, [], {
          persistenceOrigin: "directory-sync",
          replaceInstance: true,
          conditionalWrite: { expectedRevision: "observed-revision" },
          contentForm: "document",
          statesFromBrains: true,
          guardedFields: "all",
        }),
      }),
    );
  });
  for (const existing of [null, makeExistingEntity()]) {
    it(`skips a concurrent ${existing ? "edit/delete" : "create"} without refreshing the condition or quarantining source`, async () => {
      const f = setup(existing);
      f.upsert.mockRejectedValue(
        new EntityWriteConflictError("note", "note-1"),
      );
      await f.importFile();
      expect(f.upsert).toHaveBeenCalledTimes(1);
      expect(f.result).toMatchObject({
        imported: 0,
        skipped: 1,
        failed: 0,
        quarantined: 0,
        jobIds: [],
        issues: [
          {
            path: "note/note-1.md",
            message: expect.stringContaining("Skipped stale import"),
          },
        ],
      });
      expect(f.deps.quarantine.quarantineInvalidFile).not.toHaveBeenCalled();
      expect(f.deps.quarantine.markAsRecoveredIfNeeded).not.toHaveBeenCalled();
    });
  }
});

describe("persistImportEntity visibility", () => {
  it("preserves existing restricted visibility when imported markdown omits visibility", async () => {
    const f = setup(makeExistingEntity());
    await f.importFile();
    expect(f.entity().visibility).toBe("restricted");
    expect(f.upsert.mock.calls[0]?.[0].options).toMatchObject({
      persistenceOrigin: "ordinary",
      replaceInstance: true,
    });
  });
  it("allows explicit visibility frontmatter to change existing visibility", async () => {
    const f = setup(makeExistingEntity());
    await f.importFile(
      "public",
      "---\nvisibility: public\n---\n# Note\n\nUpdated body.",
    );
    expect(f.entity().visibility).toBe("public");
  });
  it("defaults a brand new entity to public when the file omits visibility", async () => {
    const f = setup();
    await f.importFile();
    expect(f.entity().visibility).toBe("public");
  });
  it("honours explicit visibility on a brand new entity", async () => {
    const f = setup();
    await f.importFile("restricted");
    expect(f.entity().visibility).toBe("restricted");
  });
  it("logs when the file's visibility is overridden by the stored value", async () => {
    const f = setup(makeExistingEntity());
    const debug = spyOn(f.deps.logger, "debug");
    await f.importFile();
    expect(debug).toHaveBeenCalledWith(
      "Imported file declared no visibility; kept the entity's own",
      {
        path: "note/note-1.md",
        entityType: "note",
        id: "note-1",
        visibility: "restricted",
      },
    );
  });
  it("does not log an override when the file and stored value agree", async () => {
    const f = setup(makeExistingEntity("public"));
    const debug = spyOn(f.deps.logger, "debug");
    await f.importFile();
    expect(
      debug.mock.calls.some(
        ([message]) =>
          typeof message === "string" && /visibility/i.test(message),
      ),
    ).toBe(false);
  });
  it("stores the canonical content hash so auto-sync converges", async () => {
    const f = setup(makeExistingEntity());
    const content = "# Note\n\nUpdated body.";
    await f.importFile(undefined, content);
    const hash = f.entity().contentHash;
    expect(hash).toBe(computeContentHash(`canonical:restricted:${content}`));
    expect(hash).not.toBe(computeContentHash(content));
  });
});

describe("persistImportEntity of an entry written from another brain's content", () => {
  const marked = (): BaseEntity => ({
    ...makeExistingEntity("public"),
    fromBrains: ["third.example"],
  });
  it("takes the brains its file names, on a rebuild with nothing stored too", async () => {
    const f = setup();
    await f.importFile(
      undefined,
      "---\nfromBrains:\n  - third.example\n---\n# Note\n\nBody.",
    );
    expect(f.entity().fromBrains).toEqual(["third.example"]);
    expect(f.upsert.mock.calls[0]?.[0].options).toMatchObject({
      statesFromBrains: true,
    });
  });
  it("takes a file that no longer names one as its owner clearing it", async () => {
    const f = setup(marked());
    await f.importFile(undefined, marked().content);
    expect(f.entity().fromBrains).toEqual([]);
  });
  it("keeps the stored ones for a file with no place to name them", async () => {
    const f = setup(marked());
    spyOn(f.deps.entityService, "getEntityTypeConfig").mockReturnValue({
      binaryStorage: "asset",
    });
    await f.importFile();
    expect(f.entity().fromBrains).toEqual(["third.example"]);
  });
});

describe("persistImportEntity of a declared type", () => {
  // A declared type decodes a file into its body and its metadata; the file
  // is what is imported, as createEntityFromMarkdown imports one, so the
  // store keeps the frontmatter the type does not write.
  it("persists the file whole, not the body it was decoded into", async () => {
    const file = "---\ntitle: Note\nchecksum: seed\n---\n# Note\n\nBody.";
    const f = setup();
    const raw: RawEntity = {
      entityType: "note",
      id: "note-1",
      content: file,
      created: new Date("2026-01-01T00:00:00Z"),
      updated: new Date("2026-01-02T00:00:00Z"),
    };
    await persistImportEntity(
      f.deps,
      raw,
      { content: "# Note\n\nBody.", metadata: { title: "Note" } },
      "note/note-1.md",
      f.result,
      null,
    );
    expect(f.entity().content).toBe(file);
    expect(f.entity().metadata).toEqual({ title: "Note" });
  });
});

describe("persistImportEntity with keys its type does not name", () => {
  it("imports the file and warns about each key, naming the file", async () => {
    const f = setup();
    spyOn(f.deps.entityService, "unknownFrontmatterKeys").mockImplementation(
      () => ["subtitle", "cta.tagline"],
    );
    const warn = spyOn(f.deps.logger, "warn");

    await f.importFile(undefined, "---\nsubtitle: Hi\n---\nBody\n");

    expect(f.upsert).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(
      "Imported file holds frontmatter keys its type does not name; kept as written",
      { path: "note/note-1.md", keys: ["subtitle", "cta.tagline"] },
    );
  });

  it("does not warn about a file whose keys its type names", async () => {
    const f = setup();
    const warn = spyOn(f.deps.logger, "warn");

    await f.importFile();

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("persistImportEntity staged bytes", () => {
  async function importStaged(
    parsedId: string,
    storedContentHash: (ref: string) => string,
  ): Promise<{
    discard: Mock<EntityServiceClient["discardStagedAsset"]>;
    upsert: Mock<EntityServiceClient["upsertEntity"]>;
    staged: Awaited<ReturnType<EntityServiceClient["stageAsset"]>>;
  }> {
    const entityService = createMockShell().getEntityService();
    const discard = spyOn(entityService, "discardStagedAsset");
    const upsert = spyOn(entityService, "upsertEntity");
    spyOn(entityService, "serializeEntity").mockImplementation(
      (entity) => entity.content,
    );
    // An image is stored as an asset, as the brain registers it.
    spyOn(entityService, "getEntityTypeConfig").mockImplementation(() => ({
      binaryStorage: "asset",
    }));
    const staged = await entityService.stageAsset(Buffer.from("image bytes"));
    const existing: BaseEntity = {
      id: "robot",
      entityType: "image",
      content: staged.ref,
      visibility: "public",
      metadata: {},
      created: "2025-01-01T00:00:00.000Z",
      updated: "2025-01-02T00:00:00.000Z",
      contentHash: storedContentHash(staged.ref),
    };
    await persistImportEntity(
      {
        entityService,
        logger: createSilentLogger(),
        quarantine: {
          isValidationError: (): boolean => false,
          quarantineInvalidFile: mock(async (): Promise<void> => {}),
          markAsRecoveredIfNeeded: mock(async (): Promise<void> => {}),
        },
        imageJobQueue: { syncPath: "/tmp/sync" },
        maxAssetImportBytes: 25 * 1024 * 1024,
      },
      {
        entityType: "image",
        id: "robot",
        content: staged.ref,
        created: new Date("2026-01-01T00:00:00Z"),
        updated: new Date("2026-01-02T00:00:00Z"),
      },
      { id: parsedId, entityType: "image", content: staged.ref, metadata: {} },
      "image/robot.png",
      {
        imported: 0,
        skipped: 0,
        failed: 0,
        quarantined: 0,
        quarantinedFiles: [],
        errors: [],
        jobIds: [],
      },
      { entity: existing, revision: "observed-revision" },
      staged,
    );
    return { discard, upsert, staged };
  }

  it("discards staged bytes that an unchanged import does not publish", async () => {
    const { discard, upsert, staged } = await importStaged(
      "robot",
      computeContentHash,
    );

    expect(upsert).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledWith(staged);
  });

  it("discards staged bytes when the adapter changes the destination", async () => {
    const { discard, upsert, staged } = await importStaged(
      "elsewhere",
      () => "stored-hash",
    );

    expect(upsert).not.toHaveBeenCalled();
    expect(discard).toHaveBeenCalledWith(staged);
  });

  it("hands staged bytes to the upsert instead of discarding them", async () => {
    const { discard, upsert } = await importStaged(
      "robot",
      () => "stored-hash",
    );

    expect(upsert).toHaveBeenCalled();
    expect(discard).not.toHaveBeenCalled();
  });
});

describe("persistImportEntity with fields the brain no longer keeps", () => {
  const canonical = "---\ntitle: Note\nsource:\n  ref: a\n---\nBody\n";
  const withDropped =
    "---\ntitle: Note\nogDescription: Old\nsource:\n  ref: a\n---\nBody\n";
  const withNestedDropped =
    "---\ntitle: Note\nsource:\n  ref: a\n  senderKey: b\n---\nBody\n";

  function storing(existing: BaseEntity | null): ReturnType<typeof setup> {
    const f = setup(existing);
    spyOn(f.deps.entityService, "serializeEntity").mockImplementation(
      () => canonical,
    );
    return f;
  }

  function origin(f: ReturnType<typeof setup>): unknown {
    return f.upsert.mock.calls[0]?.[0].options?.persistenceOrigin;
  }

  it("imports a file holding a dropped field as an ordinary write, so its stored form is exported", async () => {
    const f = storing(null);
    await f.importFile(undefined, withDropped);
    expect(origin(f)).toBe("ordinary");
  });

  it("exports the stored form even when the row already matches it", async () => {
    const f = storing({
      ...makeExistingEntity("public"),
      metadata: { title: "Note" },
      contentHash: computeContentHash(canonical),
    });
    await f.importFile(undefined, withNestedDropped);
    expect(origin(f)).toBe("ordinary");
    expect(f.result.imported).toBe(1);
  });

  it("leaves a file alone when its stored form would lose what it says, and names the field", async () => {
    const f = storing(makeExistingEntity("restricted"));
    spyOn(f.deps.entityService, "unkeptFrontmatterKeys").mockImplementation(
      () => ["status"],
    );
    await f.importFile(undefined, withDropped);
    expect(origin(f)).toBe("directory-sync");
    expect(f.entity().visibility).toBe("restricted");
    expect(f.result.issues).toEqual([
      { path: "note/note-1.md", message: expect.stringContaining("status") },
    ]);
  });

  it("leaves a file alone when it differs only in form", async () => {
    const f = storing(null);
    await f.importFile(
      undefined,
      "---\ntitle: Note\nvisibility: public\nsource:\n  ref: a\n---\nBody",
    );
    expect(origin(f)).toBe("directory-sync");
  });
});

describe("persistImportEntity with a retained visibility", () => {
  function origin(f: ReturnType<typeof setup>): unknown {
    return f.upsert.mock.calls[0]?.[0].options?.persistenceOrigin;
  }

  it("writes the retained tier back to a file that declares none", async () => {
    const f = setup(makeExistingEntity("restricted"));
    await f.importFile();
    expect(f.entity().visibility).toBe("restricted");
    expect(origin(f)).toBe("ordinary");
  });

  it("writes it back even when the row already matches the file", async () => {
    const content = "# Note\n\nUpdated body.";
    const f = setup({
      ...makeExistingEntity("restricted"),
      content,
      metadata: { title: "Note" },
      contentHash: computeContentHash(`canonical:restricted:${content}`),
    });
    await f.importFile(undefined, content);
    expect(origin(f)).toBe("ordinary");
    expect(
      f.upsert.mock.calls[0]?.[0].options?.replaceInstance,
    ).toBeUndefined();
    expect(f.result.imported).toBe(1);
  });

  it("starts a new entity where its type does, and says so in its file", async () => {
    const f = setup(null, { defaultVisibility: "restricted" });
    await f.importFile();
    expect(f.entity().visibility).toBe("restricted");
    expect(origin(f)).toBe("ordinary");
  });

  it("starts a new entry restricted without overwriting fields the import cannot keep", async () => {
    const f = setup(null, { defaultVisibility: "restricted" });
    spyOn(f.deps.entityService, "unkeptFrontmatterKeys").mockReturnValue([
      "status",
    ]);
    await f.importFile(undefined, "---\nstatus: proposed\n---\nBody");
    expect(f.entity().visibility).toBe("restricted");
    expect(origin(f)).toBe("directory-sync");
    expect(f.result.issues).toEqual([
      { path: "note/note-1.md", message: expect.stringContaining("status") },
    ]);
  });

  it("keeps a public entity public where its type starts narrower, and says so in its file", async () => {
    const f = setup(makeExistingEntity("public"), {
      defaultVisibility: "restricted",
    });
    await f.importFile();
    expect(f.entity().visibility).toBe("public");
    expect(origin(f)).toBe("ordinary");
  });

  describe("whose file only leaves unsaid that it is public", () => {
    const content = "# Note\n\nUpdated body.";
    const silent = (contentHash: string): ReturnType<typeof setup> =>
      setup(
        {
          ...makeExistingEntity("public"),
          content,
          metadata: { title: "Note" },
          contentHash,
        },
        { defaultVisibility: "restricted" },
      );

    it("is not written: the file is exported to say so", async () => {
      const f = silent(computeContentHash(`canonical:public:${content}`));
      const exported = mock(async (_entity: BaseEntity): Promise<void> => {});
      f.deps.exportEntityFile = exported;
      await f.importFile(undefined, content);
      expect(f.upsert).not.toHaveBeenCalled();
      expect(f.result).toMatchObject({ imported: 0, skipped: 1 });
      expect(exported.mock.calls.map(([{ id }]) => id)).toEqual(["note-1"]);
    });

    it("is left to the rewrite on start, which exports a row that is silent too", async () => {
      const f = silent("the-form-before");
      const exported = mock(async (_entity: BaseEntity): Promise<void> => {});
      f.deps.exportEntityFile = exported;
      await f.importFile(undefined, content);
      expect(f.upsert).not.toHaveBeenCalled();
      expect(exported).not.toHaveBeenCalled();
    });
  });

  it("imports as directory sync when the file and stored tier agree", async () => {
    const f = setup(makeExistingEntity("public"));
    await f.importFile();
    expect(origin(f)).toBe("directory-sync");
  });
});
