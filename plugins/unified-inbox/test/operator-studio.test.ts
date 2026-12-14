import { toSdkError } from "@brains/contracts";
import { createMockShell, recordStudioWorkspaces } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import {
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
  type InboxActor,
  type InboxItem,
} from "@brains/plugins";

import { z } from "@brains/utils/zod";
import { createUnifiedInboxPlugin } from "./unified-inbox-plugin";

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "admin-user",
  actor: { kind: "user", userId: "admin-user" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

it("does not mistake an unavailable source for an all-clear", async () => {
  const { workspace } = await setup({ sourceUnavailable: true });
  const result = JSON.stringify(await workspace.dataProvider(admin, {}));
  expect(result).toContain("This inbox source is temporarily unavailable.");
  expect(result).toContain("Unavailable sources are not an all-clear.");
  expect(result).not.toContain("Nothing needs attention for these filters.");
});

it("says an unfiltered empty inbox is clear, without blaming filters or a redundant pager", async () => {
  const { workspace } = await setup({ empty: true });
  const result = JSON.stringify(await workspace.dataProvider(admin, {}));
  expect(result).toContain('"id":"inbox-empty"');
  expect(result).toContain("Nothing needs you right now.");
  expect(result).toContain(
    "Incoming messages from your sources appear here as they arrive.",
  );
  expect(result).not.toContain("these filters");
  expect(result).not.toContain("Change Source or Priority");
  expect(result).not.toContain('"id":"inbox-pagination"');
});
it("points a filtered empty inbox at its filters", async () => {
  const { workspace } = await setup({ empty: true });
  const result = JSON.stringify(
    await workspace.dataProvider(admin, { urgency: "high" }),
  );
  expect(result).toContain("Nothing needs attention for these filters.");
  expect(result).toContain(
    "Change Source or Priority to inspect other incoming work.",
  );
});
it("keeps selected source content when filtering leaves no matching rows", async () => {
  const { workspace } = await setup();
  const result = JSON.stringify(
    await workspace.dataProvider(admin, {
      urgency: "normal",
      selected: "mail-items:mail-1",
    }),
  );
  expect(result).toContain('"id":"inbox-detail"');
  expect(result).toContain("Original request");
  expect(result).not.toContain('"id":"inbox-empty"');
});

describe("the Inbox read by the brain's agent", () => {
  const agent: StudioWorkspaceActor = { ...admin, interfaceType: "agent" };

  it("lists each item with its id and the actions its source offers", async () => {
    const { workspace } = await setup();

    const data = JSON.stringify(await workspace.agent?.dataProvider(agent, {}));

    expect(data).toContain('"id":"mail-1"');
    expect(data).toContain('"label":"Archive"');
  });

  it("keeps the original message out, even with an item selected", async () => {
    const { workspace } = await setup();

    const data = JSON.stringify(
      await workspace.agent?.dataProvider(agent, {
        selected: "mail-items:mail-1",
      }),
    );

    expect(data).not.toContain("Original request");
  });

  it("leaves out the follow-ups, which only Studio's pages can open", async () => {
    const { workspace } = await setup();

    const query = { selected: "mail-items:mail-1" };
    const page = JSON.stringify(await workspace.dataProvider(admin, query));
    const data = JSON.stringify(
      await workspace.agent?.dataProvider(agent, query),
    );

    expect(page).toContain("Track as action item");
    expect(data).toContain('"id":"mail-1"');
    expect(data).not.toContain("followUps");
  });

  it("does not run an action its source confirms without that confirmation", async () => {
    const { workspace, actors } = await setup();

    // The archive action confirms; an input that leaves that out does not
    // skip the source's confirmation.
    const outcome = await workspace
      .actionHandler?.(
        {
          actionId: "run-inbox-action",
          input: {
            sourceId: "mail-items",
            itemId: "mail-1",
            capability: { id: "archive", label: "Archive" },
          },
        },
        agent,
      )
      .then(
        () => "ran",
        () => "refused",
      );

    expect(outcome).toBe("refused");
    expect(actors).toEqual([]);
  });

  it("offers the agent the run of a source's action", async () => {
    const { workspace } = await setup();

    expect(workspace.agent?.actions.map((action) => action.name)).toEqual([
      "run-inbox-action",
    ]);
  });
});

const preparedConfirmationSchema = z.object({
  kind: z.literal("prepared-confirmation"),
  token: z.string().uuid(),
  summary: z.string(),
  expiresAt: z.string().datetime(),
});

const item: InboxItem = {
  id: "mail-1",
  title: "Time-sensitive request",
  summary: "A content-safe routing summary.",
  contact: { label: "Sam Rivera · acme.io", personId: "prsn_sam/id" },
  receivedAt: "2026-08-08T09:00:00.000Z",
  urgency: "high",
  entityRef: { entityType: "mail-item", entityId: "mail-1" },
  actions: [{ id: "archive", label: "Archive", confirm: true }],
};

async function setup(options?: {
  item?: InboxItem;
  failAction?: boolean;
  sourceUnavailable?: boolean;
  empty?: boolean;
  adminHref?: string | false;
}): Promise<{
  workspace: StudioWorkspaceRegistration;
  actors: InboxActor[];
  detailActors: InboxActor[];
  withdraw(): void;
}> {
  const shell = createMockShell({ domain: "brain.test" });
  if (options?.adminHref !== false) {
    shell.registerInteraction({
      id: "admin",
      label: "Admin",
      description: "Manage people and access.",
      href: options?.adminHref ?? "/access/people?view=members",
      kind: "admin",
      pluginId: "admin",
      priority: 50,
      visibility: "admin",
    });
  }
  const { registered } = recordStudioWorkspaces(shell, {
    host: () => "/studio/workspaces/inbox",
  });
  let open = true;
  const actors: InboxActor[] = [];
  const detailActors: InboxActor[] = [];
  const registry = shell.getInboxRegistry();
  registry.registerSource("mail-plugin", {
    sourceId: "mail-items",
    displayName: "Email Triage",
    list: async () => {
      if (options?.sourceUnavailable)
        throw new Error("private mailbox failure");
      return open && !options?.empty ? [options?.item ?? item] : [];
    },
    resolveDetail: async (_itemId, actor) => {
      detailActors.push(actor);
      return {
        kind: "plain",
        text: "Original request\nwith bounded source detail.",
        truncated: true,
      };
    },
    act: async (_itemId, _actionId, actor) => {
      actors.push(actor);
      if (options?.failAction) throw new Error("private mailbox failure");
      open = false;
    },
  });
  registry.finalize();
  const followUps = shell.getInboxFollowUpRegistry();
  followUps.registerKind("web-chat", {
    kind: "discuss-in-chat",
    label: "Discuss in chat",
    priority: 5,
    mode: "universal",
    permissionLevel: "trusted",
    applies: () => true,
    resolve: () => ({
      href: "/private/chat/path",
      state: { privateHandoff: "must-not-serialize" },
    }),
  });
  followUps.registerKind("studio", {
    kind: "open-entity",
    label: "Open source entity",
    priority: 10,
    mode: "universal",
    permissionLevel: "trusted",
    applies: ({ item: candidate }) => candidate.entityRef !== undefined,
    resolve: () => ({ href: "/private/entity/path" }),
  });
  followUps.registerKind("studio", {
    kind: "capture-as-note",
    label: "Capture as note",
    priority: 20,
    mode: "universal",
    permissionLevel: "trusted",
    applies: ({ item: candidate }) => candidate.entityRef !== undefined,
    resolve: () => ({ href: "/private/create/path" }),
  });
  followUps.registerKind("action-board", {
    kind: "track-as-action-item",
    label: "Track as action item",
    priority: 15,
    mode: "universal",
    permissionLevel: "trusted",
    applies: ({ item: candidate }) => candidate.entityRef !== undefined,
    resolve: () => ({ href: "/private/board/path" }),
  });
  followUps.registerKind("conversation-memory", {
    kind: "open-in-memory",
    label: "Open in Memory",
    priority: 12,
    mode: "declared",
    permissionLevel: "trusted",
    contextSchema: z.record(z.string(), z.string()),
    applies: () => true,
    resolve: () => ({ href: "/private/memory/path" }),
  });
  followUps.finalize();
  const plugin = createUnifiedInboxPlugin();
  await plugin.register(shell);
  await plugin.finalizeRegistration?.();
  await plugin.ready?.();
  // Studio's URL for the workspace is where the Inbox's way in points.
  expect(
    (await shell.getAppInfo()).interactions.find(
      ({ id }) => id === "unified-inbox",
    )?.href,
  ).toBe("/studio/workspaces/inbox");
  const [workspace] = registered;
  if (!workspace) throw new Error("Unified inbox workspace was not registered");
  return {
    workspace,
    actors,
    detailActors,
    withdraw: (): void => {
      open = false;
    },
  };
}

describe("unified inbox Studio registration", () => {
  it("registers an Admin workspace with bounded server filters and a badge", async () => {
    const fixture = await setup();

    expect(fixture.workspace).toMatchObject({
      id: "unified-inbox:inbox",
      pluginId: "unified-inbox",
      label: "Inbox",
      rendererName: "DeclarativeOperatorWorkspace",
      priority: 20,
      urlQuery: true,
    });
    expect(
      await fixture.workspace.accessHandler({
        ...admin,
        userPermissionLevel: "trusted",
        visibilityScope: "shared",
      }),
    ).toBe(false);
    const workspace = await fixture.workspace.dataProvider(admin, {
      sourceId: "mail-items",
      urgency: "high",
      selected: "mail-items:mail-1",
      offset: "0",
      limit: "1",
    });
    expect(workspace).toMatchObject({
      view: {
        title: "Inbox",
        blocks: [
          {
            type: "stats",
            items: [
              { label: "Open", value: 1 },
              { label: "High priority", value: 1 },
              { label: "Matching", value: 1 },
              { label: "Sources online", value: "1 of 1" },
            ],
          },
          { type: "query", id: "inbox-query" },
          {
            type: "detail",
            master: {
              type: "list",
              items: [
                {
                  metadata: ["Email Triage", item.receivedAt, "high priority"],
                },
              ],
            },
          },
          {
            type: "query",
            id: "inbox-pagination",
            controls: [],
            pagination: { offset: 0, limit: 1, total: 1 },
          },
        ],
      },
    });
    expect(workspace).not.toHaveProperty("view.status");
    const serialized = JSON.stringify(workspace);
    expect(serialized).toContain('"type":"query"');
    expect(serialized).toContain('"presentation":"editorial"');
    expect(serialized).toContain('"title":"Time-sensitive request"');
    expect(serialized).toContain('"entityType":"person"');
    expect(serialized).toContain('"capabilityId":"archive"');
    expect(serialized).toContain('"kind":"prepared"');
    expect(serialized).toContain('"kind":"detail"');
    expect(serialized).toContain('"type":"detail"');
    expect(serialized).toContain('"forId":"mail-items:mail-1"');
    expect(serialized).toContain('"type":"text"');
    expect(serialized).toContain(
      "Original request\\nwith bounded source detail.",
    );
    expect(serialized).toContain('"truncated":true');
    expect(serialized).toContain('"target":"inbox-discuss-in-chat"');
    expect(serialized).toContain('"sourceId":"mail-items"');
    expect(serialized).toContain('"itemId":"mail-1"');
    expect(serialized).toContain('"target":"inbox-open-entity"');
    expect(serialized).toContain('"target":"inbox-capture-note"');
    expect(serialized).toContain('"summary":"A content-safe routing summary."');
    expect(serialized).not.toContain("/access/people");
    expect(serialized).not.toContain("/private/");
    expect(serialized).not.toContain("must-not-serialize");
    expect(fixture.detailActors).toEqual([{ permissionLevel: "admin" }]);
    expect(await fixture.workspace.badgeProvider?.(admin)).toBe(1);

    expect(
      fixture.workspace.dataProvider(admin, {
        sourceId: "missing-source",
        urgency: "urgent",
        offset: "not-a-page",
        limit: "101",
        "facet.category": "orphaned",
      }),
    ).rejects.toThrow("invalid query state");
  });

  it("opens an item with who it is from, when it came and its priority, as its row showed", async () => {
    const fixture = await setup();
    const workspace = await fixture.workspace.dataProvider(admin, {
      selected: "mail-items:mail-1",
    });
    expect(workspace).toMatchObject({
      view: {
        blocks: expect.arrayContaining([
          expect.objectContaining({
            type: "detail",
            open: expect.objectContaining({
              blocks: expect.arrayContaining([
                {
                  type: "key-values",
                  id: "inbox-detail-facts",
                  items: [
                    { label: "From", value: "Email Triage" },
                    { label: "Received", value: item.receivedAt },
                    { label: "Priority", value: "High" },
                  ],
                },
              ]),
            }),
          }),
        ]),
      },
    });
  });

  it("uses typed contact links without depending on an Admin URL", async () => {
    const fixture = await setup({ adminHref: false });
    // Follow-ups live in the reading pane, so a selection is what surfaces the
    // contact link; the collection itself stays scannable.
    const workspace = await fixture.workspace.dataProvider(admin, {
      selected: "mail-items:mail-1",
    });
    expect(JSON.stringify(workspace)).toContain('"entityType":"person"');
    expect(JSON.stringify(workspace)).not.toContain("/access/people");
  });

  it("offers to track an item on the Board, as the Board's follow-up says", async () => {
    const fixture = await setup();

    const opened = JSON.stringify(
      await fixture.workspace.dataProvider(admin, {
        selected: "mail-items:mail-1",
      }),
    );

    expect(opened).toContain(
      '{"label":"Track as action item","target":{"kind":"launch","launch":{"target":"inbox-track-action-item","sourceId":"mail-items","title":"Time-sensitive request","summary":"A content-safe routing summary.","entityType":"mail-item","entityId":"mail-1"}}}',
    );
    expect(opened).not.toContain("/private/");
  });

  it("opens Memory where an item says its entries are", async () => {
    const fixture = await setup({
      item: {
        ...item,
        followUps: [
          {
            kind: "open-in-memory",
            context: {
              channel: "discord:guild:product",
              selected: "product-decision-42-1",
            },
          },
        ],
      },
    });

    const opened = JSON.stringify(
      await fixture.workspace.dataProvider(admin, {
        selected: "mail-items:mail-1",
      }),
    );

    expect(opened).toContain(
      '{"label":"Open in Memory","target":{"kind":"launch","launch":{"target":"memory","channel":"discord:guild:product","selected":"product-decision-42-1"}}}',
    );
    expect(opened).not.toContain("/private/");

    // An item that declares nothing gets no way into Memory.
    const plain = await setup();
    expect(
      JSON.stringify(
        await plain.workspace.dataProvider(admin, {
          selected: "mail-items:mail-1",
        }),
      ),
    ).not.toContain('"target":"memory"');
  });

  it("keeps follow-ups out of the collection until an item is opened", async () => {
    const fixture = await setup();
    const closed = JSON.stringify(
      await fixture.workspace.dataProvider(admin, {}),
    );
    expect(closed).not.toContain('"entityType":"person"');
    expect(closed).not.toContain("inbox-detail-follow-ups");
    // The verbs that clear an item stay on the row: triage should not require
    // opening each item first.
    expect(closed).toContain('"capabilityId":"archive"');
  });

  it("server-gates confirmation and re-checks withdrawn actions", async () => {
    const fixture = await setup();
    if (!fixture.workspace.actionHandler)
      throw new Error("Missing action handler");
    const input = {
      sourceId: "mail-items",
      itemId: "mail-1",
      capability: {
        id: "archive",
        label: "Archive",
        confirmation: "prepared",
      },
    };
    const prepared = preparedConfirmationSchema.parse(
      await fixture.workspace.actionHandler(
        { actionId: "run-inbox-action", input, mode: "prepare" },
        admin,
      ),
    );
    expect(prepared.summary).toBe('Archive "Time-sensitive request"?');
    expect(fixture.actors).toEqual([]);

    fixture.withdraw();
    expect(
      fixture.workspace.actionHandler(
        {
          actionId: "run-inbox-action",
          input,
          confirmationToken: prepared.token,
        },
        admin,
      ),
    ).rejects.toThrow("invalid or stale");
    expect(fixture.actors).toEqual([]);
    // A withdrawn action cannot be prepared again, and Studio says why.
    expect(
      await fixture.workspace
        .actionHandler(
          { actionId: "run-inbox-action", input, mode: "prepare" },
          admin,
        )
        .then(
          () => "prepared",
          (error: unknown) => toSdkError(error).toJSON(),
        ),
    ).toEqual({ code: "not_found", message: "Inbox item or action not found" });
  });

  it("maps only the Studio permission and fixes source exceptions", async () => {
    const fixture = await setup({ failAction: true });
    if (!fixture.workspace.actionHandler)
      throw new Error("Missing action handler");

    const input = {
      sourceId: "mail-items",
      itemId: "mail-1",
      capability: {
        id: "archive",
        label: "Archive",
        confirmation: "prepared",
      },
    };
    const prepared = preparedConfirmationSchema.parse(
      await fixture.workspace.actionHandler(
        { actionId: "run-inbox-action", input, mode: "prepare" },
        admin,
      ),
    );
    expect(
      fixture.workspace.actionHandler(
        {
          actionId: "run-inbox-action",
          input,
          confirmationToken: prepared.token,
        },
        admin,
      ),
    ).rejects.toThrow('action "run-inbox-action" failed');
    expect(fixture.actors).toEqual([{ permissionLevel: "admin" }]);
    expect(
      fixture.workspace.actionHandler({ type: "private" }, admin),
    ).rejects.toThrow("invalid action request");
  });
});

describe("unified inbox source availability", () => {
  it("carries per-source urgency and availability on the source filter", async () => {
    const fixture = await setup();
    const workspace = await fixture.workspace.dataProvider(admin, {});
    const serialized = JSON.stringify(workspace);

    // The filter is where a source is chosen, so it carries what distinguishes
    // one: its open count, its urgent share, and whether it can be read at all.
    expect(serialized).toContain('"label":"Email Triage · 1 high"');

    // Source availability is no longer a block of its own: name and open count
    // duplicated the filter, and unavailability duplicated the error notice.
    expect(serialized).not.toContain('"id":"source-health"');
    expect(serialized).not.toContain("Source availability");
  });
});
