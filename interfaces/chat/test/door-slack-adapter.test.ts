import { expect, it } from "bun:test";
import type { SlackAdapter } from "@chat-adapter/slack";
import { DoorSlackAdapter } from "../src/door-slack-adapter";

type Event = Parameters<SlackAdapter["handleMessageEvent"]>[0];

class Trial extends DoorSlackAdapter {
  readonly answered: string[] = [];
  readonly told: unknown[][];
  constructor(rooms: string[]) {
    const told: unknown[][] = [];
    super(
      { mode: "webhook", botToken: "xoxb-x", signingSecret: "secret" },
      async (channelId, changed, threadId) => {
        told.push([channelId, changed, threadId]);
        return rooms.includes(channelId);
      },
    );
    this.told = told;
  }
  protected override handleMessageEvent(event: { ts?: string }): void {
    this.answered.push(event.ts ?? "");
  }
  async receive(event: Event): Promise<void> {
    const waiting: Promise<unknown>[] = [];
    this.processEventPayload(
      { type: "event_callback", event },
      {
        waitUntil: (task) => void waiting.push(task),
      },
    );
    await Promise.all(waiting);
  }
}

it("leaves what is said in a room's channel to the room", async () => {
  const slack = new Trial(["C1"]);
  for (const type of ["message", "app_mention"])
    await slack.receive({ type, channel: "C1", ts: "1.1", thread_ts: "0.9" });
  await slack.receive({ type: "message", channel: "C2", ts: "2.2" });
  await slack.receive({ type: "message", channel: "D1", ts: "3.3" });
  expect(slack.answered).toEqual(["2.2", "3.3"]);
  expect(slack.told).toEqual([
    ["C1", undefined, "0.9"],
    ["C1", undefined, "0.9"],
    ["C2", undefined, undefined],
  ]);
});

it("tells which message was edited or deleted", async () => {
  const slack = new Trial(["C1"]);
  await slack.receive({
    type: "message",
    subtype: "message_changed",
    channel: "C1",
    ts: "5.5",
    message: { type: "message", ts: "1.1" },
  });
  await slack.receive({
    type: "message",
    subtype: "message_deleted",
    channel: "C1",
    ts: "6.6",
    deleted_ts: "1.2",
  });
  expect(slack.told.map(([, changed]) => changed)).toEqual([["1.1"], ["1.2"]]);
});
