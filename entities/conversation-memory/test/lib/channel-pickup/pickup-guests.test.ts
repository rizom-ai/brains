import { beforeEach, describe, expect, it } from "bun:test";
import type { Conversation, Message } from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { ChannelClaimExtractor } from "../../../src/lib/channel-pickup/claim-extractor";
import { ChannelActionItemExtractor } from "../../../src/lib/channel-pickup/extractor";
import {
  channelBookmarks,
  pickUpChannel,
  type ChannelPickupDeps,
} from "../../../src/lib/channel-pickup/pickup";
import type { MemoryContext } from "../../../src/lib/memory-context";
import { installConversationMemory } from "../../conversation-memory-plugins";

const CONVERSATION = "discord:1466";
const at = "2026-10-23T09:00:00.000Z";
const conversation: Conversation = {
  id: CONVERSATION,
  sessionId: CONVERSATION,
  interfaceType: "discord",
  channelId: "1466",
  channelName: "with-guests",
  startedAt: at,
  lastActiveAt: at,
  createdAt: at,
  updatedAt: at,
  metadata: {},
};

interface Said {
  by: "Jo" | "Gina" | "brain";
  text: string;
  /** Said to the brain, or by it: stored by its own turn. */
  withBrain?: boolean;
}

/** Jo is of the team. Gina is a guest, whom the space lets read as anyone. */
function stored(said: Said[]): Message[] {
  return said.map(({ by, text, withBrain }, index) => ({
    id: `m${index + 1}`,
    conversationId: CONVERSATION,
    role: by === "brain" ? "assistant" : "user",
    content: text,
    timestamp: `2026-10-23T09:0${index + 1}:00.000Z`,
    metadata: {
      userPermissionLevel: "trusted",
      actor: {
        identity:
          by === "Jo"
            ? { kind: "user", userId: "usr_jo" }
            : { kind: "external", externalActorId: `ext_${by}` },
        interfaceType: "discord",
        role: by === "brain" ? "assistant" : "user",
        displayName: by,
      },
      source: {
        messageId: `discord-${index + 1}`,
        ...(by === "Jo" && { fromTeam: true }),
      },
      ...(!withBrain && { spaceId: "discord:1466" }),
    },
  }));
}

/** A model that finds something of every kind in each of these messages. */
function finding(citing: number[], prompts: string[]): MemoryContext["ai"] {
  const generate: MemoryContext["ai"]["generate"] = async (request, schema) => {
    prompts.push(request.prompt);
    return schema.parse({
      items: citing.map((message) => ({
        title: `Task from ${message}`,
        text: `Task from ${message}.`,
        message,
        owner: "p1",
        due: "none",
      })),
      updates: [],
      withdrawals: [],
      language: "English",
      candidates: citing.flatMap((message) =>
        ["decision", "insight"].map((kind) => ({
          kind,
          title: `${kind} from ${message}`,
          text: `${kind} from ${message}.`,
          message,
          decidedBy: ["p1", "p2"],
          replaces: "none",
        })),
      ),
    });
  };
  return { generate };
}

describe("picking up a space where guests write too", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let prompts: string[];

  beforeEach(async () => {
    harness = createPluginHarness({ dataDir: "/tmp/test-guest-pickup" });
    await installConversationMemory(harness);
    prompts = [];
  });

  async function pickUp(
    said: Said[],
    contextSize = 10,
  ): ReturnType<typeof pickUpChannel> {
    const messages = stored(said);
    const context = {
      ai: finding(
        messages.map((_, index) => index + 1),
        prompts,
      ),
    };
    const logger = createSilentLogger();
    const deps: ChannelPickupDeps = {
      conversations: {
        get: async () => conversation,
        countMessages: async () => messages.length,
        getMessages: async (_id, options) =>
          messages.slice(
            (options?.range?.start ?? 1) - 1,
            options?.range?.end ?? messages.length,
          ),
      },
      bookmarks: channelBookmarks(harness.getMockShell().getRuntimeState()),
      extractor: new ChannelActionItemExtractor(context, logger),
      claims: {
        extractor: new ChannelClaimExtractor(context, logger),
        insights: true,
      },
      entityService: harness.getEntityService(),
      visibility: "shared",
      group: async () => undefined,
      members: async () => [{ id: "usr_jo", name: "Jo" }],
      contextSize,
    };
    return pickUpChannel(deps, CONVERSATION, "job-1");
  }

  /** Everything recorded, as it is stored. */
  async function recorded(): Promise<string> {
    const all = await Promise.all(
      ["decision", "insight", "action-item"].map((entityType) =>
        harness.getEntityService().listEntities({
          entityType,
          options: { filter: { visibilityScope: "restricted" } },
        }),
      ),
    );
    return JSON.stringify(all.flat());
  }

  it("records what a member agreed to, without the guest who proposed it", async () => {
    const result = await pickUp([
      { by: "Gina", text: "We decided to move the launch to Tuesday." },
      { by: "Jo", text: "Agreed, the launch moves to Tuesday." },
    ]);

    expect(result).toMatchObject({
      created: ["discord-1466-message-2-1"],
      decisions: ["discord-1466-decision-2-1"],
      insights: ["discord-1466-insight-2-1"],
    });
    const records = await recorded();
    expect(records).toContain("usr_jo");
    expect(records).not.toContain("Gina");
    expect(prompts).toHaveLength(2);
    prompts.forEach((prompt) => {
      expect(prompt).not.toContain("We decided to move");
      expect(prompt).not.toContain("Gina");
      expect(prompt).toContain(
        "2. Jo (p1): Agreed, the launch moves to Tuesday.",
      );
      expect(prompt).toContain("1. [not shown]");
    });
  });

  it("records nothing, and asks no model, when only guests speak", async () => {
    const result = await pickUp([
      { by: "Gina", text: "We decided to move the launch to Tuesday." },
      { by: "Gina", text: "I'll tell the printer." },
    ]);

    expect(result).toEqual({
      status: "processed",
      through: 2,
      created: [],
      decisions: [],
      insights: [],
    });
    expect(await recorded()).toBe("[]");
    expect(prompts).toEqual([]);
  });

  it("records what a member says alone", async () => {
    const result = await pickUp([
      { by: "Jo", text: "We move the launch to Tuesday." },
    ]);

    expect(result).toMatchObject({
      created: ["discord-1466-message-1-1"],
      decisions: ["discord-1466-decision-1-1"],
      insights: ["discord-1466-insight-1-1"],
    });
    prompts.forEach((prompt) => {
      expect(prompt).not.toContain("[not shown]");
    });
  });

  it("leaves out what the brain answered after a guest, which can repeat them", async () => {
    await pickUp([
      { by: "Gina", text: "@brain the launch is Tuesday", withBrain: true },
      { by: "brain", text: "Noted: launch on Tuesday.", withBrain: true },
      { by: "Jo", text: "@brain what did she say?", withBrain: true },
      { by: "brain", text: "She said Tuesday.", withBrain: true },
      { by: "Jo", text: "Fine by me." },
    ]);

    expect(prompts).toHaveLength(2);
    prompts.forEach((prompt) => {
      expect(prompt).not.toContain("Tuesday");
      expect(prompt).toContain("3. Jo (p1) [with the brain]");
      expect(prompt).toContain("4. [not shown]");
    });
  });

  it("keeps what the brain answered a member as context", async () => {
    await pickUp([
      { by: "Jo", text: "@brain which day is free?", withBrain: true },
      { by: "brain", text: "Tuesday is free.", withBrain: true },
      { by: "Jo", text: "Then we launch that day." },
    ]);

    prompts.forEach((prompt) => {
      expect(prompt).toContain("Tuesday is free.");
    });
  });
});
