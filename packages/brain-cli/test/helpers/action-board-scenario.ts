import type {
  Plugin,
  StudioWorkspaceActor,
  Tool,
  ToolContext,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { recordStudioWorkspaces } from "@brains/plugins/test";
import type { DeclaredEntityStore } from "./declared-entity-store";

/**
 * The action board driven through what it registers, on a store holding
 * main's action items: its Board in Studio and through action-board_act
 * from chat, its Inbox source
 * and its track follow-up. What each answered and what each wrote, with the
 * clock held still, so a class and a definition answer alike.
 */

export interface ActionBoardScenario {
  answers: Record<string, unknown>;
  rows: Record<string, { content: string; metadata: unknown } | null>;
}

const niels: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "u-niels",
  displayName: "Niels Ward",
  actor: { kind: "user", userId: "u-niels" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

/** The admin, who sees the restricted cards the board adds. */
const anchor: StudioWorkspaceActor = {
  ...niels,
  userId: "u-ada",
  displayName: "Ada Lovelace",
  actor: { kind: "user", userId: "u-ada" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

/** The brain's agent, working the Board for Niels in a Discord channel. */
const inChat: ToolContext = {
  interfaceType: "discord",
  actor: { kind: "user", userId: "u-niels" },
  displayName: "Niels Ward",
  userPermissionLevel: "trusted",
  conversationId: "discord:1",
  channelId: "1",
  channelName: "executive-room",
};

const oneItemRun = z.object({
  success: z.literal(true),
  data: z.object({
    results: z.tuple([
      z.object({ status: z.literal("done"), output: z.unknown() }),
    ]),
  }),
});

/** One action on one card through action-board_act, as chat runs it: what the card's action answered. */
async function fromChat(
  act: Tool,
  action: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  const response = await act.handler({ action, items: [input] }, inChat);
  return oneItemRun.parse(response).data.results[0].output;
}

/** The cards the store holds before the scenario runs. */
const SEEDED = new Set([
  "book-the-venue",
  "conv-2:action-item:1:ef3456",
  "board:roof",
  "fix-the-gutter",
]);

/** Every action item stored, by id. */
async function storedIds(opened: DeclaredEntityStore): Promise<string[]> {
  const listed = await opened.service.listEntities({
    entityType: "action-item",
    options: { filter: { visibilityScope: "restricted" }, limit: 100 },
  });
  return listed.map(({ id }) => id).sort();
}

/**
 * A card added on the board or from chat takes a random suffix; each one
 * reads under a stable name, so two runs compare.
 */
function withStableIds<T>(value: T, ids: readonly string[]): T {
  const named = ids
    .filter((id) => !SEEDED.has(id))
    .map((id) => [id, id.replace(/-[0-9a-z]+$/u, "-<new>")] as const)
    .filter(([id, stable]) => id !== stable);
  const text = named.reduce(
    (current, [id, stable]) => current.replaceAll(id, stable),
    JSON.stringify(value),
  );
  return JSON.parse(text);
}

export async function runActionBoardScenario(
  opened: DeclaredEntityStore,
  plugins: Plugin[],
): Promise<ActionBoardScenario> {
  const { shell } = opened;
  const { registered } = recordStudioWorkspaces(shell);
  const tools: Tool[] = [];
  for (const plugin of plugins) {
    tools.push(...(await plugin.register(shell)).tools);
  }
  const chat = tools.find(({ name }) => name === "action-board_act");
  if (!chat) throw new Error("No action-board_act");
  shell.getInboxRegistry().finalize();
  shell.getInboxFollowUpRegistry().finalize();
  for (const plugin of plugins) await plugin.ready?.();
  const registration = registered.at(-1);
  if (!registration?.actionHandler) throw new Error("No Board");
  const board = registration;
  const act = registration.actionHandler;
  const answers: Record<string, unknown> = {};
  const inbox = shell.getInboxRegistry().getSource("action-items");
  if (!inbox) throw new Error("No Inbox source");
  const admin = { permissionLevel: "admin" as const };

  answers["boardBefore"] = await board.dataProvider(niels, {});
  answers["inboxBefore"] = await inbox.list();
  answers["createFromChat"] = await fromChat(chat, "create", {
    title: "Print the posters",
    text: "A3, two hundred.",
    dueDate: "2026-04-17",
  });
  answers["createStranger"] = await fromChat(chat, "create", {
    title: "Call Grace",
    assigneeId: "grace",
  });
  answers["updateFromChat"] = [
    await fromChat(chat, "start", {
      entityType: "action-item",
      entityId: "book-the-venue",
      from: "open",
    }),
    await fromChat(chat, "note", {
      id: "book-the-venue",
      text: "Called them, waiting for a quote.",
    }),
  ];
  answers["createOnBoard"] = await act(
    {
      actionId: "create",
      input: { title: "Order name badges", text: "With the new logo." },
    },
    niels,
  );
  answers["moveOnBoard"] = await act(
    {
      actionId: "block",
      input: {
        entityType: "action-item",
        entityId: "board:roof",
        from: "doing",
      },
    },
    niels,
  );
  answers["staleMove"] = await act(
    {
      actionId: "finish",
      input: {
        entityType: "action-item",
        entityId: "board:roof",
        from: "doing",
      },
    },
    niels,
  );
  const badges = (await storedIds(opened)).find((id) =>
    id.startsWith("order-name-badges-"),
  );
  answers["noteOnBoard"] = await act(
    {
      actionId: "note",
      input: { id: badges ?? "", text: "Ordered from the printer." },
    },
    niels,
  );
  answers["noteAsAdmin"] = await act(
    {
      actionId: "note",
      input: { id: badges ?? "", text: "Ordered from the printer." },
    },
    anchor,
  );
  answers["dropOnBoard"] = await act(
    {
      actionId: "drop",
      input: {
        entityType: "action-item",
        entityId: "conv-2:action-item:1:ef3456",
        from: "open",
      },
    },
    niels,
  );
  answers["trackOnBoard"] = await act(
    {
      actionId: "track",
      input: {
        sourceId: "contact-requests",
        entityType: "contact-request",
        entityId: "req-1",
        title: "Reply about the field notes",
        text: "Grace asks about our field notes.",
      },
    },
    niels,
  );
  answers["trackAgain"] = await act(
    {
      actionId: "track",
      input: {
        sourceId: "contact-requests",
        entityType: "contact-request",
        entityId: "req-1",
        title: "Reply about the field notes",
        text: "Grace asks about our field notes.",
      },
    },
    niels,
  );
  answers["followUp"] = await shell
    .getInboxFollowUpRegistry()
    .resolveUniversal({
      sourceId: "contact-requests",
      item: {
        id: "req-2",
        title: "Could we share your field notes?",
        summary: "Grace asks about our field notes.",
        receivedAt: "2026-04-09T10:00:00.000Z",
        urgency: "normal",
        entityRef: { entityType: "contact-request", entityId: "req-2" },
        actions: [],
      },
      actor: { permissionLevel: "trusted" },
    });
  answers["inboxBlocked"] = await inbox.list();
  answers["inboxDetail"] = await inbox.resolveDetail?.(
    "board:roof",
    admin,
    new AbortController().signal,
  );
  await inbox.act("fix-the-gutter", "done", admin);
  answers["boardAfter"] = await board.dataProvider(niels, {});
  answers["boardAdmin"] = await board.dataProvider(anchor, {});
  answers["boardOpen"] = await board.dataProvider(anchor, {
    card: badges ?? "",
  });
  answers["boardTrack"] = await board.dataProvider(niels, {
    trackSource: "contact-requests",
    trackType: "contact-request",
    trackId: "req-2",
    trackTitle: "Could we share your field notes?",
  });
  const ids = await storedIds(opened);
  const rows: ActionBoardScenario["rows"] = {};
  for (const id of ids) {
    const stored = await opened.stored("action-item", id);
    rows[id] = stored
      ? { content: stored.content, metadata: JSON.parse(stored.metadata) }
      : null;
  }
  for (const plugin of plugins) await plugin.shutdown?.();
  return withStableIds({ answers, rows }, ids);
}
