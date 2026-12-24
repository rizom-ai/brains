import { describe, expect, it } from "bun:test";
import {
  doorChannelsContract,
  doorReadContract,
  doorWriteContract,
} from "@brains/contracts";
import { answerMark } from "../src/answering";
import {
  MockChatSdk,
  baseMatrixConfig,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createThread,
  setupChatInterfaceTest,
} from "./harness/chat-interface-harness";
import { FakeSlack, GUESTS, TEAM } from "./fixtures/fake-slack";

describe("the chat interface as a door", () => {
  const suite = setupChatInterfaceTest();

  it("reads and writes the team's Slack channels for a room", async () => {
    const slack = new FakeSlack();
    await suite.harness.installPlugin(
      createChatPlugin(
        {
          adapters: {
            slack: {
              ...baseSlackConfig,
              allowedChannels: [TEAM, GUESTS],
              teamChannels: [TEAM],
            },
          },
        },
        undefined,
        { fetch: slack.fetch },
      ),
    );
    const bus = suite.harness.getMockShell().getMessageBus();
    const ask = (type: string, payload: object): Promise<unknown> =>
      bus.send({ type, payload, sender: "matrix-server" });
    expect(await ask(doorChannelsContract.name, {})).toMatchObject({
      data: {
        channels: [
          { platform: "slack", channelId: TEAM, isTeams: true },
          { platform: "slack", channelId: GUESTS, isTeams: false },
        ],
      },
    });
    slack.say("One");
    const at = { platform: "slack", channelId: TEAM };
    expect(await ask(doorReadContract.name, at)).toMatchObject({
      data: { status: "open", messages: [{ text: "One" }] },
    });
    const words = { as: "Mira", text: "Hello", mentions: [] };
    await ask(doorWriteContract.name, { ...at, ...words });
    expect(slack.said.at(-1)).toMatchObject({ username: "Mira" });
    for (const closed of [
      { platform: "slack", channelId: GUESTS },
      { platform: "discord", channelId: "1001" },
    ])
      expect(await ask(doorReadContract.name, closed)).toMatchObject({
        data: { status: "closed" },
      });
  });

  it("says in a Matrix room which message an answer answers", async () => {
    await suite.harness.installPlugin(
      createChatPlugin({ adapters: { matrix: baseMatrixConfig } }),
    );
    const id = "matrix:!room%3Abrain.example.com";
    const thread = createThread({
      id,
      channelId: id,
      isDM: true,
      adapter: { name: "matrix" },
    });
    const marks: unknown[] = [];
    const post = thread.post.getMockImplementation();
    thread.post.mockImplementation((...input) => {
      marks.push(answerMark());
      if (!post) throw new Error("No thread to post in");
      return post(...input);
    });
    const message = createMessage({ text: "Hello brain", isMention: false });
    await MockChatSdk.instances[0]?.handlers.directMessages[0]?.(
      thread,
      message,
      thread,
    );
    expect(marks).toContainEqual({ "ai.rizom.answers": message.id });
    expect(answerMark()).toEqual({});
  });
});
