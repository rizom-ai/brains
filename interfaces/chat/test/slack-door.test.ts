import { beforeEach, describe, expect, it } from "bun:test";
import type { DoorMessage } from "@brains/contracts";
import { SlackDoor } from "../src/slack-door";
import {
  BOT_USER,
  FakeSlack,
  GUESTS,
  INES,
  PARTNERS,
  TEAM,
  TOMAS,
} from "./fixtures/fake-slack";

const at = { platform: "slack", channelId: TEAM } as const;
const FILE = {
  name: "plan.txt",
  mediaType: "text/plain",
  data: new TextEncoder().encode("a plan"),
};

let slack: FakeSlack;
let door: SlackDoor;
let teams: string[];
let waits: number[];

beforeEach(() => {
  slack = new FakeSlack();
  teams = [TEAM, PARTNERS];
  waits = [];
  door = new SlackDoor({
    botOf: (id): { botToken: string } | undefined =>
      id === "C0OTHER" ? undefined : { botToken: "synthetic" },
    channelIds: (): string[] => [TEAM, GUESTS, PARTNERS],
    isTeams: async (id): Promise<boolean> => teams.includes(id),
    fetch: slack.fetch,
    now: (): number => 0,
    wait: async (ms): Promise<void> => void waits.push(ms),
    failed: (): void => undefined,
  });
});

const read = async (after?: string): Promise<DoorMessage[]> => {
  const answer = await door.read({ ...at, ...(after && { after }) });
  if (answer.status !== "open") throw new Error("closed");
  return answer.messages;
};
const texts = async (after?: string): Promise<string[]> =>
  (await read(after)).map(({ text }) => text);
const written = async (
  input: Partial<Parameters<SlackDoor["write"]>[0]>,
): Promise<string[]> => {
  const answer = await door.write({ ...at, text: "", mentions: [], ...input });
  if (answer.status !== "open") throw new Error("closed");
  return answer.messageIds;
};

describe("the Slack channels a door can lead to", () => {
  it("leaves out for the team what another organization reads", async () => {
    expect(await door.channels()).toMatchObject([
      { channelId: TEAM, name: "team", isTeams: true },
      { channelId: GUESTS, isTeams: false },
      { channelId: PARTNERS, isTeams: false },
    ]);
  });

  it("opens one from where it is now, also in a thread", async () => {
    const first = slack.say("One");
    slack.say("Two");
    const last = slack.say("On one", { thread_ts: first });
    expect(await door.open(at)).toEqual({
      status: "open",
      name: "team",
      newest: last,
    });
  });

  it("says when the app may not write under people's names", async () => {
    slack.scopes = "chat:write,users:read,channels:history";
    expect(await door.open(at)).toEqual({
      status: "not-allowed",
      missing: ["chat:write.customize"],
    });
  });

  it("is closed once the bot is out, or the channel is not the team's", async () => {
    slack.instead = ({ method }): Response | undefined =>
      method === "conversations.history"
        ? Response.json({ ok: false, error: "not_in_channel" })
        : undefined;
    // Looked at a moment ago, and still in it: this is a failure to try again.
    await expect(door.read(at)).rejects.toThrow("not_in_channel");
    slack.members.delete(TEAM);
    expect(await door.read(at)).toEqual({ status: "closed" });
    slack.members.add(TEAM);
    teams = [];
    expect(await door.read(at)).toEqual({ status: "closed" });
    expect(await door.read({ ...at, channelId: "C0OTHER" })).toEqual({
      status: "closed",
    });
  });
});

describe("reading Slack", () => {
  it("brings what is new in order, in the channel and in its threads", async () => {
    const first = slack.say("One");
    const second = slack.say("Two");
    slack.say("On one", { thread_ts: first, user: TOMAS });
    slack.say("Three");
    expect(await texts(second)).toEqual(["On one", "Three"]);
    const [reply] = await read(second);
    expect(reply).toMatchObject({
      author: { id: TOMAS, name: "Tomas", isOwn: false },
      replyTo: first,
    });
    expect((await read())[0]?.replyTo).toBeUndefined();
  });

  it("catches up on more than a page, and on a thread about an old message", async () => {
    const old = slack.say("Long ago");
    const after = slack.say("Seen");
    for (const n of Array(450).keys()) slack.say(`New ${n}`);
    const caught = await texts(after);
    expect(caught).toHaveLength(450);
    expect(caught[0]).toBe("New 0");
    // Slack may give less than it is asked for, and says so.
    slack.mostOnPage = 15;
    expect(await texts(after)).toHaveLength(450);
    slack.mostOnPage = 1000;
    const last = (await read()).at(-1)?.id;
    slack.say("About long ago", { thread_ts: old });
    expect(await texts(last)).toEqual([]);
    door.heardIn(TEAM, old);
    const [found] = await read(last);
    expect(found?.text).toBe("About long ago");
    // Not taken over yet, as when the room could not be reached.
    expect(await texts(last)).toEqual(["About long ago"]);
    // Every request counts: then it is not looked in again until told.
    await read(found?.id);
    const before = slack.sent("conversations.replies").length;
    await read(found?.id);
    expect(slack.sent("conversations.replies")).toHaveLength(before);
  });

  it("puts names and Markdown where Slack has marks", async () => {
    slack.say(
      `<@${BOT_USER}> *when* does <https://x.org|the site> open for <@${TOMAS}>? \`a*b*\` &lt;3 <#C0X|plans> <!here>`,
    );
    const [message] = await read();
    expect(message?.text).toBe(
      "@ines.m **when** does [the site](https://x.org) open for @Tomas? `a*b*` <3 #plans @here",
    );
    expect(message?.mentions).toEqual([
      { id: BOT_USER, name: "ines.m", isBrain: true },
      { id: TOMAS, name: "Tomas", isBrain: false },
    ]);
  });

  it("knows its own, edits, files, and what nobody said", async () => {
    slack.say("Mine", { user: BOT_USER, bot_id: "B0BRAIN", username: "Mira" });
    slack.say("Joined", { subtype: "channel_join" });
    const id = slack.say("Look", {
      edited: { ts: "1700000099.000000" },
      files: [
        {
          id: "F9",
          name: "map.txt",
          size: 6,
          mimetype: "text/plain",
          url_private_download: "https://files.slack.com/map",
        },
      ],
    });
    expect(await read()).toMatchObject([
      { author: { name: "Mira", isOwn: true } },
      { text: "" },
      {
        edited: "1700000099.000000",
        files: [
          { id: "F9", name: "map.txt", mediaType: "text/plain", bytes: 6 },
        ],
      },
    ]);
    const got = await door.file({ ...at, messageId: id, fileId: "F9" });
    expect(got).toMatchObject({ status: "open", file: { name: "map.txt" } });
  });

  it("misses nothing that is said while it reads", async () => {
    const first = slack.say("One");
    const after = slack.say("Seen");
    slack.say("On one", { thread_ts: first });
    let said = 0;
    slack.instead = ({ method }): undefined => {
      // Between looking at the channel and at its threads.
      if (method !== "conversations.replies" || said++ > 0) return;
      slack.say("In between");
      slack.say("On one again", { thread_ts: first });
    };
    const taken = await read(after);
    slack.instead = undefined;
    const rest = await read(taken.at(-1)?.id);
    expect([...taken, ...rest].map(({ text }) => text)).toEqual([
      "On one",
      "In between",
      "On one again",
    ]);
  });

  it("brings an answer in an old thread it hears of while it looks in there", async () => {
    const old = slack.say("Long ago");
    slack.say("Later");
    slack.say("Later still");
    const after = slack.say("Seen");
    slack.say("First answer", { thread_ts: old });
    // So short that the old message is on none of the pages it looks at.
    slack.mostOnPage = 2;
    door.heardIn(TEAM, old);
    let looks = 0;
    slack.instead = ({ method }): undefined => {
      // It looks twice. During the second, Slack says there is another one,
      // which the answer it is waiting for does not have yet.
      if (method === "conversations.replies" && ++looks === 2)
        door.heardIn(TEAM, old);
    };
    const taken = await read(after);
    slack.instead = undefined;
    expect(taken.map(({ text }) => text)).toEqual(["First answer"]);
    slack.say("Second answer", { thread_ts: old });

    expect(await texts(taken.at(-1)?.id)).toEqual(["Second answer"]);
  });

  it("brings messages people pass on, and what apps say in a card", async () => {
    slack.say("Look at this", {
      attachments: [{ is_share: true, author_name: "Tomas", text: "Boats!" }],
    });
    slack.say("", { attachments: [{ title: "Build", text: "All green" }] });
    slack.say("See https://x.org", { attachments: [{ title: "X" }] });
    expect(await texts()).toEqual([
      "Look at this\nForwarded from Tomas: Boats!",
      "Build\nAll green",
      "See https://x.org",
    ]);
  });

  it("does without a file Slack does not give it", async () => {
    const id = slack.say("", {
      files: [
        {
          id: "F9",
          name: "a.txt",
          url_private_download: "https://files.slack.com/a",
        },
      ],
    });
    slack.fileAnswer = (): Response =>
      new Response(null, { status: 302, headers: { location: "https://x" } });
    expect(await door.file({ ...at, messageId: id, fileId: "F9" })).toEqual({
      status: "open",
    });
  });

  it("finds an answer by itself, and says when a message is gone", async () => {
    const first = slack.say("One");
    const reply = slack.say("On one", { thread_ts: first });
    expect(await door.find({ ...at, messageId: reply })).toMatchObject({
      message: { text: "On one", replyTo: first },
    });
    expect(await door.find({ ...at, messageId: "1.1" })).toEqual({
      status: "open",
    });
    // With answers to it, Slack leaves a mark of a deleted message.
    const parent = slack.said.find(({ ts }) => ts === first);
    if (parent) parent["subtype"] = "tombstone";
    expect(await door.find({ ...at, messageId: first })).toEqual({
      status: "open",
    });
    expect(await texts()).toEqual(["On one"]);
  });

  it("waits where Slack asks to slow down", async () => {
    slack.say("One");
    let asked = 0;
    slack.instead = ({ method }): Response | undefined =>
      method === "conversations.history" && asked++ === 0
        ? new Response("", { status: 429, headers: { "retry-after": "3" } })
        : undefined;
    expect(await texts()).toEqual(["One"]);
    expect(waits).toEqual([3000]);
  });
});

describe("writing on Slack", () => {
  it("speaks under someone's name, and as itself without one", async () => {
    const [id] = await written({
      as: "Mira",
      text: "**Look** @Ines & [here](https://x.org) <!channel>",
      mentions: [{ id: INES, name: "Ines" }],
    });
    await written({ text: "I am the brain" });
    const [one, two] = slack.sent("chat.postMessage");
    expect(one).toMatchObject({
      username: "Mira",
      text: `*Look* <@${INES}> &amp; <https://x.org|here> &lt;!channel&gt;`,
    });
    expect(two).toEqual({
      channel: TEAM,
      text: "I am the brain",
      unfurl_links: "false",
    });
    expect(slack.said[0]?.ts).toBe(id ?? "");
  });

  it("calls only whom a name was chosen for", async () => {
    await written({
      as: "Mira",
      text: `<@${TOMAS}> @Ines \`@Ines\``,
      mentions: [{ id: INES, name: "Ines" }],
    });
    expect(slack.said.at(-1)?.text).toBe(
      `&lt;@${TOMAS}&gt; <@${INES}> \`@${INES}\``,
    );
  });

  it("keeps each message as short as Slack takes it, code included", async () => {
    await written({ text: `\`\`\`\n${"a<b>&c;\n".repeat(420)}\`\`\`` });
    expect(slack.said.length).toBeGreaterThan(1);
    for (const { text } of slack.said) expect(text.length).toBeLessThan(4000);
  });

  it("goes on after what Slack will not change or take", async () => {
    const messageIds = await written({ text: "One" });
    const refuse =
      (method: string, error: string) =>
      (call: { method: string }): Response | undefined =>
        call.method === method
          ? Response.json({ ok: false, error })
          : undefined;
    slack.instead = refuse("chat.update", "edit_window_closed");
    const edit = { ...at, text: "Two", mentions: [], messageIds };
    expect(await door.edit(edit)).toEqual({ status: "open", messageIds });
    slack.instead = refuse("files.getUploadURLExternal", "missing_scope");
    await written({ as: "Mira", file: FILE, text: "Our plan" });
    expect(slack.said.at(-1)?.text).toBe(
      "plan.txt (Slack did not take this file; it is in the room)\nOur plan",
    );
    slack.instead = refuse("chat.postMessage", "posting_to_channel_denied");
    await expect(written({ text: "Three" })).rejects.toThrow("denied");
  });

  it("answers in the thread of what it answers", async () => {
    const first = slack.say("One");
    const reply = slack.say("On one", { thread_ts: first });
    const answers = { name: "Ines", text: "" };
    await written({ text: "A", answers: { ...answers, messageId: first } });
    await written({ text: "B", answers: { ...answers, messageId: reply } });
    await written({ text: "C", answers: { ...answers, messageId: "1.1" } });
    expect(
      slack.sent("chat.postMessage").map((one) => one["thread_ts"]),
    ).toEqual([first, first, undefined]);
  });

  it("changes and takes back what it wrote", async () => {
    const long = "word ".repeat(1500);
    const messageIds = await written({ as: "Mira", text: long });
    expect(messageIds.length).toBeGreaterThan(1);
    const edited = await door.edit({
      ...at,
      as: "Mira",
      text: "Short",
      mentions: [],
      messageIds,
    });
    expect(edited).toEqual({
      status: "open",
      messageIds: messageIds.slice(0, 1),
    });
    expect(slack.said.map(({ text }) => text)).toEqual(["Short"]);
    await door.delete({ ...at, as: "Mira", messageIds });
    expect(slack.said).toEqual([]);
  });

  it("sends a file under someone's name, and takes it back altogether", async () => {
    const first = slack.say("One");
    const messageIds = await written({
      as: "Mira",
      text: "Our **plan**",
      file: FILE,
      answers: { messageId: first, name: "Ines", text: "One" },
    });
    expect(slack.uploads.get("F1")).toEqual({
      name: "plan.txt",
      body: "a plan",
    });
    expect(slack.said.at(-1)).toMatchObject({
      ts: messageIds[0],
      username: "Mira",
      thread_ts: first,
      text: "Our *plan*",
    });
    await door.delete({ ...at, as: "Mira", messageIds });
    expect(slack.said).toHaveLength(1);
    expect(slack.deletedFiles).toEqual(["F1"]);
  });
});
