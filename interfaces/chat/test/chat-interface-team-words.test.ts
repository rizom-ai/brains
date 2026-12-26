import { describe, expect, it, mock } from "bun:test";
import { doorSpeakerContract } from "@brains/contracts";
import {
  MockChatSdk,
  authState,
  baseMatrixConfig,
  createChatPlugin,
  createMessage,
  createPlugin,
  createThread,
  setupChatInterfaceTest,
  type MockAuthPrincipal,
  type MockMessage,
  type MockThread,
} from "./harness/chat-interface-harness";
import { ROOM, matrixRoom } from "./harness/matrix-room";

const MIRA = "@mira:brain.example.com";
const STRANGER = "@sam:elsewhere.example";
const DOOR = "@_door_discord_42:brain.example.com";

/** The space the messages are in is not among the team's channels. */
const GUESTS_READ = { teamChannels: ["channel-of-the-team"] };

/** Accounts linked to people of the brain, by their platform id. */
function link(
  people: Record<string, MockAuthPrincipal["permissionLevel"]>,
): void {
  authState.resolveIdentityAccess = mock(async ({ subject }) => {
    const permissionLevel = people[subject];
    return permissionLevel
      ? {
          state: "resolved" as const,
          principal: {
            userId: subject,
            personId: subject,
            displayName: subject,
            role: permissionLevel,
            status: "active" as const,
            permissionLevel,
            isAnchor: false,
          },
        }
      : { state: "unbound" as const };
  });
}

function said(text: string, userId: string, isMention = false): MockMessage {
  const message = createMessage({ text, isMention });
  return { ...message, id: text, author: { ...message.author, userId } };
}

describe("whose words the chat interface stores", () => {
  const suite = setupChatInterfaceTest();

  /** What is stored of a space, as its text and whether it is the team's. */
  function storing(space: string): unknown[] {
    const shell = suite.harness.getMockShell();
    shell.getSpaces = (): string[] => [space];
    const stored: unknown[] = [];
    shell.getConversationService().addMessage = async ({
      content,
      metadata,
    }): Promise<void> => {
      stored.push([content, metadata?.["source"]]);
    };
    return stored;
  }

  async function hear(thread: MockThread, message: MockMessage): Promise<void> {
    const listen = MockChatSdk.instances[0]?.handlers.messagePatterns[1];
    if (!listen) throw new Error("No listener");
    await listen.handler(thread, message);
  }

  it.each([
    ["the brain's spaces are the team's", { teamChannels: [] }],
    ["the channel is listed as the team's", { teamChannels: ["channel-123"] }],
  ])("counts everyone as the team while %s", async (_case, channels) => {
    link({ "user-789": "trusted", "user-public": "public" });
    const stored = storing("discord:channel-123");
    await suite.harness.installPlugin(createPlugin(channels));

    await hear(createThread(), said("A member", "user-789"));
    await hear(createThread(), said("Someone unknown", "user-guest"));
    await hear(createThread(), said("A Public account", "user-public"));

    expect(stored).toEqual([
      ["A member", expect.objectContaining({ fromTeam: true })],
      ["Someone unknown", expect.objectContaining({ fromTeam: true })],
      ["A Public account", expect.objectContaining({ fromTeam: true })],
    ]);
  });

  it("goes by who someone is in a space guests can read", async () => {
    link({ "user-789": "trusted", "user-public": "public" });
    const stored = storing("discord:channel-123");
    await suite.harness.installPlugin(createPlugin(GUESTS_READ));

    await hear(createThread(), said("A member", "user-789"));
    await hear(createThread(), said("Someone unknown", "user-guest"));
    await hear(createThread(), said("A Public account", "user-public"));

    expect(stored).toEqual([
      ["A member", expect.objectContaining({ fromTeam: true })],
      ["Someone unknown", expect.not.objectContaining({ fromTeam: true })],
      ["A Public account", expect.not.objectContaining({ fromTeam: true })],
    ]);
  });

  it("does not take someone from another Matrix server for the team", async () => {
    link({ [MIRA]: "trusted" });
    const stored = storing("matrix:!room%3Abrain.example.com");
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, STRANGER]);

    await hear(thread, { ...said("A member", MIRA), threadId: ROOM });
    await hear(thread, { ...said("A visitor", STRANGER), threadId: ROOM });

    expect(stored).toEqual([
      ["A member", expect.objectContaining({ fromTeam: true })],
      ["A visitor", expect.not.objectContaining({ fromTeam: true })],
    ]);
  });

  it("knows a person who writes through a connected channel", async () => {
    link({ [MIRA]: "trusted", "42": "trusted" });
    let person = "42";
    suite.harness.subscribe(doorSpeakerContract.name, async () => ({
      success: true,
      data: { speaker: { platform: "discord", channelId: "1001", person } },
    }));
    const stored = storing("matrix:!room%3Abrain.example.com");
    await suite.harness.installPlugin(matrixPlugin());
    const { thread } = matrixRoom([MIRA, DOOR]);

    await hear(thread, { ...said("A member", DOOR), threadId: ROOM });
    person = "43";
    await hear(thread, { ...said("Someone unknown", DOOR), threadId: ROOM });

    expect(stored).toEqual([
      ["A member", expect.objectContaining({ fromTeam: true })],
      ["Someone unknown", expect.not.objectContaining({ fromTeam: true })],
    ]);
  });

  it("does not call a request the team's when it carries a guest's words", async () => {
    link({ "user-789": "trusted" });
    await suite.harness.installPlugin(createPlugin(GUESTS_READ));
    const mention = MockChatSdk.instances[0]?.handlers.mentions[0];
    if (!mention) throw new Error("No mention handler");
    const source = (): unknown =>
      suite.agentService.chat.mock.calls.at(-1)?.[2]?.source;

    await mention(createThread(), said("What now?", "user-789", true));
    expect(source()).toMatchObject({ fromTeam: true });

    await mention(createThread(), said("And now?", "user-789", true), {
      skipped: [said("We decided on Tuesday", "user-guest")],
      totalSinceLastHandler: 2,
    });
    expect(suite.agentService.chat.mock.calls.at(-1)?.[0]).toContain(
      "We decided on Tuesday",
    );
    expect(source()).not.toHaveProperty("fromTeam");
  });
});

function matrixPlugin(): ReturnType<typeof createChatPlugin> {
  return createChatPlugin(
    { adapters: { matrix: baseMatrixConfig }, gatewayRunMs: 50 },
    () => {
      const resolveIdentityAccess = authState.resolveIdentityAccess;
      return resolveIdentityAccess ? { resolveIdentityAccess } : undefined;
    },
  );
}
