import { Chat, type Adapter } from "chat";
import { createMemoryState } from "@chat-adapter/state-memory";
import { OwnerDiscordAdapter } from "../../src/owner-discord-adapter";
import { discordAdapterConfigSchema } from "../../src/config";

const applicationId = "111111111111111111";
const allowed = "222222222222222222";
const blocked = "333333333333333333";
const events: string[] = [];

class LocalGateway extends OwnerDiscordAdapter {
  protected override async createDiscordThread(
    channelId: string,
  ): Promise<{ id: string; name: string }> {
    events.push(`thread:${channelId}`);
    return { id: "444444444444444444", name: "local" };
  }

  async receive(channelId: string, guildId: string | null): Promise<void> {
    // Only the discord.js event is synthetic. Exercise the real adapter's eager
    // thread creation, ID encoding and Chat's fallback mention detection.
    const event = {
      channelId,
      guildId,
      channel: { isThread: (): boolean => false },
      id: "555555555555555555",
      content: `<@${applicationId}> hello`,
      author: { id: "666666666666666666", username: "test", bot: false },
      attachments: new Map(),
      createdAt: new Date(),
      editedAt: null,
    };
    await Reflect.apply(this.handleGatewayMessage, this, [event, true]);
  }
}

for (const useThreads of [true, false]) {
  const adapter = new LocalGateway(
    discordAdapterConfigSchema.parse({
      botToken: "synthetic",
      publicKey: "a".repeat(64),
      applicationId,
      allowedChannels: [allowed],
      allowDMs: false,
      useThreads,
    }),
    (warning) => events.push(warning),
    async () => false,
  );
  const chat = new Chat({
    userName: "test-bot",
    state: createMemoryState(),
    logger: "silent",
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- same upstream optional botUserId mismatch as chat-sdk.ts
    adapters: { discord: adapter as LocalGateway & Adapter },
  });
  chat.onNewMention(async (thread) => {
    events.push(thread.id);
  });
  await chat.initialize();
  try {
    await adapter.receive(blocked, "guild");
    await adapter.receive(blocked, null);
    await adapter.receive(allowed, "guild");
  } finally {
    await chat.shutdown();
  }
}
console.log(JSON.stringify(events));
