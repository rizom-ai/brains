import { describe, expect, it, spyOn } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import {
  entityRenamedChannel,
  type BaseEntity,
  type EntityChangePayload,
  type StudioWorkspaceActor,
} from "@brains/plugins";
import { createMockShell, type MockShell } from "@brains/plugins/test";
import type { StudioContext } from "../src/studio-context";
import {
  StudioOverviewRegistry,
  createStudioHistoryWorkspace,
  createStudioHomeWorkspace,
  overviewActivitySchema,
  registerStudioOverviewActivity,
  studioActivityDescriber,
  type OverviewActivity,
} from "../src/overview-workspace";
import { studioContextOn, studioRuntime } from "./studio-plugins";

type Visibility = BaseEntity["visibility"];

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "ada",
  actor: { kind: "user", userId: "ada" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: false,
};
/** A Trusted person in Studio, or the brain's agent answering one. */
const trusted: StudioWorkspaceActor = {
  ...admin,
  userId: "bo",
  actor: { kind: "user", userId: "bo" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
};

function note(id: string, title: string, visibility: Visibility): BaseEntity {
  return createTestEntity("note", {
    id,
    content: `# ${title}`,
    visibility,
    metadata: { title },
  });
}

interface Setup {
  shell: MockShell;
  context: StudioContext;
  registry: StudioOverviewRegistry;
  /** Store an entry, and record that it changed. */
  save(entity: BaseEntity): Promise<void>;
  /** Drop an entry, and record that it went. */
  remove(entity: BaseEntity): Promise<void>;
  /** Give an entry another id, and tell the brain unless nothing is heard. */
  rename(
    entity: BaseEntity,
    newId: string,
    options?: { unheard?: boolean },
  ): Promise<void>;
  record(
    action: "created" | "updated" | "deleted",
    change: EntityChangePayload,
  ): Promise<void>;
  history(actor: StudioWorkspaceActor): Promise<string>;
}

async function setup(
  registry: StudioOverviewRegistry = new StudioOverviewRegistry(),
): Promise<Setup> {
  const shell = createMockShell();
  const context = await studioContextOn(shell);
  const describeEntry = studioActivityDescriber(context);
  const { listen } = await studioRuntime(shell);
  registerStudioOverviewActivity(context, listen, registry);
  const record: Setup["record"] = (action, change) =>
    registry.recordEntity(action, change, describeEntry);
  const change = (entity: BaseEntity): EntityChangePayload => ({
    entityType: entity.entityType,
    entityId: entity.id,
    entity: { ...entity },
  });
  return {
    shell,
    context,
    registry,
    record,
    save: async (entity): Promise<void> => {
      shell.addEntities([entity]);
      await record("updated", change(entity));
    },
    remove: async (entity): Promise<void> => {
      await context.entityService.deleteEntity({
        entityType: entity.entityType,
        id: entity.id,
      });
      await record("deleted", change(entity));
    },
    rename: async ({ entityType, id }, newId, options): Promise<void> => {
      const service = shell.getEntityService();
      await service.renameEntity({ entityType, id, newId });
      if (options?.unheard) return;
      const entity = await service.getEntity({
        entityType,
        id: newId,
        visibilityScope: "restricted",
      });
      await shell.getMessageBus().send({
        type: entityRenamedChannel.name,
        payload: { entityType, entityId: newId, previousId: id, entity },
        sender: "entity-service",
        broadcast: true,
      });
    },
    history: async (actor) =>
      JSON.stringify(
        await createStudioHistoryWorkspace({ context, registry }).dataProvider(
          actor,
          {},
        ),
      ),
  };
}

describe("who may read what happened", () => {
  it("names an entry only to those whose role reads it", async () => {
    const { save, history } = await setup();
    await save(note("plan", "Plan for the summer", "shared"));
    await save(note("fire", "Letting Sam go", "restricted"));

    expect(await history(admin)).toContain("Letting Sam go");
    const seen = await history(trusted);
    expect(seen).toContain("Plan for the summer");
    expect(seen).not.toContain("Letting Sam go");
    expect(seen).not.toContain("fire");
  });

  it("names no entry of theirs in a batch read as one line", async () => {
    const { save, history } = await setup();
    await save(note("a", "First", "shared"));
    await save(note("b", "Letting Sam go", "restricted"));
    await save(note("c", "Third", "shared"));

    const seen = await history(trusted);
    expect(seen).toContain("Third and 1 more");
    expect(seen).not.toContain("Letting Sam go");
  });

  it("says nothing more of an entry once it is restricted, however it was named before", async () => {
    const { save, history } = await setup();
    await save(note("sam", "Sam's review", "shared"));
    await save(note("sam", "Letting Sam go", "restricted"));

    expect(await history(trusted)).not.toContain("Sam");
    expect(await history(admin)).toContain("Sam's review");
  });

  it("says nothing of an entry restricted while the brain heard nothing of it", async () => {
    const { shell, save, history } = await setup();
    await save(note("sam", "Sam's review", "shared"));
    shell.addEntities([note("sam", "Sam's review", "restricted")]);

    expect(await history(trusted)).not.toContain("Sam");
  });

  it("does not tell what an entry was called before it was shared", async () => {
    const { save, history } = await setup();
    await save(note("sam", "Letting Sam go", "restricted"));
    await save(note("sam", "Thanks to Sam", "shared"));

    const seen = await history(trusted);
    expect(seen).toContain("Thanks to Sam");
    expect(seen).not.toContain("Letting Sam go");
  });

  it("goes by what a deleted entry last was", async () => {
    const { save, remove, history } = await setup();
    const plan = note("plan", "Plan for the summer", "shared");
    const review = note("sam", "Sam's review", "shared");
    const restricted = note("sam", "Letting Sam go", "restricted");
    await save(plan);
    await remove(plan);
    await save(review);
    await save(restricted);
    await remove(restricted);

    const seen = await history(trusted);
    expect(seen).toContain("Note deleted");
    expect(seen).toContain("Plan for the summer");
    expect(seen).not.toContain("Sam");
  });

  it("follows an entry to its new id, and with it who may read it", async () => {
    const { save, rename, history } = await setup();
    const review = note("sam", "Sam's review", "shared");
    await save(review);
    await rename(review, "people/sam");

    const seen = await history(trusted);
    expect(seen).toContain("Sam's review");
    expect(seen).toContain('"id":"people/sam"');

    await save(note("people/sam", "Letting Sam go", "restricted"));
    expect(await history(trusted)).not.toContain("Sam");
    expect(await history(admin)).toContain("Sam's review");
  });

  it("follows an entry restricted after its rename while the brain heard nothing more", async () => {
    const { shell, save, rename, history } = await setup();
    const review = note("sam", "Sam's review", "shared");
    await save(review);
    await rename(review, "people/sam");
    shell.addEntities([note("people/sam", "Sam's review", "restricted")]);

    expect(await history(trusted)).not.toContain("Sam");
  });

  it("shows an Admin alone what it cannot follow", async () => {
    const { save, rename, history } = await setup();
    const review = note("sam", "Sam's review", "shared");
    await save(review);
    await rename(review, "people/sam", { unheard: true });

    expect(await history(trusted)).not.toContain("Sam");
    expect(await history(admin)).toContain("Sam's review");
  });

  it("keeps a followed entry's lines under its new id between runs", async () => {
    const records = new Map<string, OverviewActivity>();
    const store = {
      set: async (key: string, value: OverviewActivity): Promise<void> => {
        records.set(key, value);
      },
      delete: async (key: string): Promise<boolean> => records.delete(key),
      list: async (): Promise<{ key: string; value: OverviewActivity }[]> =>
        [...records].map(([key, value]) => ({ key, value })),
    };
    const registry = new StudioOverviewRegistry({ store });
    const { save, rename } = await setup(registry);
    const review = note("sam", "Sam's review", "shared");
    await save(review);
    await rename(review, "people/sam");
    await registry.settled();

    expect([...records.values()].map(({ link }) => link?.id)).toEqual([
      "people/sam",
    ]);
  });

  it("asks once who may read everything that happened", async () => {
    const { shell, save, history } = await setup();
    await save(note("a", "First", "shared"));
    await save(note("b", "Second", "shared"));
    const service = shell.getEntityService();
    const one = spyOn(service, "getEntity");
    const all = spyOn(service, "readableEntries");

    await history(trusted);

    expect(one).not.toHaveBeenCalled();
    expect(all).toHaveBeenCalledTimes(1);
  });

  it("reads who may see an entry its event only named", async () => {
    const { shell, record, history } = await setup();
    shell.addEntities([
      note("plan", "Plan for the summer", "shared"),
      note("fire", "Letting Sam go", "restricted"),
    ]);
    await record("updated", { entityType: "note", entityId: "plan" });
    await record("updated", { entityType: "note", entityId: "fire" });

    const seen = await history(trusted);
    expect(seen).toContain("Plan for the summer");
    expect(seen).not.toContain("fire");
    expect(await history(admin)).toContain("Letting Sam go");
  });

  it("shows a line kept without its visibility to an Admin alone", async () => {
    const line: OverviewActivity = overviewActivitySchema.parse({
      id: "entity-1",
      at: new Date().toISOString(),
      title: "Kept before",
      metadata: ["Note updated"],
      tone: "neutral",
      link: { kind: "entity", entityType: "note", id: "kept" },
    });
    const records = new Map([[line.id, line]]);
    const registry = new StudioOverviewRegistry({
      store: {
        set: async (key, value): Promise<void> => {
          records.set(key, value);
        },
        delete: async (key): Promise<boolean> => records.delete(key),
        list: async (): Promise<{ key: string; value: OverviewActivity }[]> =>
          [...records].map(([key, value]) => ({ key, value })),
      },
    });
    await registry.restore();
    const { shell, history } = await setup(registry);
    shell.addEntities([note("kept", "Kept before", "public")]);

    expect(await history(admin)).toContain("Kept before");
    expect(await history(trusted)).not.toContain("Kept before");
  });

  it("tells a job's outcome to all, and its message, which can name any entry, to an Admin alone", async () => {
    const { context, registry, history } = await setup();
    registry.recordJob({
      id: "note-1",
      type: "job",
      metadata: { rootJobId: "note-1", operationType: "data_processing" },
      status: "failed",
      message: 'Generated note: "Letting Sam go"',
      jobDetails: { jobType: "note:generation", priority: 0, retryCount: 0 },
    });

    expect(await history(admin)).toContain("Letting Sam go");
    const seen = await history(trusted);
    expect(seen).toContain("Note generation failed");
    expect(seen).not.toContain("Letting Sam go");
    // The count beside Home is of what Home lists.
    const home = createStudioHomeWorkspace({ context, registry });
    expect(await home.badgeProvider?.(trusted)).toBe(1);
  });
});
