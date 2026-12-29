import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { AuthPrincipal, PeopleGroup } from "@brains/contracts";
import {
  chatMessagesResponseSchema,
  chatReadersSchema,
  chatSessionsResponseSchema,
  type ChatReaders,
  type ChatSharing,
} from "@brains/contracts/chat";
import {
  coerceConversationMetadata,
  type IAgentService,
  type IConversationService,
  type WebRouteMethod,
} from "@brains/plugins";
import {
  createMockAuthBackend,
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";

type Conversation = NonNullable<
  Awaited<ReturnType<IConversationService["getConversation"]>>
>;
type Message = Awaited<ReturnType<IConversationService["getMessages"]>>[number];

const person = (
  name: string,
  permissionLevel: AuthPrincipal["permissionLevel"],
): AuthPrincipal => ({
  userId: `usr_${name}`,
  personId: `prsn_${name}`,
  displayName: name,
  role: permissionLevel,
  status: "active",
  permissionLevel,
  isAnchor: false,
});
const users = [
  person("Ada", "admin"),
  person("Root", "admin"),
  person("Bob", "trusted"),
  person("Cy", "trusted"),
  person("Guest", "public"),
];

const at = "2026-12-01T00:00:00.000Z";
const chat = (id: string, personId: string | null): Conversation => ({
  id,
  sessionId: id,
  interfaceType: "web-chat",
  channelId: id,
  personId,
  started: at,
  lastActive: at,
  created: at,
  updated: at,
  metadata: "{}",
});
const says = (
  id: string,
  role: "user" | "assistant",
  content: string,
  metadata: Record<string, unknown>,
): Message => ({
  id,
  conversationId: "festival",
  role,
  content,
  timestamp: at,
  metadata: JSON.stringify(metadata),
});
const byAda = {
  userPermissionLevel: "admin",
  actor: {
    displayName: "Ada",
    identity: { kind: "user", userId: "usr_Ada" },
  },
};

describe("sharing a chat", () => {
  let harness: PluginTestHarness;
  let plugin: WebChatPlugin;
  let chats: Conversation[];
  let messages: Message[];
  let groups: PeopleGroup[];
  let turns: Parameters<IAgentService["chat"]>[];

  beforeEach(async () => {
    chats = [chat("festival", "prsn_Ada"), chat("nobodys", null)];
    messages = [
      says("q1", "user", "What will the printer charge?", byAda),
      says("a1", "assistant", "The printer asked 900.", {
        userPermissionLevel: "admin",
        answerLevel: "admin",
      }),
      says("q2", "user", "Who opens the festival?", byAda),
      says("a2", "assistant", "The choir does.", {
        userPermissionLevel: "admin",
        answerLevel: "trusted",
      }),
    ];
    groups = [
      {
        id: "grp_board",
        name: "Board",
        memberPersonIds: ["prsn_Ada", "prsn_Bob"],
        hasRoom: false,
      },
      {
        id: "grp_secret",
        name: "Secret",
        memberPersonIds: ["prsn_Cy"],
        hasRoom: false,
      },
    ];
    turns = [];
    harness = createPluginHarness();
    const shell = harness.getMockShell();
    shell.getAuthRegistry().bindBackend(
      createMockAuthBackend({
        listUsers: async () => users,
        peopleGroups: {
          list: async () => groups,
          apply: () => Promise.reject(new Error("unused")),
        },
      }),
    );
    // Lists every chat: what a reader may see is not left to the store alone.
    shell.setConversationService({
      startConversation: async () => "x",
      addMessage: async () => undefined,
      getConversation: async (id) => chats.find((c) => c.id === id) ?? null,
      listConversations: async (options) => {
        const reader = options?.reader;
        return chats.filter((c) => {
          const sharing = coerceConversationMetadata(c.metadata)["sharedWith"];
          const isTheirs =
            c.personId === null
              ? reader?.unowned === true
              : c.personId === reader?.personId;
          return isTheirs || Boolean(sharing);
        });
      },
      searchConversations: async () => [],
      getMessages: async (id, options) => {
        if (id !== "festival") return [];
        const range = options?.range;
        return range
          ? messages.slice(range.start - 1, range.end)
          : messages.slice(-(options?.limit ?? 20));
      },
      countMessages: async () => messages.length,
      updateConversationMetadata: async ({ conversationId, metadata }) => {
        chats = chats.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                metadata: JSON.stringify({
                  ...coerceConversationMetadata(c.metadata),
                  ...metadata,
                }),
              }
            : c,
        );
        return true;
      },
      forgetMessages: async (): Promise<number> => 0,
      deleteConversation: async () => true,
      deleteExpiredGuestConversations: async () => 0,
      close: () => undefined,
    });
    shell.setAgentService({
      chat: async (...turn) => {
        turns.push(turn);
        return {
          text: "Answer.",
          usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
        };
      },
      // Nothing waits for approval any more.
      confirmPendingAction: async () => ({
        text: "That approval has expired.",
        usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
      }),
      invalidateAgent: () => undefined,
    });
    plugin = createWebChatPlugin(
      {},
      {
        resolveAuthPrincipal: async (request) =>
          users.find(
            ({ displayName }) =>
              displayName === request.headers.get("X-Test-Person"),
          ),
      },
    );
    await harness.installPlugin(plugin);
  });

  afterEach(async () => {
    await harness.reset();
  });

  async function as(
    name: string,
    method: WebRouteMethod,
    path: string,
    body?: unknown,
  ): Promise<Response> {
    const url = new URL(`http://brain/api/chat${path}`);
    const route = plugin
      .getWebRoutes()
      .find((r) => r.path === url.pathname && r.method === method);
    if (!route) throw new Error(`No ${method} ${url.pathname}`);
    return route.handler(
      new Request(url, {
        method,
        headers: {
          "X-Test-Person": name,
          "Content-Type": "application/json",
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    );
  }

  const share = (
    name: string,
    sharing: ChatSharing | null,
  ): Promise<Response> =>
    as(name, "PUT", "/sessions/sharing?id=festival", { sharing });
  const ask = (name: string): Promise<Response> =>
    as(name, "POST", "", {
      id: "festival",
      messages: [
        {
          id: "m",
          role: "user",
          parts: [{ type: "text", text: "And who closes it?" }],
        },
      ],
    });
  async function readBy(
    name: string,
  ): Promise<{ id: string; author?: string; onlyYou?: boolean }[]> {
    const response = await as(name, "GET", "/messages?id=festival");
    if (response.status !== 200) return [];
    return chatMessagesResponseSchema
      .parse(await response.json())
      .messages.map(({ id, author, onlyYou }) => ({
        id,
        ...(author && { author }),
        ...(onlyYou && { onlyYou }),
      }));
  }
  async function listedFor(
    name: string,
    query = "",
  ): Promise<{ id: string; title: string; shared?: unknown }[]> {
    const response = await as(name, "GET", `/sessions${query}`);
    return chatSessionsResponseSchema
      .parse(await response.json())
      .sessions.map(({ id, title, shared }) => ({
        id,
        title,
        ...(shared && { shared }),
      }));
  }
  async function readersFor(name: string): Promise<ChatReaders> {
    const response = await as(name, "GET", "/sessions/sharing?id=festival");
    return chatReadersSchema.parse(await response.json());
  }

  it("does not convert a private Library question into a shared selection", async () => {
    const chat = chats.find((item) => item.id === "festival");
    if (!chat) throw Error("Missing conversation");
    chat.metadata = JSON.stringify({
      contextHandoff: {
        version: 1,
        sourceId: "studio-library",
        itemId: crypto.randomUUID(),
        titleSeed: "Library",
      },
    });
    expect((await share("Ada", { kind: "team" })).status).toBe(409);
    expect(chat.metadata).not.toContain("sharedWith");
  });
  it("keeps a chat from other admins until its owner shares it", async () => {
    expect((await listedFor("Root")).map(({ id }) => id)).toEqual(["nobodys"]);
    expect(await readBy("Root")).toEqual([]);
    expect((await ask("Root")).status).toBe(404);
    expect((await share("Root", { kind: "team" })).status).toBe(404);
    expect(turns).toEqual([]);
    expect(chats[0]?.metadata).toBe("{}");
  });

  it("is read from the beginning, without what stays with the owner", async () => {
    expect((await share("Ada", { kind: "team" })).status).toBe(200);
    for (const name of ["Bob", "Root"])
      expect(await readBy(name)).toEqual([
        { id: "q2", author: "Ada" },
        { id: "a2" },
      ]);
    expect(await readBy("Ada")).toEqual([
      { id: "q1", onlyYou: true },
      { id: "a1", onlyYou: true },
      { id: "q2" },
      { id: "a2" },
    ]);
    expect(await readBy("Guest")).toEqual([]);
  });

  it("keeps an answer made from a group's own records from whoever it is shared with", async () => {
    chats = [chat("festival", "prsn_Bob")];
    const level = { userPermissionLevel: "trusted" };
    messages = [
      says("q1", "user", "What will the board cut?", level),
      says("a1", "assistant", "The board will cut the choir.", {
        ...level,
        groupRecordsOf: ["grp_board"],
      }),
      says("q2", "user", "Who opens the festival?", level),
      says("a2", "assistant", "The choir does.", level),
    ];
    expect((await readersFor("Bob")).owned?.held).toBe(1);
    // Even with the group itself: who is in it changes, a chat does not.
    await share("Bob", { kind: "group", groupId: "grp_board" });
    expect((await readBy("Ada")).map(({ id }) => id)).toEqual(["q2", "a2"]);
    await share("Bob", { kind: "team" });
    for (const name of ["Ada", "Root", "Cy"])
      expect((await readBy(name)).map(({ id }) => id)).toEqual(["q2", "a2"]);
    expect(await readBy("Bob")).toEqual([
      { id: "q1", onlyYou: true },
      { id: "a1", onlyYou: true },
      { id: "q2" },
      { id: "a2" },
    ]);
    expect(await listedFor("Cy", "?q=board")).toEqual([]);
    for (const name of ["Bob", "Cy"])
      expect(
        (await as(name, "POST", "/sessions?id=festival", { messageId: "a1" }))
          .status,
      ).not.toBe(200);
  });

  it("keeps a lapsed approval with the groups whose records its request showed", async () => {
    chats = [chat("festival", "prsn_Bob")];
    messages = [
      says("q1", "user", "Rewrite the minutes", {}),
      says("a1", "assistant", "Shall I?", {
        userPermissionLevel: "trusted",
        groupRecordsOf: ["grp_board"],
        cards: [
          {
            kind: "tool-approval",
            id: "approval:1",
            toolName: "system_update",
            summary: "Cut the choir?",
            state: "approval-requested",
          },
        ],
      }),
    ];
    const shell = harness.getMockShell();
    const added: unknown[] = [];
    shell.getConversationService().addMessage = async ({
      metadata,
    }): Promise<void> => {
      added.push(metadata);
    };
    const answered = await as("Bob", "POST", "", {
      id: "festival",
      messages: [
        {
          id: "a1",
          role: "assistant",
          parts: [
            {
              type: "dynamic-tool",
              toolCallId: "call-1",
              toolName: "system_update",
              state: "approval-responded",
              title: "Cut the choir?",
              input: {},
              approval: { id: "approval:1", approved: true },
            },
          ],
        },
      ],
    });
    await answered.text();
    expect(JSON.stringify(added)).toContain("Cut the choir?");
    expect(added).toMatchObject([{ groupRecordsOf: ["grp_board"] }]);
  });

  function appendHeldTurns(count: number): void {
    for (let i = 0; i < count; i++) {
      messages.push(
        says(`held-q-${i}`, "user", "Owner question", byAda),
        says(`held-a-${i}`, "assistant", "Owner answer", {
          userPermissionLevel: "admin",
          answerLevel: "admin",
        }),
      );
    }
  }

  it("counts the latest 100 messages after selecting what the reader can see", async () => {
    await share("Ada", { kind: "team" });
    appendHeldTurns(50);
    expect(await readBy("Bob")).toEqual([
      { id: "q2", author: "Ada" },
      { id: "a2" },
    ]);
    const owner = await readBy("Ada");
    expect(owner).toHaveLength(100);
    expect(owner[0]).toEqual({ id: "held-q-0", onlyYou: true });

    // Now the first page starts on an owner-only answer. Its question
    // must stay with it when the reader's history reaches further back.
    messages.push(says("update", "user", "Team update", byAda));
    expect((await readBy("Bob")).map(({ id }) => id)).toEqual([
      "q2",
      "a2",
      "update",
    ]);

    const recent = Array.from({ length: 100 }, (_, index) =>
      says(`recent-${index}`, "user", "Team update", byAda),
    );
    messages.push(...recent);
    appendHeldTurns(1);
    expect((await readBy("Bob")).map(({ id }) => id)).toEqual(
      recent.map(({ id }) => id),
    );
  });

  it("can branch an earlier visible answer when later turns stay with the owner", async () => {
    await share("Ada", { kind: "team" });
    appendHeldTurns(50);
    const service = harness.getMockShell().getConversationService();
    const copied: string[] = [];
    service.startConversation = async ({
      sessionId,
      personId,
    }): Promise<string> => {
      chats.push(chat(sessionId, personId ?? null));
      return sessionId;
    };
    service.addMessage = async ({ content }): Promise<void> => {
      copied.push(content);
    };
    const response = await as("Bob", "POST", "/sessions?id=festival", {
      messageId: "a2",
    });
    expect(response.status).toBe(200);
    expect(copied).toEqual(["Who opens the festival?", "The choir does."]);
  });

  it("names and finds it without telling of what stays with the owner", async () => {
    await share("Ada", { kind: "team" });
    expect(await listedFor("Bob")).toEqual([
      {
        id: "festival",
        title: "Who opens the festival?",
        shared: { owner: "Ada" },
      },
    ]);
    expect(await listedFor("Bob", "?q=printer")).toEqual([]);
    expect(await listedFor("Bob", "?q=choir")).toHaveLength(1);
    expect((await listedFor("Ada", "?q=printer"))[0]?.shared).toEqual({});

    // The entry a chat began from gives it a title, which nobody typed.
    await harness
      .getMockShell()
      .getConversationService()
      .updateConversationMetadata({
        conversationId: "festival",
        metadata: { title: "Printer quote" },
      });
    expect((await listedFor("Bob"))[0]?.title).toBe("Who opens the festival?");
    await as("Ada", "PUT", "/sessions?id=festival", { title: "Opening night" });
    expect((await listedFor("Bob"))[0]?.title).toBe("Opening night");
  });

  it("omits an unavailable shared history without losing other search results", async () => {
    await share("Ada", { kind: "team" });
    const other = chat("other", "prsn_Ada");
    other.metadata = JSON.stringify({ sharedWith: { kind: "team" } });
    chats.push(other);
    const service = harness.getMockShell().getConversationService();
    service.getMessages = async (id): Promise<Message[]> => {
      if (id === "other") throw new Error("History unavailable");
      return messages;
    };
    const response = await as("Bob", "GET", "/sessions?q=choir");
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Chat-Omitted")).toBe("1");
    const { sessions } = chatSessionsResponseSchema.parse(
      await response.json(),
    );
    expect(sessions.map(({ id }) => id)).toEqual(["festival"]);
    chats = [other];
    expect((await as("Bob", "GET", "/sessions?q=choir")).status).toBe(503);
  });

  it("reports a sharing write that did not persist", async () => {
    const service = harness.getMockShell().getConversationService();
    service.updateConversationMetadata = async (): Promise<boolean> => false;
    expect((await share("Ada", { kind: "team" })).status).toBe(409);
    expect((await readersFor("Ada")).sharing).toBeNull();
  });

  it("is continued by the others, showing what the team may see to each", async () => {
    await (await ask("Ada")).text();
    expect(turns[0]?.[2]).not.toHaveProperty("audience");
    expect(turns[0]?.[2]).toMatchObject({ onlyAskerReads: true });
    await share("Ada", { kind: "people", personIds: ["prsn_Bob"] });
    await (await ask("Bob")).text();
    await (await ask("Ada")).text();
    expect(turns.slice(1).map(([, , context]) => context)).toMatchObject([
      {
        userPermissionLevel: "trusted",
        audience: { permissionLevel: "trusted", sharedChat: true },
        actor: { displayName: "Bob" },
      },
      {
        userPermissionLevel: "admin",
        audience: { permissionLevel: "trusted", sharedChat: true },
      },
    ]);
    for (const [, , context] of turns.slice(1))
      expect(context).not.toHaveProperty("onlyAskerReads");
    expect((await ask("Cy")).status).toBe(404);
  });

  it("closes for the others at once when sharing ends or they leave the group", async () => {
    await share("Ada", { kind: "group", groupId: "grp_board" });
    expect(await readBy("Bob")).toHaveLength(2);
    expect(await readBy("Cy")).toEqual([]);
    groups = groups.map((group) => ({ ...group, memberPersonIds: [] }));
    expect(await readBy("Bob")).toEqual([]);

    await share("Ada", { kind: "team" });
    expect(await readBy("Cy")).toHaveLength(2);
    await share("Ada", null);
    expect(await readBy("Cy")).toEqual([]);
    expect((await ask("Cy")).status).toBe(404);
    expect((await readBy("Ada"))[0]).toEqual({ id: "q1" });
  });

  it("stays the owner's to share, name, archive and delete", async () => {
    await share("Ada", { kind: "team" });
    expect((await share("Root", null)).status).toBe(403);
    const refused = await Promise.all([
      as("Bob", "PUT", "/sessions?id=festival", { title: "Mine" }),
      as("Bob", "PUT", "/sessions/archive?id=festival"),
      as("Root", "DELETE", "/sessions?id=festival"),
    ]);
    expect(refused.map(({ status }) => status)).toEqual([403, 403, 403]);
  });

  it("says who reads it, and tells only the owner what they do not", async () => {
    const before = await readersFor("Ada");
    expect(before.sharing).toBeNull();
    expect(before.readers).toEqual([
      { id: "prsn_Ada", name: "Ada", you: true },
    ]);
    expect(before.owned?.held).toBe(1);
    expect(before.owned?.people.map(({ name }) => name)).toEqual([
      "Bob",
      "Cy",
      "Root",
    ]);
    await share("Ada", { kind: "group", groupId: "grp_board" });
    const forBob = await readersFor("Bob");
    expect(forBob.groupName).toBe("Board");
    expect(forBob.readers.map(({ name }) => name)).toEqual(["Ada", "Bob"]);
    expect(forBob.owned).toBeUndefined();
  });

  it("is shared only with people and groups there are to share with", async () => {
    const tried: ChatSharing[] = [
      { kind: "people", personIds: ["prsn_Guest"] },
      { kind: "people", personIds: ["prsn_Nobody"] },
      { kind: "group", groupId: "grp_gone" },
    ];
    for (const sharing of tried)
      expect((await share("Ada", sharing)).status).toBe(400);
    chats = [chat("festival", "prsn_Bob")];
    expect(
      (await share("Bob", { kind: "group", groupId: "grp_secret" })).status,
    ).toBe(400);
    expect(
      (await readersFor("Bob")).owned?.groups.map(({ name }) => name),
    ).toEqual(["Board"]);
    chats = [chat("festival", null)];
    expect((await share("Ada", { kind: "team" })).status).toBe(409);
  });
});
