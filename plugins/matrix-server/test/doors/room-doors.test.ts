import { beforeEach, describe, expect, it } from "bun:test";
import {
  createExternalActorId,
  ROOM_ANSWER_MARK,
  ROOM_DOOR_MARK,
  type ActorRef,
} from "@brains/contracts";
import { speakerIn } from "../../src/doors/room-doors";
import {
  BOT,
  CHANNEL,
  DOOR,
  DoorWorld,
  INES,
  MIRA,
  PLACE,
  ROOM,
  TOMAS,
} from "./fake-door";

let world: DoorWorld;
const round = (changed?: string[]): Promise<void> =>
  world.doors.poke(ROOM, changed);
const texts = (): string[] => world.written.map(({ text }) => text);

beforeEach(() => {
  world = new DoorWorld();
});

describe("connecting a channel", () => {
  it("tells both sides, and leaves what was said before where it was", async () => {
    world.say("An earlier message");
    world.write(TOMAS, "Something from before");
    expect(await world.connect()).toBe("done");
    await round();
    expect(world.said).toEqual([
      "tomas: Something from before",
      "mira: connected #team on Discord to this room",
    ]);
    expect(texts()).toEqual([
      "This channel is now connected to the room Everyone. What you write here is kept in our team's brain. Ask me to remove yours at any time.",
    ]);
    expect(world.written[0]?.as).toBeUndefined();
    expect(world.members.get(DOOR)).toBe("join");
    expect(await world.doors.view("mira", ROOM)).toEqual({
      door: { state: "open", platform: "discord", channel: "team", people: [] },
      channels: [],
    });
  });

  it("is for an admin who is in the room", async () => {
    const connect = { kind: "connect", ...PLACE } as const;
    await expect(world.doors.change("tomas", ROOM, connect)).rejects.toThrow(
      "not theirs",
    );
    await expect(world.doors.view("tomas", ROOM)).rejects.toThrow("not theirs");
    await expect(world.doors.view("mira", "!other:brain")).rejects.toThrow(
      "not theirs",
    );
    world.about = { entityType: "note", entityId: "n1" };
    await expect(world.connect()).rejects.toThrow("not theirs");
  });

  it("does not connect a channel others can read, or where the bot may not write", async () => {
    world.isTeams = false;
    expect(await world.connect()).toBe("closed");
    world.isTeams = true;
    world.mayWrite = false;
    expect(await world.connect()).toBe("not-allowed");
    expect(world.events).toEqual([]);
    expect([...(await world.store.doors())]).toEqual([]);
  });

  it("does not connect a room with someone from outside in it, or without the brain", async () => {
    world.members.set("@guest:elsewhere", "invite");
    expect(await world.connect()).toBe("closed");
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      shut: "outsiders",
    });
    world.members.delete("@guest:elsewhere");
    world.members.delete(BOT);
    expect(await world.connect()).toBe("closed");
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      shut: "no-brain",
    });
  });

  it("gives a channel to one room", async () => {
    await world.store.setDoor("!other:brain", {
      state: "open",
      ...PLACE,
      channel: "team",
    });
    expect(await world.connect()).toBe("closed");
    expect((await world.doors.view("mira", ROOM)).channels).toEqual([
      { ...PLACE, name: "team", isTeams: true, isTaken: true },
    ]);
  });

  it("does not connect when the channel cannot be told", async () => {
    world.breaks = [{ call: "write", when: "before", times: 1 }];
    await expect(world.connect()).rejects.toThrow("broke");
    await Bun.sleep(5);
    expect(await world.store.door(ROOM)).toBeNull();
    expect(world.members.has(DOOR)).toBe(false);
  });
});

describe("while connected", () => {
  beforeEach(async () => {
    await world.connect();
    world.written = [];
    world.events = world.events.slice(0, 1);
  });

  it("carries messages both ways once, in order, and never back", async () => {
    world.say("One");
    world.say("Two");
    world.say("Three");
    world.write(TOMAS, "Four");
    world.write(BOT, "Five");
    await round();
    await round();
    expect(world.said.slice(1)).toEqual([
      "tomas: Four",
      "_brain: Five",
      "_door_discord_77: One",
      "_door_discord_77: Two",
      "_door_discord_77: Three",
    ]);
    expect(world.written).toMatchObject([
      { as: "Tomas", text: "Four" },
      { as: undefined, text: "Five" },
    ]);
    expect(world.events.at(-1)?.content?.[ROOM_DOOR_MARK]).toEqual({
      platform: "discord",
      name: "ines.m",
    });
  });

  it("writes as the person themselves where their account is connected", async () => {
    world.linked.set("77", "tomas");
    world.say("It is me");
    await round();
    await round();
    expect(world.said.at(-1)).toBe("tomas: It is me");
    expect(world.written).toEqual([]);
    const { door } = await world.doors.view("mira", ROOM);
    expect(door?.people).toEqual([
      {
        id: "77",
        name: "ines.m",
        linkedTo: TOMAS,
        hasAsked: false,
        messages: 1,
      },
    ]);
  });

  it("says whom an account in the room speaks for, while the channel is open", async () => {
    world.say("One");
    await round();
    const idOf = (account: string): string => `@${account}:brain`;
    const speaker = (account: string): ReturnType<typeof speakerIn> =>
      speakerIn(world.store, { idOf }, { roomId: ROOM, account });
    expect(await speaker(INES)).toEqual({ ...PLACE, person: "77" });
    expect(await speaker(DOOR)).toBeUndefined();
    expect(await speaker(TOMAS)).toBeUndefined();
    await world.doors.change("mira", ROOM, { kind: "disconnect", keep: true });
    expect(await speaker(INES)).toBeUndefined();
  });

  it("does not write as someone who is not in the room", async () => {
    world.linked.set("77", "tomas");
    world.members.delete(TOMAS);
    world.say("From outside the room");
    await round();
    expect(world.said.at(-1)).toBe("_door_discord_77: From outside the room");
  });

  it("carries answers and mentions", async () => {
    const asked = world.say("Rover, when?", {
      mentions: [{ id: "bot", name: "Rover", isBrain: true }],
    });
    await round();
    const question = world.events.at(-1);
    expect(question?.content?.["m.mentions"]).toEqual({ user_ids: [BOT] });
    world.write(TOMAS, "@ines.m At seven", {
      "m.mentions": { user_ids: [INES] },
      "m.relates_to": { "m.in_reply_to": { event_id: question?.eventId } },
    });
    await round();
    expect(world.written).toMatchObject([
      { text: "@ines.m At seven", answers: asked, mentions: ["77", "77"] },
    ]);
    world.say("Thanks", { replyTo: world.written[0]?.id });
    await round();
    expect(world.events.at(-1)?.content).toMatchObject({
      "m.mentions": { user_ids: [TOMAS] },
      "m.relates_to": { "m.in_reply_to": { event_id: expect.any(String) } },
    });
  });

  it("puts what the brain answers where it was asked", async () => {
    const asked = world.say("Rover, when?");
    await round();
    const question = world.events.at(-1)?.eventId;
    world.write(BOT, "At seven", { [ROOM_ANSWER_MARK]: question });
    world.write(BOT, "Also this", { [ROOM_ANSWER_MARK]: "$gone" });
    await round();
    expect(world.written).toMatchObject([
      { as: undefined, text: "At seven", answers: asked },
      { text: "Also this", answers: undefined },
    ]);
  });

  it("carries files", async () => {
    world.say("The plan", {
      files: [
        { id: "a", name: "plan.pdf", bytes: 2 },
        { id: "b", name: "film.mov", bytes: 10 ** 9 },
      ],
    });
    world.write(TOMAS, "photo.png", {
      msgtype: "m.image",
      url: "mxc://brain/1",
    });
    await round();
    expect(world.said.slice(-3)).toEqual([
      "_door_discord_77: The plan",
      "_door_discord_77: plan.pdf",
      "_door_discord_77: film.mov (this file did not come over)",
    ]);
    expect(world.written).toMatchObject([{ as: "Tomas", file: "photo.png" }]);
  });

  it("loses and repeats nothing when it stops anywhere on the way", async () => {
    for (const fault of [
      { call: "send", when: "before" },
      { call: "send", when: "after" },
      { call: "write", when: "before" },
      { call: "write", when: "after" },
      { call: "read", when: "before" },
    ] as const) {
      world = new DoorWorld();
      await world.connect();
      world.written = [];
      world.say("In 1");
      world.say("In 2");
      world.write(TOMAS, "Out 1");
      world.write(TOMAS, "Out 2");
      world.breaks = [{ ...fault, times: 1 }];
      await round();
      world.restart();
      await round();
      await round();
      expect([fault, texts()]).toEqual([fault, ["Out 1", "Out 2"]]);
      expect(world.said.filter((line) => line.includes("In "))).toEqual([
        "_door_discord_77: In 1",
        "_door_discord_77: In 2",
      ]);
    }
  });

  it("follows edits and deletions of the channel", async () => {
    const edited = world.say("Seven");
    const deleted = world.say("Oops");
    await round();
    const oops = world.events.at(-1)?.eventId;
    world.change(edited, { text: "Eight", edited: "1" });
    world.drop(deleted);
    await round([edited, deleted]);
    await round([edited, deleted]);
    expect(world.said.slice(1)).toEqual([
      "_door_discord_77: Seven",
      "_door_discord_77 edits: Eight",
    ]);
    expect(world.forgotten).toEqual([String(oops)]);
    expect(world.written).toEqual([]);
  });

  it("finds what was edited and deleted while the brain was away", async () => {
    const edited = world.say("Seven");
    const deleted = world.say("Oops");
    await round();
    world.change(edited, { text: "Eight", edited: "1" });
    world.drop(deleted);
    world.restart();
    await round();
    expect(world.said.slice(1)).toEqual([
      "_door_discord_77: Seven",
      "_door_discord_77 edits: Eight",
    ]);
  });

  it("follows edits and deletions of the room, once for a row of edits", async () => {
    const edited = world.write(BOT, "Thinking");
    const deleted = world.write(TOMAS, "Oops");
    await round();
    const edit = (body: string): void =>
      void world.write(BOT, body, {
        "m.new_content": { body },
        "m.relates_to": { rel_type: "m.replace", event_id: edited },
      });
    edit("At");
    edit("At seven");
    world.redact(TOMAS, deleted);
    await round();
    expect(texts()).toEqual(["At seven"]);
    expect(world.calls.filter((name) => name === "edit")).toHaveLength(1);
  });

  it("waits for a message whose key is on its way, but not forever", async () => {
    world.write(TOMAS, "", {}, "m.room.encrypted");
    world.write(TOMAS, "After it");
    await round();
    expect(world.written).toEqual([]);
    world.now += 3 * 60_000;
    await round();
    expect(texts()).toEqual(["After it"]);
  });

  it("stops at once when the channel is no longer the team's, and says so", async () => {
    world.isTeams = false;
    world.say("A guest reads this");
    world.write(TOMAS, "For the team only");
    await round();
    await round();
    expect(world.written).toEqual([]);
    expect(world.said.slice(-1)).toEqual([
      "_door_discord_c1001: is no longer connected: the channel is not marked as the team's any more, or the brain is not in it",
    ]);
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      door: { state: "stopped" },
      channels: [{ channelId: CHANNEL, isTeams: false }],
    });
    // And goes on from now when it is connected again.
    world.isTeams = true;
    expect(await world.connect()).toBe("done");
    world.written = [];
    world.write(TOMAS, "Back again");
    await round();
    expect(texts()).toEqual(["Back again"]);
    expect(world.said.some((line) => line.includes("guest"))).toBe(false);
  });

  it("stops when someone from outside the team comes into the room", async () => {
    world.members.set("@guest:elsewhere", "invite");
    world.say("Internal");
    await round();
    expect(world.said.at(-1)).toContain("someone from outside the team");
  });

  it("still tells the room it stopped when that failed at first", async () => {
    world.isTeams = false;
    world.breaks = [{ call: "send", when: "before", times: 1 }];
    await round();
    expect(world.said).toHaveLength(1);
    world.restart();
    await world.doors.tend();
    expect(world.said).toHaveLength(2);
    await world.doors.tend();
    expect(world.said).toHaveLength(2);
  });

  it("says so when a channel stays behind", async () => {
    world.breaks = [{ call: "read", when: "before", times: 9 }];
    await round();
    expect(world.doors.health().status).toBe("healthy");
    world.now += 3 * 60_000;
    await round();
    expect(world.doors.health().status).toBe("degraded");
    expect(world.reported).toHaveLength(1);
    world.breaks = [];
    await round();
    expect(world.doors.health().status).toBe("healthy");
  });
});

describe("letting go", () => {
  const omar = { author: { id: "88", name: "omar", isOwn: false } };
  beforeEach(async () => {
    await world.connect();
    world.say("From Ines");
    world.say("From Omar", omar);
    world.write(TOMAS, "From here");
    await round();
  });
  const discord = (): string[] =>
    world.said.filter((line) => line.startsWith("_door_discord_"));

  it("removes what one person wrote, there and from memory", async () => {
    const event = world.events.find(({ sender }) => sender === INES)?.eventId;
    const outcome = await world.doors.change("mira", ROOM, {
      kind: "remove-person",
      person: "77",
    });
    expect(outcome).toBe("done");
    expect(discord()).toEqual(["_door_discord_88: From Omar"]);
    expect(world.forgotten).toEqual([String(event)]);
    expect(world.said.at(-1)).toBe(
      "mira: removed the Discord messages of ines.m",
    );
    const { door } = await world.doors.view("mira", ROOM);
    expect(door?.people.map(({ name }) => name)).toEqual(["omar"]);
    // They can go on writing, and nothing old comes back.
    world.say("Me again");
    await round();
    expect(discord()).toEqual([
      "_door_discord_88: From Omar",
      "_door_discord_77: Me again",
    ]);
  });

  it("lets someone ask for that from the channel", async () => {
    const from = (id: string): ActorRef => ({
      kind: "external",
      externalActorId: createExternalActorId("matrix", id),
    });
    expect(await world.doors.askRemoval(from("@guest:elsewhere"))).toBe(false);
    expect(await world.doors.askRemoval(from(INES))).toBe(true);
    const { door } = await world.doors.view("mira", ROOM);
    expect(door?.people).toMatchObject([
      { name: "ines.m", hasAsked: true },
      { name: "omar", hasAsked: false },
    ]);
  });

  it("keeps everything when asked to, and can still remove it later", async () => {
    await world.doors.change("mira", ROOM, { kind: "disconnect", keep: true });
    world.say("Said after");
    await round();
    expect(discord()).toHaveLength(2);
    expect([...world.members.keys()]).toEqual([BOT, MIRA, TOMAS]);
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      door: { state: "ended", people: [{ name: "ines.m" }, { name: "omar" }] },
      channels: [{ channelId: CHANNEL }],
    });
    for (const person of ["77", "88"])
      await world.doors.change("mira", ROOM, { kind: "remove-person", person });
    expect(discord()).toEqual([]);
    expect(await world.store.door(ROOM)).toBeNull();
    expect([...world.members.keys()]).toEqual([BOT, MIRA, TOMAS]);
  });

  it("deletes everything from there when asked to, and nothing else", async () => {
    const outcome = await world.doors.change("mira", ROOM, {
      kind: "disconnect",
      keep: false,
    });
    expect(outcome).toBe("done");
    expect(world.said).toEqual([
      "mira: connected #team on Discord to this room",
      "tomas: From here",
      "mira: disconnected #team on Discord from this room and deleted its messages",
    ]);
    expect(world.forgotten).toHaveLength(2);
    expect(await world.store.door(ROOM)).toBeNull();
    expect(await world.store.allCameIn(ROOM)).toEqual([]);
  });

  it("says when some of it could not be removed, and does the rest later", async () => {
    const event =
      world.events.find(({ sender }) => sender === INES)?.eventId ?? "";
    world.refused = new Set([INES, event]);
    const disconnect = { kind: "disconnect", keep: false } as const;
    expect(await world.doors.change("mira", ROOM, disconnect)).toBe("partly");
    expect(discord()).toEqual(["_door_discord_77: From Ines"]);
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      door: { state: "ended", people: [{ name: "ines.m" }] },
    });
    world.refused.clear();
    expect(await world.doors.change("mira", ROOM, disconnect)).toBe("done");
    expect(discord()).toEqual([]);
    expect(await world.store.door(ROOM)).toBeNull();
  });
});
