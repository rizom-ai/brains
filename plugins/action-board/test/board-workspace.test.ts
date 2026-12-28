import { describe, expect, it, mock, spyOn } from "bun:test";
import { defineEntity, defineEntityPackage } from "@brains/sdk/entities";
import {
  createMockAuthBackend,
  createServicePluginContext,
  createMockShell,
  registerAll,
  type MockShell,
  recordStudioWorkspaces,
  type RecordedStudioWorkspaces,
  type ServicePluginContext,
} from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { actionItemAdapter } from "@brains/action-items";
import { boardConfirmationEvidence } from "../src/confirmation-evidence";
import { registerBoardWorkspace } from "../src/board-workspace";
import type { Tool, ToolContext } from "@brains/plugins";
import { openCardSchema, type OpenCard } from "../src/board-actions";
import { boardContextFor, createActionBoardPlugins } from "./board-plugins";
import {
  actionItemSchema,
  type ActionItemMetadata,
  type ActionItemStatus,
} from "@brains/action-items";

const NOW = new Date("2026-10-15T12:00:00.000Z");
const adapter = actionItemAdapter;

/** The brain's members, as the auth service lists them. */
const MEMBERS = [
  { id: "u-alex", name: "Alex Morgan" },
  { id: "u-sam", name: "Sam Rivera" },
];

const niels: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "u-niels",
  displayName: "Niels Ward",
  actor: { kind: "user", userId: "u-niels" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

interface Card {
  id: string;
  title?: string;
  text: string;
  status: ActionItemStatus;
  conversationId?: string;
  visibility?: "restricted";
  /** When the conversation it came from ended. */
  capturedDaysAgo?: number;
  assignee?: string;
  dueDate?: string;
  /** The Notes section, as stored. */
  notes?: string;
}

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString();
}

/**
 * A note as a brain holds one: a declared type, so a read hands back its
 * body and its header is only in the stored document.
 */
const decision = defineEntity({
  type: "decision",
  purpose: "A team decision.",
  metadata: z.object({ status: z.string() }),
});
const note = defineEntity({
  type: "note",
  purpose: "A note read as its body.",
  metadata: z.object({ title: z.string().optional() }),
});

/** What each brain's Studio recorded, by the board's context. */
const studios = new WeakMap<ServicePluginContext, RecordedStudioWorkspaces>();
/** Each brain's shell, by the board's context. */
const shells = new WeakMap<ServicePluginContext, MockShell>();

async function brain(cards: Card[]): Promise<ServicePluginContext> {
  const shell = createMockShell();
  const context = createServicePluginContext(shell, "action-board");
  studios.set(context, recordStudioWorkspaces(shell));
  shells.set(context, shell);
  context.entities.register("action-item", actionItemSchema, adapter);
  await registerAll(
    shell,
    instantiatePluginPackageDefinition(
      defineEntityPackage({ id: "notes", entities: [note, decision] }),
      {},
      { name: "@fixture/notes", version: "0.1.0" },
    ),
  );
  for (const card of cards) {
    const metadata: ActionItemMetadata = {
      conversationId: card.conversationId ?? "conv-1",
      channelId: "events",
      channelName: "events",
      interfaceType: "discord",
      capturedAt: daysAgo(card.capturedDaysAgo ?? 5),
      status: card.status,
      ...(card.assignee ? { assignedTo: [{ name: card.assignee }] } : {}),
      ...(card.dueDate ? { dueDate: card.dueDate } : {}),
    };
    await context.entityService.createEntity({
      entity: {
        id: card.id,
        entityType: "action-item",
        visibility: card.visibility ?? "shared",
        // Synced files keep a blank line between frontmatter and heading.
        content: adapter
          .composeContent(
            `Action item: ${card.title ?? card.text}`,
            card.notes
              ? `${card.text}\n\n## Notes\n\n${card.notes}`
              : card.text,
            metadata,
          )
          .replace(/\n---\n#/, "\n---\n\n#"),
        metadata,
      },
    });
  }
  return context;
}

async function registered(
  context: ServicePluginContext,
): Promise<StudioWorkspaceRegistration> {
  await registerBoardWorkspace(boardContextFor(context), {
    now: () => NOW,
    visibility: "shared",
    members: async () => MEMBERS,
  });
  const registration = studios.get(context)?.registered.at(-1);
  if (!registration) throw new Error("Board was not registered");
  return registration;
}

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  metadata: z.array(z.string()).optional(),
  badges: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  links: z
    .array(z.object({ label: z.string(), target: z.unknown() }))
    .optional(),
  actionsLabel: z.string().optional(),
  actions: z
    .array(
      z.object({
        label: z.string().optional(),
        input: z.unknown(),
        dropTarget: z.string().optional(),
      }),
    )
    .optional(),
});
const matrixSchema = z.looseObject({
  type: z.literal("matrix"),
  columns: z.number(),
  cells: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      items: z.array(itemSchema),
    }),
  ),
});

const detailSchema = z.object({
  type: z.literal("detail"),
  queryKey: z.string(),
  master: matrixSchema,
  open: z
    .object({
      forId: z.string(),
      title: z.string(),
      record: z.object({ entityType: z.string(), id: z.string() }).optional(),
      blocks: z.array(z.looseObject({ type: z.string() })),
    })
    .optional(),
});

async function boardDetail(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<z.output<typeof detailSchema>> {
  const { view } = z
    .object({ view: z.object({ blocks: z.array(z.unknown()) }) })
    .parse(await registration.dataProvider(niels, query));
  const detail = view.blocks
    .map((block) => detailSchema.safeParse(block))
    .find((parsed) => parsed.success);
  if (!detail?.success) throw new Error("Board has no card detail");
  return detail.data;
}

async function board(
  registration: StudioWorkspaceRegistration,
): Promise<z.output<typeof matrixSchema>> {
  return (await boardDetail(registration)).master;
}

function column(
  matrix: z.output<typeof matrixSchema>,
  status: string,
): z.output<typeof itemSchema>[] {
  return matrix.cells.find((cell) => cell.id === status)?.items ?? [];
}

describe("the Board workspace", () => {
  it("is the team's Trusted Board", async () => {
    const registration = await registered(await brain([]));
    expect(registration.id).toBe("action-board:board");
    expect(registration.label).toBe("Tasks");
    expect(registration.permission).toBe("trusted");
  });

  it("lays cards out in To do, Doing, Blocked and Done, leaving dropped items off", async () => {
    const registration = await registered(
      await brain([
        { id: "a", text: "Draft the checklist", status: "open" },
        { id: "b", text: "Write the invitation", status: "doing" },
        { id: "c", text: "Book the venue", status: "blocked" },
        { id: "d", text: "Pick a date", status: "done" },
        { id: "e", text: "Rent a boat", status: "dropped" },
      ]),
    );

    const matrix = await board(registration);

    expect(matrix.columns).toBe(4);
    expect(matrix.cells.map((cell) => [cell.id, cell.label])).toEqual([
      ["open", "To do"],
      ["doing", "Doing"],
      ["blocked", "Blocked"],
      ["done", "Done"],
    ]);
    expect(column(matrix, "open").map((card) => card.title)).toEqual([
      "Draft the checklist",
    ]);
    expect(column(matrix, "blocked").map((card) => card.title)).toEqual([
      "Book the venue",
    ]);
    expect(JSON.stringify(matrix)).not.toContain("Rent a boat");
  });

  it("shows the 20 most recently finished cards", async () => {
    const registration = await registered(
      await brain(
        Array.from({ length: 21 }, (_, index) => ({
          id: `done-${index}`,
          text: `Finished task ${index}`,
          status: "done" as const,
        })),
      ),
    );

    expect(column(await board(registration), "done")).toHaveLength(20);
  });
  it("offers each card the moves its column allows", async () => {
    const registration = await registered(
      await brain([
        { id: "a", text: "Draft the checklist", status: "open" },
        { id: "c", text: "Book the venue", status: "blocked" },
      ]),
    );
    const matrix = await board(registration);

    const labels = (status: string): (string | undefined)[] =>
      (column(matrix, status)[0]?.actions ?? []).map((action) => action.label);
    expect(labels("open")).toEqual(["Start", "Block", "Mark done", "Drop"]);
    expect(column(matrix, "open")[0]?.actionsLabel).toBe("Move");
    expect(labels("blocked")).toEqual(["Resume", "Mark done", "Drop"]);
  });

  it("moves a card when it is dropped on another column; dropping it off the board stays in the menu", async () => {
    const registration = await registered(
      await brain([{ id: "a", text: "Draft the checklist", status: "open" }]),
    );
    const matrix = await board(registration);

    expect(
      (column(matrix, "open")[0]?.actions ?? []).map((action) => [
        action.label,
        action.dropTarget,
      ]),
    ).toEqual([
      ["Start", "doing"],
      ["Block", "blocked"],
      ["Mark done", "done"],
      ["Drop", undefined],
    ]);
  });

  it("shows who is on a blocked card and where it came from", async () => {
    const registration = await registered(
      await brain([
        {
          id: "c",
          text: "Book the venue",
          status: "blocked",
          assignee: "Sam Rivera",
        },
      ]),
    );
    const [card] = column(await board(registration), "blocked");
    expect(card?.metadata).toContain("Sam Rivera");
    expect(card?.metadata).toContain("#events");
  });
  it("shows when a card is due, next to who is on it", async () => {
    const registration = await registered(
      await brain([
        {
          id: "c",
          text: "Book the venue",
          status: "open",
          assignee: "Sam Rivera",
          dueDate: "2026-10-20",
        },
      ]),
    );
    const [card] = column(await board(registration), "open");
    if (!card) throw new Error("The card is not on the board");
    expect(card.metadata?.slice(0, 2)).toEqual(["Sam Rivera", "due 20 Oct"]);
    expect(card.badges).toBeUndefined();
  });

  it("marks a card still to do past its due date overdue, never a finished one", async () => {
    const registration = await registered(
      await brain([
        {
          id: "a",
          text: "Book the venue",
          status: "open",
          dueDate: "2026-10-10",
        },
        {
          id: "b",
          text: "Send the deck",
          status: "done",
          dueDate: "2026-10-10",
        },
      ]),
    );
    const view = await board(registration);
    expect(column(view, "open")[0]?.badges).toEqual([
      { label: "Overdue", tone: "warn" },
    ]);
    expect(column(view, "done")[0]?.badges).toBeUndefined();
  });

  it("opens a card in place, its one page, and links it to its source summary", async () => {
    const registration = await registered(
      await brain([{ id: "a", text: "Draft the checklist", status: "open" }]),
    );
    const [card] = column(await board(registration), "open");
    expect(JSON.stringify(card)).toContain(
      '"link":{"kind":"detail","itemId":"a"}',
    );
    const links = JSON.stringify(card?.links);
    expect(links).toContain('"entityType":"summary"');
    expect(links).toContain('"id":"conv-1"');
    expect(links).not.toContain('"entityType":"action-item"');
  });

  it("shows an open card's facts, notes, moves, links and a note form, without repeating its title", async () => {
    const registration = await registered(
      await brain([
        {
          id: "c",
          text: "Book the venue",
          status: "blocked",
          assignee: "Sam Rivera",
          dueDate: "2026-10-20",
          notes:
            "- Oct 1 — Sam: the hall is booked\n- Oct 2 — Ana: deposit paid",
        },
      ]),
    );

    const detail = await boardDetail(registration, { card: "c" });

    expect(detail.queryKey).toBe("card");
    expect(detail.open?.forId).toBe("c");
    expect(detail.open?.title).toBe("Book the venue");
    expect(detail.open?.record).toEqual({ entityType: "action-item", id: "c" });
    const open = JSON.stringify(detail.open?.blocks);
    expect(open).not.toContain('"id":"card-text"');
    expect(open).toContain('"id":"card-moves"');
    expect(open).toContain('"label":"Resume"');
    expect(open).toContain('"label":"Mark done"');
    expect(open).toContain('"label":"Drop"');
    expect(open).toContain('"id":"card-links"');
    expect(open).toContain('"label":"Open in editor"');
    expect(open).toContain('"entityType":"summary"');
    expect(open).not.toContain("# Action item");
    // Each note reads as its own line, without the stored list marker.
    expect(open).toContain(
      '"text":"Oct 1 — Sam: the hall is booked\\nOct 2 — Ana: deposit paid"',
    );
    expect(open).toContain('"label":"Assigned to"');
    expect(open).toContain('{"label":"Due","value":"20 Oct"}');
    expect(open).not.toContain("History");
    expect(open).toContain("Sam Rivera");
    expect(open).toContain('"label":"Add a note"');
    expect(open).toContain('"control":"text"');
  });

  it("says so when the card asked for is gone", async () => {
    const registration = await registered(
      await brain([{ id: "a", text: "Draft the checklist", status: "open" }]),
    );
    const page = JSON.stringify(
      await boardDetail(registration, { card: "never" }),
    );
    expect(page).toContain('"forId":"never"');
    expect(page).toContain(
      "This task is not here, or it is not yours to read.",
    );
  });

  it("a note's original form cannot append twice even if its reply was lost", async () => {
    const registration = await registered(
      await brain([{ id: "c", text: "Book a room", status: "open" }]),
    );
    const { open } = await boardDetail(registration, { card: "c" });
    const { input } = z
      .looseObject({
        input: z.object({ id: z.string(), notesRevision: z.string() }),
      })
      .parse(open?.blocks.find(({ id }) => id === "card-note"));
    const add = (): Promise<unknown> =>
      Promise.resolve(
        registration.actionHandler?.(
          { actionId: "note", input: { ...input, text: "Booked." } },
          niels,
        ),
      );
    expect(await add()).toEqual({});
    expect(await add()).toMatchObject({
      status: expect.stringContaining("Check Notes"),
    });
  });

  it("edits an open card's title and text where they stand", async () => {
    const context = await brain([
      { id: "c", text: "Book the venue", status: "doing", notes: "- Paid" },
    ]);
    const registration = await registered(context);
    const words = async (): Promise<unknown> => {
      const { open } = await boardDetail(registration, { card: "c" });
      return open?.blocks.find(({ id }) => id === "card-words");
    };
    const shown = z
      .looseObject({
        actionId: z.literal("reword"),
        input: z.looseObject({ wordsRevision: z.string() }),
        form: z.looseObject({ presentation: z.literal("in-place") }),
      })
      .parse(await words());
    if (!registration.actionHandler) throw new Error("Board has no actions");
    const save = (text: string): Promise<unknown> =>
      Promise.resolve(
        registration.actionHandler?.(
          {
            actionId: "reword",
            input: { ...shown.input, title: "Book the hall", text },
          },
          niels,
        ),
      );

    expect(await save("For forty people.")).toEqual({});
    expect(await words()).toMatchObject({
      input: { id: "c", title: "Book the hall", text: "For forty people." },
    });
    // A second save against the same reading would undo words nobody saw.
    await expect(save("For fifty people.")).rejects.toMatchObject({
      code: "conflict",
      publicMessage: expect.stringContaining("Someone else changed this text"),
    });
    expect(await words()).toMatchObject({
      input: { text: "For forty people." },
    });
  });

  it("offers to track an Inbox item that a follow-up links to", async () => {
    const context = await brain([]);
    const list = mock(async () => [
      {
        id: "req-1",
        entityRef: { entityType: "contact-request", entityId: "req-1" },
        title: "Could we share your field notes?",
        summary: "Grace asks whether we would share our field notes.",
        receivedAt: NOW.toISOString(),
        urgency: "normal" as const,
        actions: [],
      },
    ]);
    context.inbox.registerSource({
      sourceId: "contact-requests",
      displayName: "Requests",
      list,
      act: async () => {},
    });
    shells.get(context)?.getInboxRegistry().finalize();
    const registration = await registered(context);
    const query = {
      trackSource: "contact-requests",
      trackType: "contact-request",
      trackId: "req-1",
    };
    const admin: StudioWorkspaceActor = {
      ...niels,
      userPermissionLevel: "admin",
      visibilityScope: "restricted",
    };
    expect(
      JSON.stringify(await registration.dataProvider(niels, query)),
    ).not.toContain('"actionId":"track"');
    expect(list).not.toHaveBeenCalled();
    expect(
      JSON.stringify(
        await registration.dataProvider(admin, { ...query, trackId: "other" }),
      ),
    ).not.toContain('"actionId":"track"');
    const view = JSON.stringify(await registration.dataProvider(admin, query));
    expect(view).toContain(
      "Grace asks whether we would share our field notes.",
    );
    expect(view).toContain("Trusted readers");
    expect(view).toContain('"submitLabel":"Create shared task"');

    expect(view).toContain('"label":"Track as a task"');
    expect(view).toContain('"actionId":"track"');
    expect(view).toContain('"title":"Could we share your field notes?"');
    expect(view).toContain('"entityId":"req-1"');
    expect(view).toContain('"label":"Assign to"');
  });

  it("tracks an Inbox item as a card that links back to it", async () => {
    const registration = await registered(await brain([]));
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration.actionHandler(
        {
          actionId: "track",
          input: {
            sourceId: "contact-requests",
            entityType: "contact-request",
            entityId: "req-1",
            title: "Reply about the field notes",
            text: "Grace asks whether we would share our field notes.",
            assigneeId: "u-alex",
          },
        },
        niels,
      ),
    ).toEqual({});

    // The follow-up link still names the item: the board says it is tracked.
    const after = JSON.stringify(
      await registration.dataProvider(niels, {
        trackSource: "contact-requests",
        trackType: "contact-request",
        trackId: "req-1",
      }),
    );
    expect(after).toContain("This Inbox item is in Tasks.");
    expect(after).not.toContain('"actionId":"track"');

    const [card] = column(await board(registration), "open");
    expect(card?.title).toBe("Reply about the field notes");
    expect(card?.metadata).toContain("Inbox");
    expect(card?.metadata).toContain("Alex Morgan");
    const links = JSON.stringify(card?.links);
    expect(links).toContain('"label":"Inbox source"');
    expect(links).toContain('"entityType":"contact-request"');
  });

  it("explains no fetch limit under the board", async () => {
    const registration = await registered(await brain([]));
    const view = JSON.stringify(await registration.dataProvider(niels, {}));

    expect(view).not.toContain("board-done-window");
    expect(view).not.toContain("most recently finished");
  });

  // The board's one primary action, in the head, as every page has it.
  it("offers New task as the board's primary action", async () => {
    const registration = await registered(await brain([]));
    const view = JSON.stringify(await registration.dataProvider(niels, {}));

    expect(view).toMatch(/"primaryAction":\{"actionId":"create"/);
    expect(view).not.toContain('"id":"new-card"');
    expect(view).toContain('"label":"New task"');
    expect(view).toContain('"presentation":"disclosure"');
  });

  it("adds a card from the board to To do", async () => {
    const registration = await registered(await brain([]));
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration.actionHandler(
        {
          actionId: "create",
          input: {
            title: "Order name badges",
            text: "Two hundred, with the new logo.",
            assigneeId: "u-alex",
          },
        },
        niels,
      ),
    ).toEqual({});

    const [card] = column(await board(registration), "open");
    expect(card?.title).toBe("Order name badges");
    // Where it came from is said only when it came from somewhere.
    expect(card?.metadata).toEqual(["Alex Morgan", "now"]);
    expect(card?.metadata).toContain("Alex Morgan");
    expect(card?.links ?? []).toEqual([]);
  });

  it("offers the brain's members to assign a new card to", async () => {
    const registration = await registered(await brain([]));
    const view = JSON.stringify(await registration.dataProvider(niels, {}));

    expect(view).toContain('"name":"assigneeId"');
    expect(view).toContain('"control":"select"');
    expect(view).toContain('{"value":"u-alex","label":"Alex Morgan"}');
    expect(view).toContain('{"value":"u-sam","label":"Sam Rivera"}');
  });

  it("summarises the member's deadlines once, even with an earlier deadline in the same column", async () => {
    const registration = await registered(await brain([]));
    if (!registration.actionHandler || !registration.attentionProvider)
      throw new Error("Missing task capabilities");
    const sam: StudioWorkspaceActor = {
      ...niels,
      userId: "u-sam",
      actor: { kind: "user", userId: "u-sam" },
    };
    for (const [assigneeId, dueDate] of [
      ["u-alex", "2026-10-13"],
      ["u-sam", "2026-10-16"],
      ["u-sam", "2026-10-14"],
      ["u-sam", "2026-10-15"],
    ] as const) {
      await registration.actionHandler(
        {
          actionId: "create",
          input: { title: `For ${assigneeId} ${dueDate}`, assigneeId, dueDate },
        },
        niels,
      );
      if (dueDate === "2026-10-16")
        expect(await registration.attentionProvider(sam)).toEqual([]);
    }
    expect(await registration.attentionProvider(sam)).toMatchObject([
      {
        detail: "Overdue · Due today",
        action: { query: { view: "list", assigned: "me", sort: "due" } },
      },
    ]);
  });

  it("filters by the caller's member id, not display name, before the column limit", async () => {
    const context = await brain([]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");
    const sam: StudioWorkspaceActor = {
      ...niels,
      userId: "u-sam",
      actor: { kind: "user", userId: "u-sam" },
      displayName: "Sam Rivera",
    };
    for (const [title, assigneeId] of [
      ["Mine", "u-sam"],
      ["Theirs", "u-alex"],
    ] as const) {
      await registration.actionHandler(
        { actionId: "create", input: { title, assigneeId } },
        niels,
      );
    }
    for (let i = 0; i < 101; i++) {
      const metadata: ActionItemMetadata = {
        origin: "board",
        capturedAt: daysAgo(0),
        status: "open",
        assignedTo: [{ name: "Sam Rivera", id: "user:other" }],
      };
      await context.entityService.createEntity({
        entity: {
          id: `other-${i}`,
          entityType: "action-item",
          visibility: "shared",
          metadata,
          content: adapter.composeContent(
            "Action item: Other",
            "Not mine",
            metadata,
          ),
        },
      });
    }
    const reads = spyOn(context.entityService, "listEntities");
    const departed = {
      ...sam,
      userId: "former",
      actor: { kind: "user" as const, userId: "former" },
    };
    await expect(
      registration.dataProvider(departed, { assigned: "me" }),
    ).rejects.toThrow();
    const data = await registration.dataProvider(sam, { assigned: "me" });
    // One read per column, filtered by the member: never a page of others.
    const columnReads = reads.mock.calls.filter(
      ([request]) => request.options?.filter?.metadata?.["status"] === "open",
    );
    expect(columnReads).toHaveLength(1);
    expect(columnReads[0]?.[0].options?.filter?.metadataIncludes).toEqual({
      assignedTo: { id: "user:u-sam" },
    });
    reads.mockRestore();
    expect(data).toMatchObject({
      view: {
        headQuery: {
          key: "assigned",
          value: "me",
          options: [{ value: "me", label: "Assigned to me" }],
        },
      },
    });
    const { view } = z
      .object({ view: z.object({ blocks: z.array(detailSchema) }) })
      .parse(data);
    const detail = view.blocks[0];
    if (!detail) throw new Error("Missing board");
    expect(column(detail.master, "open").map((card) => card.title)).toEqual([
      "Mine",
    ]);
    expect(column(await board(registration), "open")).toHaveLength(100);
    expect(await registration.dataProvider(niels)).not.toHaveProperty(
      "view.headQuery",
    );
  });

  it("checks decision access, standing, revision and audience before adding a linked card", async () => {
    const context = await brain([]);
    const registration = await registered(context);
    const run = registration.actionHandler;
    if (!run) throw new Error("Missing Board");
    for (const id of ["active", "superseded", "hidden"]) {
      await context.entityService.createEntity({
        entity: {
          id,
          entityType: "decision",
          metadata: { status: id === "superseded" ? id : "active" },
          content: "Launch",
          visibility: id === "hidden" ? "restricted" : "shared",
        },
      });
      const source = await context.entityService.getEntity({
        entityType: "decision",
        id,
        visibilityScope: "restricted",
      });
      if (!source) throw new Error("Missing source");
      const input = {
        title: "Launch",
        sourceDecisionId: id,
        sourceDecisionHash: source.contentHash,
        expectedVisibility: "shared",
      };
      for (const patch of [
        { sourceDecisionHash: "stale" },
        { sourceNoteId: "note" },
        { expectedVisibility: "public" },
      ])
        expect(
          await run(
            { actionId: "create", input: { ...input, ...patch } },
            niels,
          ),
        ).toHaveProperty("status");
      const result = await run({ actionId: "create", input }, niels);
      if (id === "active") expect(result).toEqual({});
      else expect(result).toHaveProperty("status");
    }
    const cards = column(await board(registration), "open");
    expect(cards).toHaveLength(1);
    expect(cards[0]?.links).toContainEqual(
      expect.objectContaining({ label: "Open source decision" }),
    );
  });
  it("checks source access, audience and the saved revision before linking a note", async () => {
    const context = await brain([]);
    const registration = await registered(context);
    const run = registration.actionHandler;
    if (!run) throw new Error("Board has no actions");
    for (const visibility of ["restricted", "shared"] as const) {
      await context.entityService.createEntity({
        entity: {
          entityType: "note",
          id: visibility,
          content: "# Friday",
          metadata: {},
          visibility,
        },
      });
    }
    const source = await context.entityService.getEntity({
      entityType: "note",
      id: "shared",
      visibilityScope: "shared",
    });
    if (!source) throw new Error("No note");
    const input = {
      title: "Follow up",
      sourceNoteId: "shared",
      sourceNoteHash: source.contentHash,
      expectedVisibility: "shared",
    };
    for (const patch of [
      { sourceNoteId: "restricted" },
      { sourceNoteId: "gone" },
      { sourceNoteHash: "stale" },
      { expectedVisibility: "public" },
    ]) {
      expect(
        await run({ actionId: "create", input: { ...input, ...patch } }, niels),
      ).toHaveProperty("status");
    }
    expect(column(await board(registration), "open")).toHaveLength(0);
    expect(await run({ actionId: "create", input }, niels)).toEqual({});
    const [card] = column(await board(registration), "open");
    expect(card?.links).toContainEqual(
      expect.objectContaining({ label: "Open source note" }),
    );
    expect(
      await context.entityService.getEntity({
        entityType: "note",
        id: "shared",
        visibilityScope: "shared",
      }),
    ).toEqual(source);
  });

  it("cannot copy a Shared note onto a public Board, even as an admin", async () => {
    const context = await brain([]);
    await context.entityService.createEntity({
      entity: {
        entityType: "note",
        id: "team",
        content: "Internal",
        metadata: {},
        visibility: "shared",
      },
    });
    const note = await context.entityService.getEntity({
      entityType: "note",
      id: "team",
      visibilityScope: "shared",
    });
    if (!note) throw new Error("Missing note");
    await registerBoardWorkspace(boardContextFor(context), {
      visibility: "public",
    });
    const registration = studios.get(context)?.registered.at(-1);
    if (!registration?.actionHandler) throw new Error("No board");
    const result = await registration.actionHandler(
      {
        actionId: "create",
        input: {
          title: "Internal",
          sourceNoteId: note.id,
          sourceNoteHash: note.contentHash,
          expectedVisibility: "public",
        },
      },
      { ...niels, userPermissionLevel: "admin", visibilityScope: "restricted" },
    );
    expect(result).toEqual({
      status: expect.stringContaining("cannot be shared"),
    });
    expect(column(await board(registration), "open")).toHaveLength(0);
  });

  it("assigns a new card to the member chosen, by id", async () => {
    const context = await brain([]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    await registration.actionHandler(
      {
        actionId: "create",
        input: { title: "Rent tables", assigneeId: "u-sam" },
      },
      niels,
    );

    const [stored] = await context.entityService.listEntities(
      {
        entityType: "action-item",
        options: { filter: { visibilityScope: "shared" } },
      },
      actionItemSchema,
    );
    expect(stored?.metadata.assignedTo).toEqual([
      { name: "Sam Rivera", id: "user:u-sam" },
    ]);
  });

  it("refuses a due date that is not a calendar date", async () => {
    const registration = await registered(await brain([]));
    if (!registration.actionHandler) throw new Error("Board has no actions");

    const outcome = await registration
      .actionHandler(
        {
          actionId: "create",
          input: { title: "Book the venue", dueDate: "2026-02-30" },
        },
        niels,
      )
      .then(
        () => "ran",
        () => "refused",
      );

    expect(outcome).toBe("refused");
  });

  it("refuses to assign a card to someone who is not a member", async () => {
    const context = await brain([]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration.actionHandler(
        {
          actionId: "create",
          input: { title: "Rent tables", assigneeId: "u-gone" },
        },
        niels,
      ),
    ).toEqual({ status: "That person is not a member of this brain." });
    expect(
      await context.entityService.listEntities({
        entityType: "action-item",
        options: { filter: { visibilityScope: "shared" } },
      }),
    ).toEqual([]);
  });

  it("adds a note under the signed-in name", async () => {
    const context = await brain([
      { id: "a", text: "Draft the checklist", status: "open" },
    ]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration.actionHandler(
        { actionId: "note", input: { id: "a", text: "Started a draft." } },
        niels,
      ),
    ).toEqual({});

    const stored = await context.entityService.getEntity(
      { entityType: "action-item", id: "a", visibilityScope: "restricted" },
      actionItemSchema,
    );
    expect(stored?.content).toContain("— Started a draft.");
    expect(stored?.content).toContain("Niels Ward");
    const detail = await boardDetail(registration, { card: "a" });
    expect(JSON.stringify(detail.open?.blocks)).toContain("Started a draft.");
  });

  it("moves a card and records who moved it", async () => {
    const context = await brain([
      { id: "a", text: "Draft the checklist", status: "open" },
    ]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    const outcome = await registration.actionHandler(
      {
        actionId: "block",
        input: { entityType: "action-item", entityId: "a", from: "open" },
      },
      niels,
    );

    // A move that lands says nothing: the card in its new column says it.
    expect(outcome).toEqual({});

    const stored = await context.entityService.getEntity(
      { entityType: "action-item", id: "a", visibilityScope: "restricted" },
      actionItemSchema,
    );
    expect(stored?.metadata.status).toBe("blocked");
  });

  it("drops a card off the board", async () => {
    const context = await brain([
      { id: "a", text: "Draft the checklist", status: "open" },
    ]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    await registration.actionHandler(
      {
        actionId: "drop",
        input: { entityType: "action-item", entityId: "a", from: "open" },
      },
      niels,
    );

    expect(
      JSON.stringify(await registration.dataProvider(niels)),
    ).not.toContain("Draft the checklist");
  });

  it("reports a move from a column the card has already left", async () => {
    const registration = await registered(
      await brain([{ id: "a", text: "Write the invitation", status: "doing" }]),
    );
    if (!registration.actionHandler) throw new Error("Board has no actions");

    // Reported in the action result, not as an error the host would redact.
    expect(
      await registration.actionHandler(
        {
          actionId: "finish",
          input: { entityType: "action-item", entityId: "a", from: "open" },
        },
        niels,
      ),
    ).toEqual({
      status: "This task is now Doing; your move was not applied.",
    });
  });

  it("refuses a step the card's state does not allow", async () => {
    const registration = await registered(
      await brain([{ id: "a", text: "Write the invitation", status: "done" }]),
    );
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration
        .actionHandler(
          {
            actionId: "block",
            input: { entityType: "action-item", entityId: "a", from: "done" },
          },
          niels,
        )
        .catch((error: unknown) => error),
    ).toMatchObject({
      code: "conflict",
      publicMessage: "Block isn't possible while it's done",
    });
  });

  it("moves an action item from Studio, which names only the entry", async () => {
    const context = await brain([
      { id: "a", text: "Draft the checklist", status: "open" },
    ]);
    const registration = await registered(context);
    if (!registration.actionHandler) throw new Error("Board has no actions");

    expect(
      await registration.actionHandler(
        {
          actionId: "start",
          input: { entityType: "action-item", entityId: "a" },
        },
        niels,
      ),
    ).toEqual({});
    const stored = await context.entityService.getEntity(
      { entityType: "action-item", id: "a", visibilityScope: "restricted" },
      actionItemSchema,
    );
    expect(stored?.metadata.status).toBe("doing");
  });

  it("has the brain read what the page shows, at its filters", async () => {
    const { ask } = await registered(await brain([]));
    expect(ask?.permission).toBe("trusted");
    expect(ask?.presentTool).toBe("action-board_list");
    expect(
      ask?.reading({ view: "list", sort: "due", assigned: "me" }).input,
    ).toMatchObject({ view: "list", sort: "due", assigned: "me" });
    expect(ask?.reading({})).toEqual({ tool: "action-board_list", input: {} });
    expect(
      ask?.reading({ assigned: "me", project: "Harbor", trackId: "mail-1" }),
    ).toEqual({
      tool: "action-board_list",
      input: { assigned: "me", project: "Harbor" },
    });
    // What the page does not know as a filter, it does not filter on.
    expect(
      ask?.reading({ assigned: "u-sam", project: "x".repeat(200) }).input,
    ).toEqual({});
  });

  it("declares the action item's lifecycle, which the card moves follow", async () => {
    const registration = await registered(await brain([]));
    expect(registration.lifecycle?.entityType).toBe("action-item");
    expect(registration.lifecycle?.states.map((state) => state.label)).toEqual([
      "To do",
      "Doing",
      "Blocked",
      "Done",
      "Dropped",
    ]);
    expect(
      registration.lifecycle?.steps.find((step) => step.action === "drop")
        ?.asks,
    ).toBe(
      "Drop this task? It leaves the board; the list keeps it, under Dropped.",
    );
  });
});

/** The Board's tools in this brain, its members known to its auth. */
async function boardTools(
  context: ServicePluginContext,
): Promise<{ list: Tool; act: Tool }> {
  const shell = shells.get(context);
  if (!shell) throw new Error("No brain");
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      listUsers: async () => [
        {
          userId: "u-guest",
          personId: "p-guest",
          displayName: "Reader",
          role: "public",
          status: "active",
          permissionLevel: "public",
          isAnchor: false,
        },
        ...MEMBERS.map((member) => ({
          userId: member.id,
          personId: member.id,
          displayName: member.name,
          role: "trusted" as const,
          status: "active" as const,
          permissionLevel: "trusted" as const,
          isAnchor: false,
        })),
      ],
    }),
  );
  const capabilities = await registerAll(
    shell,
    createActionBoardPlugins({ cardVisibility: "shared" }),
  );
  const tools = capabilities.flatMap((entry) => entry.tools);
  const named = (name: string): Tool => {
    const tool = tools.find((entry) => entry.name === name);
    if (!tool) throw new Error(`No ${name}`);
    return tool;
  };
  return { list: named("action-board_list"), act: named("action-board_act") };
}

const alexInMatrix: ToolContext = {
  interfaceType: "matrix",
  actor: { kind: "user", userId: "u-alex" },
  displayName: "Alex Morgan",
  userPermissionLevel: "trusted",
  conversationId: "matrix:!room",
  channelId: "!room",
  channelName: "Team",
};

async function statusOf(
  context: ServicePluginContext,
  id: string,
): Promise<string | undefined> {
  return (
    await context.entityService.getEntity(
      { entityType: "action-item", id, visibilityScope: "shared" },
      actionItemSchema,
    )
  )?.metadata.status;
}

async function openRoom(list: Tool): Promise<OpenCard> {
  const read = await list.handler({ card: "room" }, alexInMatrix);
  return z.object({ data: z.object({ open: openCardSchema }) }).parse(read).data
    .open;
}

describe("the agent's Board tools", () => {
  it("grounds requested consequences in the visible updated card and unfinished work from its source conversation", async () => {
    const context = await brain([
      {
        id: "room",
        text: "Venue must confirm access",
        assignee: "Mina",
        status: "blocked",
        dueDate: "2027-01-08",
      },
      { id: "posters", text: "Need room number", status: "blocked" },
      { id: "done", text: "Old plans", status: "done" },
      {
        id: "other",
        text: "Another launch",
        status: "open",
        conversationId: "conv-2",
      },
      {
        id: "secret",
        text: "Private detail",
        status: "blocked",
        visibility: "restricted",
      },
    ]);
    const shell = shells.get(context);
    if (!shell) throw new Error("No brain");
    const judge = mock(async () => ({ verdict: { explain: true } }));
    Object.assign(shell, { judge });
    const request = {
      phase: "confirmation" as const,
      confirmedAction: {
        toolName: "action-board_act",
        action: "update",
        itemId: "room",
      },
      userPermissionLevel: "trusted" as const,
      conversationId: "chat",
      interfaceType: "web-chat",
      message:
        "Give Mina until Friday and explain what changes for everyone else.",
    };
    const board = boardContextFor(context);
    const read = spyOn(board.entityService, "listEntities");
    const evidence = await boardConfirmationEvidence(board, shell, request);
    expect(evidence).toMatchObject([
      { id: "room", source: "confirmation-evidence" },
    ]);
    const facts = evidence[0]?.content;
    for (const value of [
      "2027-01-08",
      "Mina",
      "blocked",
      "Venue must confirm access",
      "Need room number",
    ])
      expect(facts).toContain(value);
    for (const value of ["Private detail", "Another launch", "Old plans"])
      expect(facts).not.toContain(value);
    expect(judge).toHaveBeenCalledWith(
      expect.objectContaining({ material: request.message }),
    );
    expect(
      await boardConfirmationEvidence(board, shell, {
        ...request,
        confirmedAction: { ...request.confirmedAction, itemId: "secret" },
      }),
    ).toEqual([]);
    judge.mockResolvedValue({ verdict: { explain: false } });
    expect(
      await boardConfirmationEvidence(board, shell, {
        ...request,
        message: "Change the date only.",
      }),
    ).toEqual([]);
    expect(read).toHaveBeenCalledTimes(1);
    judge.mockClear();
    for (const change of [
      { phase: undefined },
      { userPermissionLevel: "public" as const },
      { confirmedAction: { ...request.confirmedAction, action: "create" } },
      {
        confirmedAction: {
          ...request.confirmedAction,
          toolName: "unrelated_act",
        },
      },
    ])
      expect(
        await boardConfirmationEvidence(board, shell, {
          ...request,
          ...change,
        }),
      ).toEqual([]);
    expect(judge).not.toHaveBeenCalled();
  });

  function withProjects(context: ServicePluginContext): void {
    const shell = shells.get(context);
    if (!shell) throw new Error("No brain");
    spyOn(shell.getEntityRegistry(), "getGroupings").mockReturnValue([
      {
        key: "projects",
        field: "projects",
        label: "Projects",
        types: ["action-item", "note"],
        multiple: true,
      },
    ]);
  }

  it("counts the entire visible Board before limiting the Done column", async () => {
    const context = await brain([
      ...Array.from({ length: 23 }, (_, i) => ({
        id: `finished-${i}`,
        text: `Task ${i}`,
        status: "done" as const,
      })),
      {
        id: "secret",
        text: "secret",
        status: "done",
        visibility: "restricted",
      },
    ]);
    const { list } = await boardTools(context);
    expect(await list.handler({ present: true }, alexInMatrix)).toMatchObject({
      data: { pageView: { query: { view: "board" }, total: 23 } },
    });
    expect(await list.handler({}, alexInMatrix)).not.toHaveProperty(
      "data.pageView",
    );
    // Words, a status or an order are the list's, whatever is named with them.
    expect(
      await list.handler({ view: "board", q: "Task 7" }, alexInMatrix),
    ).toMatchObject({ data: { total: 1, cards: [{ id: "finished-7" }] } });
    expect(
      JSON.stringify(
        await list.handler(
          { view: "board", status: "done", present: true },
          alexInMatrix,
        ),
      ),
    ).toContain("The board takes no q, status or sort");
    for (const input of [
      { view: "board", status: "done" },
      { project: "unknown" },
      { view: "setup" },
      { card: "finished-0" },
      { projectScope: "missing" },
    ])
      expect(
        await list.handler({ ...input, present: true }, alexInMatrix),
      ).not.toHaveProperty("data.pageView");
  });
  it("lists only the caller's own cards when asked for those", async () => {
    const context = await brain([]);
    const { list, act } = await boardTools(context);
    const ask = await act.handler(
      {
        action: "create",
        items: [
          { title: "Mine", assigneeId: "u-alex" },
          { title: "Sam's", assigneeId: "u-sam" },
          { title: "Nobody's" },
        ],
      },
      alexInMatrix,
    );
    if (!("needsConfirmation" in ask)) throw new Error("Expected one review");
    await act.handler(ask.args, alexInMatrix);
    const titles = async (
      input: Record<string, unknown>,
      caller = alexInMatrix,
    ): Promise<string[]> =>
      z
        .object({
          data: z.object({ cards: z.array(z.object({ title: z.string() })) }),
        })
        .parse(await list.handler(input, caller))
        .data.cards.map(({ title }) => title)
        .sort();

    expect(await titles({})).toEqual(["Mine", "Nobody's", "Sam's"]);
    expect(await titles({ assigned: "me" })).toEqual(["Mine"]);
    expect(
      await list.handler(
        { present: true, assigned: "me", sort: "due" },
        alexInMatrix,
      ),
    ).toMatchObject({
      data: {
        pageView: {
          total: 1,
          query: { view: "list", assigned: "me", sort: "due" },
        },
      },
    });
    expect(
      await list.handler(
        { present: true, assigned: "me" },
        { ...alexInMatrix, actor: { kind: "user", userId: "u-niels" } },
      ),
    ).not.toHaveProperty("data.pageView");
    // Someone who is no member has no cards, and is not given everyone's.
    expect(
      await titles(
        { assigned: "me" },
        { ...alexInMatrix, actor: { kind: "user", userId: "u-niels" } },
      ),
    ).toEqual([]);
  });

  it("moves and dates several cards on one approval that says so", async () => {
    const context = await brain([
      { id: "c1", text: "Pick the route", status: "open" },
      { id: "c2", text: "Print the maps", status: "blocked" },
    ]);
    const { list, act } = await boardTools(context);
    // What the list says of a card is enough to change it.
    const { cards } = z
      .object({
        data: z.object({
          cards: z.array(z.object({ id: z.string(), revision: z.string() })),
        }),
      })
      .parse(await list.handler({}, alexInMatrix)).data;
    const items = cards.map(({ id, revision }) => ({
      id,
      revision,
      dueDate: "2027-01-12",
      status: "doing",
    }));
    const ask = await act.handler({ action: "update", items }, alexInMatrix);
    if (!("needsConfirmation" in ask)) throw new Error("Expected one review");
    expect(ask.preview).toBe(
      [
        "1. Pick the route — To do → Doing; owner: unassigned (unchanged); due: none → Tuesday 2027-01-12",
        "2. Print the maps — Blocked → Doing; owner: unassigned (unchanged); due: none → Tuesday 2027-01-12",
      ].join("\n"),
    );
    expect(await act.handler(ask.args, alexInMatrix)).toMatchObject({
      success: true,
      data: { done: 2 },
    });
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: {
        cards: [
          { status: "doing", dueDate: "2027-01-12" },
          { status: "doing", dueDate: "2027-01-12" },
        ],
      },
    });
  });

  it("still dates a card that was moved between proposal and approval", async () => {
    const context = await brain([
      { id: "c1", text: "Pick the route", status: "open" },
    ]);
    const { list, act } = await boardTools(context);
    const [card] = z
      .object({
        data: z.object({ cards: z.array(z.object({ revision: z.string() })) }),
      })
      .parse(await list.handler({}, alexInMatrix)).data.cards;
    const ask = await act.handler(
      {
        action: "update",
        items: [{ id: "c1", revision: card?.revision, dueDate: "2027-01-12" }],
      },
      alexInMatrix,
    );
    if (!("needsConfirmation" in ask)) throw new Error("Expected a review");
    await act.handler(
      {
        action: "start",
        items: [{ entityType: "action-item", entityId: "c1" }],
      },
      alexInMatrix,
    );
    expect(await act.handler(ask.args, alexInMatrix)).toMatchObject({
      data: { done: 1 },
    });
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [{ status: "doing", dueDate: "2027-01-12" }] },
    });
  });

  it("refuses a column no step leads to, and one the card is already in", async () => {
    const context = await brain([
      { id: "c1", text: "Print the maps", status: "blocked" },
    ]);
    const { list, act } = await boardTools(context);
    const { open } = z
      .object({ data: z.object({ open: openCardSchema }) })
      .parse(await list.handler({ card: "c1" }, alexInMatrix)).data;
    const moveTo = async (status: string): Promise<string> =>
      JSON.stringify(
        await act.handler(
          {
            action: "update",
            items: [{ id: "c1", revision: open.revision, status }],
          },
          alexInMatrix,
        ),
      );
    expect(await moveTo("open")).toContain(
      "A task can't go from Blocked to To do.",
    );
    expect(await moveTo("blocked")).toContain("No change to the owner");
  });

  it("confirms a project card before creating it, then changes only the requested membership", async () => {
    const context = await brain([]);
    withProjects(context);
    const { list, act } = await boardTools(context);
    await act.handler(
      { action: "create", items: [{ title: "Bypass", project: "Harbor" }] },
      alexInMatrix,
    );
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [] },
    });
    const ask = await act.handler(
      {
        action: "create-in-project",
        items: [{ title: "Review budget", project: "Harbor" }],
      },
      alexInMatrix,
    );
    if (!("needsConfirmation" in ask))
      throw new Error("Expected review before creating a project card");
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [] },
    });
    expect(await act.handler(ask.args, alexInMatrix)).toMatchObject({
      success: true,
    });
    const [card] = z
      .object({
        data: z.object({
          cards: z.array(
            z.object({ id: z.string(), projects: z.array(z.string()) }),
          ),
        }),
      })
      .parse(await list.handler({}, alexInMatrix)).data.cards;
    if (!card) throw new Error("Card missing");
    expect(card.projects).toEqual(["Harbor"]);
    const open = async (): Promise<OpenCard> =>
      z
        .object({ data: z.object({ open: openCardSchema }) })
        .parse(await list.handler({ card: card.id }, alexInMatrix)).data.open;
    const { revision } = await open();
    const update = await act.handler(
      { action: "update", items: [{ id: card.id, revision, project: "Fair" }] },
      alexInMatrix,
    );
    if (!("needsConfirmation" in update)) throw new Error("Expected review");
    expect((await open()).projects).toEqual(["Harbor"]);
    expect(await act.handler(update.args, alexInMatrix)).toMatchObject({
      success: true,
    });
    expect((await open()).projects).toEqual(["Harbor", "Fair"]);
  });

  it("requires review before chat copies admin material to a shared card", async () => {
    const context = await brain([]);
    const { list, act } = await boardTools(context);
    const agent = act.agentVariant?.("admin");
    if (!agent) throw new Error("Missing Board agent");
    const admin = { ...alexInMatrix, userPermissionLevel: "admin" as const };
    const input = {
      action: "create",
      items: [
        {
          title: "Grant eligibility",
          text: "Private funder",
          dueDate: "2027-01-07",
        },
      ],
    };
    const ask = await agent.handler(input, admin);
    if (!("needsConfirmation" in ask)) throw new Error("Shared without review");
    expect(JSON.stringify(ask)).toContain("Wider audience: shared");
    expect(JSON.stringify(ask)).toContain("due Thursday 2027-01-07");
    expect(JSON.stringify(ask)).toContain("Private funder");
    expect(await list.handler({}, admin)).toMatchObject({
      data: { cards: [] },
    });
    expect(await act.handler(ask.args, admin)).toMatchObject({ success: true });
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [{ title: "Grant eligibility" }] },
    });
    expect(
      await agent.handler(
        { action: "create", items: [{ title: "Team work" }] },
        alexInMatrix,
      ),
    ).toMatchObject({ success: true });
    expect(
      await act.handler(
        { action: "create", items: [{ title: "Direct" }] },
        admin,
      ),
    ).toMatchObject({ success: true });
  });

  it("never offers restricted memberships to a wider card audience, even for an admin", async () => {
    const context = await brain([]);
    withProjects(context);
    await context.entityService.createEntity({
      entity: {
        entityType: "note",
        id: "budget",
        visibility: "restricted",
        metadata: {},
        content: "---\nprojects: [Hidden]\n---\n# Budget",
      },
      options: { contentForm: "document" },
    });
    const { list, act } = await boardTools(context);
    const response = await act.handler(
      {
        action: "track",
        items: [
          {
            sourceId: "notes",
            entityType: "note",
            entityId: "budget",
            title: "Review budget",
            text: "Check amounts",
          },
        ],
      },
      { ...alexInMatrix, userPermissionLevel: "admin" },
    );
    expect(response).toMatchObject({ success: false });
    expect(JSON.stringify(response)).not.toContain("Hidden");
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [] },
    });
  });

  it("inherits the visible source's exact memberships when tracking a note", async () => {
    const context = await brain([]);
    withProjects(context);
    await context.entityService.createEntity({
      entity: {
        entityType: "note",
        id: "budget",
        visibility: "shared",
        metadata: {},
        content: "---\nprojects: [Harbor, Fair]\n---\n# Budget",
      },
      options: { contentForm: "document" },
    });
    const { list, act } = await boardTools(context);
    const ask = await act.handler(
      {
        action: "track",
        items: [
          {
            sourceId: "notes",
            entityType: "note",
            entityId: "budget",
            title: "Check budget",
            text: "Check amounts",
          },
        ],
      },
      alexInMatrix,
    );
    if (!("needsConfirmation" in ask))
      throw new Error("Expected review of inherited projects");
    expect(await act.handler(ask.args, alexInMatrix)).toMatchObject({
      success: true,
    });
    expect(await list.handler({}, alexInMatrix)).toMatchObject({
      data: { cards: [{ projects: ["Harbor", "Fair"] }] },
    });
  });

  it("distinguishes the completed task from its old description only while Done", async () => {
    const text = "Still waiting for the venue to confirm step-free access.";
    const context = await brain([
      { id: "room", title: "Confirm access", text, status: "blocked" },
    ]);
    const { list, act } = await boardTools(context);
    const items = [{ entityType: "action-item", entityId: "room" }];
    expect(await openRoom(list)).not.toHaveProperty("statusContext");
    await act.handler({ action: "finish", items }, alexInMatrix);
    const done = await openRoom(list);
    expect(done).toMatchObject({
      status: "done",
      statusContext: expect.stringContaining("historical"),
      text,
    });
    expect(done.notes).toBeUndefined();
    await act.handler({ action: "reopen", items }, alexInMatrix);
    const reopened = await openRoom(list);
    expect(reopened).toMatchObject({ status: "open", text });
    expect(reopened).not.toHaveProperty("statusContext");
  });

  it("says that what a card in Doing waited for may be settled, until it is blocked again", async () => {
    const text = "Needs a confirmed room number.";
    const context = await brain([
      { id: "room", title: "Print posters", text, status: "blocked" },
    ]);
    const { list, act } = await boardTools(context);
    const items = [{ entityType: "action-item", entityId: "room" }];
    await act.handler({ action: "start", items }, alexInMatrix);
    expect(await openRoom(list)).toMatchObject({
      status: "doing",
      statusContext: expect.stringContaining("may already be settled"),
      text,
    });
    await act.handler({ action: "block", items }, alexInMatrix);
    const blocked = await openRoom(list);
    expect(blocked).toMatchObject({ status: "blocked", text });
    expect(blocked).not.toHaveProperty("statusContext");
  });

  it("flags notes in the list but returns their contents only on the card they belong to", async () => {
    const context = await brain([
      { id: "posters", text: "Need a room number", status: "blocked" },
      {
        id: "room",
        text: "Confirm access",
        status: "done",
        notes: "- Mina — Use room 214 on the posters.",
      },
    ]);
    const { list } = await boardTools(context);
    const summary = await list.handler({}, alexInMatrix);
    expect(summary).toMatchObject({
      data: {
        cards: [
          { id: "posters" },
          { id: "room", status: "done", hasNotes: true },
        ],
      },
    });
    expect(summary).not.toHaveProperty("data.cards.0.hasNotes");
    expect(JSON.stringify(summary)).not.toContain("214");
    const blocker = await list.handler({ card: "posters" }, alexInMatrix);
    expect(JSON.stringify(blocker)).not.toContain("214");
    expect((await openRoom(list)).notes).toContain("Use room 214");
  });

  it("points a blocked detail read only to visible Done cards with notes from its source", async () => {
    const done = {
      status: "done" as const,
      text: "Confirm access",
      notes: "- Mina — Use room 214.",
      dueDate: "2027-01-08",
    };
    const context = await brain([
      { id: "posters", text: "Need a room number", status: "blocked" },
      { ...done, id: "room" },
      { ...done, id: "another", conversationId: "conv-2" },
      { ...done, id: "private", visibility: "restricted" },
      { ...done, id: "pending", status: "doing" },
      { ...done, id: "empty", notes: "" },
    ]);
    const { list } = await boardTools(context);
    const result = await list.handler({ card: "posters" }, alexInMatrix);
    expect(result).toHaveProperty("data.sameSourceDoneCardsWithNotes", [
      { id: "room", title: "Confirm access" },
    ]);
    for (const input of [
      {},
      { card: "pending" },
      { card: "missing" },
      { card: "posters", status: "done" },
    ]) {
      expect(await list.handler(input, alexInMatrix)).not.toHaveProperty(
        "data.sameSourceDoneCardsWithNotes",
      );
    }
  });

  it("reads the cards, the members, and which member the caller is", async () => {
    const context = await brain([
      { id: "c1", text: "Book the venue", status: "open" },
      { id: "c2", text: "Send the invites", status: "doing" },
    ]);
    const { list } = await boardTools(context);

    const read = await list.handler({}, alexInMatrix);

    expect(read).toMatchObject({
      success: true,
      data: {
        you: "u-alex",
        members: MEMBERS,
        cards: [
          { id: "c1", status: "open" },
          { id: "c2", status: "doing" },
        ],
      },
    });
    expect(
      await list.handler(
        {},
        { ...alexInMatrix, actor: { kind: "user", userId: "u-guest" } },
      ),
    ).not.toMatchObject({ data: { you: expect.anything() } });
  });

  it("refuses a Public reader's id submitted directly to the Board", async () => {
    const context = await brain([]);
    const { act } = await boardTools(context);
    await act.handler(
      { action: "create", items: [{ title: "Book", assigneeId: "u-guest" }] },
      alexInMatrix,
    );
    expect(
      await context.entityService.listEntities({
        entityType: "action-item",
        options: { filter: { visibilityScope: "shared" } },
      }),
    ).toEqual([]);
  });

  it("adds one card at once, naming the conversation it was asked in", async () => {
    const context = await brain([]);
    const { act } = await boardTools(context);

    const response = await act.handler(
      {
        action: "create",
        items: [
          {
            title: "Book the venue",
            dueDate: "2026-12-18",
            assigneeId: "u-sam",
          },
        ],
      },
      alexInMatrix,
    );

    expect(response).toMatchObject({ success: true, data: { done: 1 } });
    const [stored] = await context.entityService.listEntities(
      {
        entityType: "action-item",
        options: { filter: { visibilityScope: "shared" } },
      },
      actionItemSchema,
    );
    expect(stored?.metadata).toMatchObject({
      origin: "conversation",
      conversationId: "matrix:!room",
      interfaceType: "matrix",
      channelId: "!room",
      channelName: "Team",
      dueDate: "2026-12-18",
      assignedTo: [{ name: "Sam Rivera", id: "user:u-sam" }],
    });
  });

  it("confirms and applies the owner and due date together on the same blocked card", async () => {
    const context = await brain([
      {
        id: "room",
        text: "Book the room",
        status: "blocked",
        assignee: "Sam Rivera",
        notes: "- Call tomorrow",
      },
    ]);
    const { list, act } = await boardTools(context);
    const { revision } = await openRoom(list);
    const item = {
      id: "room",
      revision,
      dueDate: "2027-01-07",
      assigneeId: "u-alex",
    };
    const asked = await act.handler(
      { action: "update", items: [item] },
      alexInMatrix,
    );
    if (!("needsConfirmation" in asked)) throw new Error("Not asked");
    expect(asked.preview).toContain("Book the room");
    expect(asked.preview).toContain("Alex Morgan");
    expect(asked.preview).toContain("2027-01-07");
    expect(await openRoom(list)).toMatchObject({
      revision,
      assignees: ["Sam Rivera"],
    });
    expect(await act.handler(asked.args, alexInMatrix)).toMatchObject({
      data: { done: 1 },
    });
    expect(await openRoom(list)).toMatchObject({
      status: "blocked",
      assignees: ["Alex Morgan"],
      dueDate: "2027-01-07",
      notes: "- Call tomorrow",
    });
    expect(
      await act.handler({ action: "update", items: [item] }, alexInMatrix),
    ).toMatchObject({ success: false });
  });

  it("does not apply a partial, unauthorized or stale change", async () => {
    const context = await brain([
      { id: "room", text: "Book the room", status: "open" },
    ]);
    const { list, act } = await boardTools(context);
    const { revision } = await openRoom(list);
    const ask = (fields: Record<string, string>): ReturnType<Tool["handler"]> =>
      act.handler(
        { action: "update", items: [{ id: "room", revision, ...fields }] },
        alexInMatrix,
      );
    const dueDate = "2027-01-07";
    for (const fields of [
      {},
      { dueDate, assigneeId: "u-guest" },
      { dueDate: "2027-02-30" },
      { dueDate, id: "missing" },
    ]) {
      expect(await ask(fields)).toMatchObject({ success: false });
    }
    const asked = await ask({ dueDate });
    if (!("needsConfirmation" in asked)) throw new Error("Not asked");
    expect(asked.preview).toContain("owner: unassigned (unchanged)");
    await act.handler(
      { action: "note", items: [{ id: "room", text: "New information" }] },
      alexInMatrix,
    );
    expect(await act.handler(asked.args, alexInMatrix)).toMatchObject({
      data: { done: 0, skipped: 1 },
    });
    expect((await openRoom(list)).dueDate).toBeUndefined();
  });

  it("does not track an action item from the Inbox as a second card", async () => {
    const context = await brain([
      { id: "room", text: "Book the room", status: "blocked" },
    ]);
    const { act } = await boardTools(context);
    await act.handler(
      {
        action: "track",
        items: [
          {
            sourceId: "action-items",
            entityType: "action-item",
            entityId: "room",
            title: "Book the room",
            text: "Book the room",
          },
        ],
      },
      alexInMatrix,
    );
    expect(
      await context.entityService.listEntities({
        entityType: "action-item",
        options: { filter: { visibilityScope: "shared" } },
      }),
    ).toHaveLength(1);
  });

  it("moves several cards on one confirmation", async () => {
    const context = await brain([
      { id: "c1", text: "Book the venue", status: "open" },
      { id: "c2", text: "Send the invites", status: "doing" },
    ]);
    const { act } = await boardTools(context);
    const cards = [
      { entityType: "action-item", entityId: "c1" },
      { entityType: "action-item", entityId: "c2" },
    ];

    const asked = await act.handler(
      { action: "finish", items: cards },
      alexInMatrix,
    );
    expect(asked).toMatchObject({ needsConfirmation: true });
    if (!("needsConfirmation" in asked)) throw new Error("Not asked");
    const done = await act.handler(asked.args, alexInMatrix);

    expect(done).toMatchObject({ success: true, data: { done: 2 } });
    expect(await statusOf(context, "c1")).toBe("done");
    expect(await statusOf(context, "c2")).toBe("done");
  });

  it("refuses a batch with a step one card's state does not allow, and moves none", async () => {
    const context = await brain([
      { id: "c1", text: "Book the venue", status: "open" },
      { id: "c2", text: "Send the invites", status: "done" },
    ]);
    const { act } = await boardTools(context);

    const response = await act.handler(
      {
        action: "block",
        items: [
          { entityType: "action-item", entityId: "c1" },
          { entityType: "action-item", entityId: "c2" },
        ],
      },
      alexInMatrix,
    );

    expect(response).toMatchObject({ success: false, code: "conflict" });
    expect(JSON.stringify(response)).toContain(
      "Item 2: Block isn't possible while it's done",
    );
    expect(await statusOf(context, "c1")).toBe("open");
  });

  it("asks before dropping even one card", async () => {
    const context = await brain([
      { id: "c1", text: "Book the venue", status: "open" },
    ]);
    const { act } = await boardTools(context);

    const response = await act.handler(
      {
        action: "drop",
        items: [{ entityType: "action-item", entityId: "c1" }],
      },
      alexInMatrix,
    );

    expect(response).toMatchObject({ needsConfirmation: true });
    expect(await statusOf(context, "c1")).toBe("open");
  });
});
