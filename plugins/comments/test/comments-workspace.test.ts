import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createBuiltInStudioWorkspaceRegistration,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import {
  createMockShell,
  createServicePluginContext,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { registerCommentsWorkspace } from "../src/lib/comments-workspace";
import {
  BODY,
  PASSAGE,
  doc,
  noor,
  openBrain,
  seed,
  tomas,
  type Brain,
} from "./helpers/store";

function member(person: typeof noor): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId: person.userId,
    displayName: person.displayName,
    actor: { kind: "user", userId: person.userId },
    userPermissionLevel: "trusted",
    visibilityScope: "shared",
    isAnchor: false,
  };
}

const pageSchema = z.object({
  view: z.looseObject({
    status: z
      .looseObject({ label: z.string(), detail: z.string().optional() })
      .optional(),
    blocks: z.tuple([
      z.looseObject({
        empty: z.string(),
        items: z.array(
          z.looseObject({
            id: z.string(),
            title: z.string(),
            description: z.string(),
            metadata: z.array(z.string()),
            badges: z.array(z.looseObject({ label: z.string() })),
            link: z.unknown().optional(),
          }),
        ),
      }),
    ]),
  }),
});

const passage = { quote: PASSAGE, before: "", after: "" };
const THURSDAY = "2026-12-24T09:00:00.000Z";
const FRIDAY = "2026-12-25T09:00:00.000Z";

describe("the Comments page", () => {
  let dir: string;
  let brain: Brain;
  let registration: StudioWorkspaceRegistration;
  let clock: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "comments-page-"));
    brain = await openBrain(dir);
    await seed(brain, "lantern-night");
    await seed(brain, "boat-roster", doc(BODY, "Boat roster"));
    clock = THURSDAY;
    const shell = createMockShell();
    const context = createServicePluginContext(shell, "comments");
    let registered: StudioWorkspaceRegistration | undefined;
    await registerCommentsWorkspace(
      {
        studio: {
          isAvailable: () => true,
          source: (input) =>
            createBuiltInStudioWorkspaceRegistration({ ...input, context }),
          register: async (given): Promise<string> => {
            registered = { ...given, pluginId: "comments" };
            return "/studio/workspaces/comments%3Acomments";
          },
          unregister: async () => true,
        },
        classRuntimeState: shell.getRuntimeState(),
      },
      {
        store: brain.store,
        titleOf: (entry) =>
          z.object({ title: z.string() }).safeParse(entry.metadata).data?.title,
        entityTypes: () => ["note", "comment"],
        now: () => new Date(clock),
      },
    );
    if (!registered) throw new Error("Comments was not registered");
    registration = registered;
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  async function said(
    entityId: string,
    text: string,
    at: string,
    person = tomas,
  ): Promise<string> {
    brain.clock.now = new Date(at);
    const thread = await brain.store.act(
      { act: "open", entityType: "note", entityId, passage, text },
      person,
    );
    if (!thread) throw new Error("No thread was opened");
    return thread.id;
  }

  async function opened(
    reader = noor,
  ): Promise<z.output<typeof pageSchema>["view"]> {
    return pageSchema.parse(await registration.dataProvider(member(reader), {}))
      .view;
  }

  async function counted(reader = noor): Promise<number> {
    if (!registration.badgeProvider) throw new Error("Comments has no badge");
    return (await registration.badgeProvider(member(reader))) ?? 0;
  }

  async function needs(reader = noor): Promise<string[]> {
    if (!registration.attentionProvider)
      throw new Error("Comments says nothing of what waits");
    return (await registration.attentionProvider(member(reader))).map(
      ({ title }) => title,
    );
  }

  it("lists each open thread by its entry, with what was last said and where it leads", async () => {
    const id = await said(
      "lantern-night",
      "Is eleven right?",
      "2026-12-24T08:00:00.000Z",
    );
    const { blocks } = await opened();
    expect(blocks[0].items).toEqual([
      {
        id,
        title: "Lantern night",
        description: "Tomas Lund: Is eleven right?",
        metadata: [`On “${PASSAGE}”`, "1 remark", "24 Dec"],
        at: "2026-12-24T08:00:00.000Z",
        badges: [{ label: "New", tone: "good" }],
        link: { kind: "entity", entityType: "note", id: "lantern-night" },
      },
    ]);
  });

  it("counts what others said for someone who never opened the page, and not what they said themselves", async () => {
    await said("lantern-night", "Is eleven right?", "2026-12-24T08:00:00.000Z");
    expect(await counted(noor)).toBe(1);
    expect(await counted(tomas)).toBe(0);
    // Nobody answered Noor in a thread of hers, so nothing waits for her.
    expect(await needs(noor)).toEqual([]);
  });

  it("stops counting what the reader has seen, and counts what is said after", async () => {
    const id = await said(
      "lantern-night",
      "Is eleven right?",
      "2026-12-24T08:00:00.000Z",
    );
    expect(registration.section).toBe("library");
    expect((await opened()).status).toMatchObject({ label: "1 new" });
    expect(await counted()).toBe(0);

    brain.clock.now = new Date("2026-12-24T10:00:00.000Z");
    await brain.store.act({ act: "answer", threadId: id, text: "Yes." }, noor);
    expect(await counted()).toBe(0);
    brain.clock.now = new Date("2026-12-24T18:00:00.000Z");
    await brain.store.act(
      { act: "answer", threadId: id, text: "Then the ferry waits." },
      tomas,
    );
    clock = FRIDAY;

    expect(await counted()).toBe(1);
    expect(await needs()).toEqual(["1 new answer in your comment threads"]);
    const view = await opened();
    expect(view.status).toEqual({
      label: "1 new",
      detail: "since you were here on 24 Dec",
      tone: "warn",
    });
    expect(view.blocks[0].items[0]?.badges).toEqual([
      { label: "New", tone: "good" },
      { label: "You take part", tone: "neutral" },
    ]);
    expect(view.blocks[0].items[0]?.metadata[1]).toBe("3 remarks");
  });

  it("keeps a suggestion waiting for the people it was said among until it is decided", async () => {
    await brain.store.propose({
      entityType: "note",
      entityId: "boat-roster",
      quote: PASSAGE,
      key: "eleven",
      conversationId: "conv-harbor",
      place: "#harbor",
      audience: [noor.userId],
      remarks: [
        {
          by: tomas.userId,
          name: tomas.displayName,
          at: "2026-12-24T07:00:00.000Z",
          text: "Eleven is too early.",
        },
      ],
    });
    const [item] = (await opened()).blocks[0].items;
    expect(item).toMatchObject({
      title: "Boat roster",
      metadata: [
        `On “${PASSAGE}”`,
        "From the conversation in #harbor",
        "24 Dec",
      ],
      badges: [{ label: "Suggested", tone: "warn" }],
    });
    clock = FRIDAY;
    await opened();
    expect(await counted()).toBe(1);
    expect(await needs()).toEqual(["1 suggested comment waits for you"]);
    expect(await counted(tomas)).toBe(0);

    await brain.store.act({ act: "dismiss", threadId: item?.id ?? "" }, noor);
    expect(await counted()).toBe(0);
    expect(await needs()).toEqual([]);
  });

  it("says so when nothing is open", async () => {
    const { blocks, status } = await opened();
    expect(status).toBeUndefined();
    expect(blocks[0].items).toEqual([]);
    expect(blocks[0].empty).toStartWith("No open comments.");
  });
});
