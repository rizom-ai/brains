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
  OTHER_ROOM,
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
    expect((await world.connect()).outcome).toBe("done");
    await round();
    expect(world.said).toEqual([
      "tomas: Something from before",
      "mira: connected #team on Discord to this room",
    ]);
    expect(texts()).toEqual([
      "This channel is now connected to the room Everyone. What you write here is kept in our team's brain. You can ask me to remove your messages. Notes, decisions, insights and tasks made from them stay until an admin deletes them.",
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
    expect((await world.connect()).outcome).toBe("closed");
    world.isTeams = true;
    world.mayWrite = false;
    expect(await world.connect()).toEqual({
      outcome: "not-allowed",
      missing: ["Manage Webhooks"],
    });
    expect(world.events).toEqual([]);
    expect([...(await world.store.doors())]).toEqual([]);
  });

  it("does not connect a room with someone from outside in it, or without the brain", async () => {
    world.members.set("@guest:elsewhere", "invite");
    expect((await world.connect()).outcome).toBe("closed");
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      shut: "outsiders",
    });
    world.members.delete("@guest:elsewhere");
    world.members.delete(BOT);
    expect((await world.connect()).outcome).toBe("closed");
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      shut: "no-brain",
    });
  });

  it("gives a channel to one room", async () => {
    await world.store.openDoor("!other:brain", {
      ...PLACE,
      channel: "team",
    });
    expect((await world.connect()).outcome).toBe("closed");
    expect((await world.doors.view("mira", ROOM)).channels).toEqual([
      { ...PLACE, name: "team", isTeams: true, isTaken: true },
    ]);
  });

  it("gives it to one of two rooms that ask at once, also from two brains", async () => {
    const older = world.doors;
    world.restart();
    const outcomes = await Promise.all([
      older.change("mira", ROOM, { kind: "connect", ...PLACE }),
      world.connect(OTHER_ROOM),
      world.connect(ROOM),
    ]);
    expect(outcomes.map(({ outcome }) => outcome).sort()).toEqual([
      "closed",
      "closed",
      "done",
    ]);
    expect([...(await world.store.doors()).values()]).toMatchObject([
      { state: "open", ...PLACE },
    ]);
  });

  it("leaves it to the room that got it while another took too long", async () => {
    const { store } = world;
    const doors = store.doors.bind(store);
    store.doors = async (): ReturnType<typeof doors> => {
      store.doors = doors;
      const found = await doors();
      world.now += 60_000;
      expect((await world.connect(OTHER_ROOM)).outcome).toBe("done");
      return found;
    };
    expect((await world.connect()).outcome).toBe("closed");
    expect([...(await doors()).keys()]).toEqual([OTHER_ROOM]);
  });

  it("does not connect when the channel cannot be told", async () => {
    world.breaks = [{ call: "write", when: "before", times: 1 }];
    await expect(world.connect()).rejects.toThrow("broke");
    await Bun.sleep(5);
    expect(await world.store.door(ROOM)).toBeNull();
    expect(world.members.has(DOOR)).toBe(false);
  });
});

const MISSING =
  "This channel is missing something from the room: one or more messages could not be brought over.";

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

  it("links who writes from there to someone on the team, once an admin says who it is", async () => {
    world.say("It is me");
    await round();
    const link = (account: string, person = "77"): Promise<unknown> =>
      world.doors.change("mira", ROOM, {
        kind: "link-person",
        person,
        account,
      });
    await expect(link("@guest:elsewhere")).rejects.toThrow("on the team");
    await expect(link(TOMAS, "99")).rejects.toThrow("on the team");
    expect(world.linked.size).toBe(0);
    expect(await link(TOMAS)).toEqual({ outcome: "done" });
    expect(world.links).toEqual([
      {
        by: "mira",
        userId: "tomas",
        platform: "discord",
        account: "77",
        name: "ines.m",
      },
    ]);
    const { door } = await world.doors.view("mira", ROOM);
    expect(door?.people).toMatchObject([{ id: "77", linkedTo: TOMAS }]);
    // Once more changes nothing.
    await link(TOMAS);
    expect(world.links).toHaveLength(1);
    world.say("And so is this");
    await round();
    expect(world.said.at(-1)).toBe("tomas: And so is this");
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

  it("takes an edit's words away with the message", async () => {
    const id = world.say("Meet at my place");
    await round();
    world.change(id, { text: "Meet at 12 Pier Lane", edited: "1" });
    await round([id]);
    expect(world.said.at(-1)).toContain("12 Pier Lane");
    const events = world.events
      .filter(({ sender }) => sender === INES)
      .map(({ eventId }) => eventId);
    expect(events).toHaveLength(2);
    const remove = { kind: "remove-person", person: "77" } as const;
    expect(await world.doors.change("mira", ROOM, remove)).toEqual({
      outcome: "done",
    });
    expect(world.said.join()).not.toContain("Pier Lane");
    expect(world.forgotten).toEqual(events);
  });

  it("goes on when one change does not work out", async () => {
    world.linked.set("88", "tomas");
    const theirs = world.say("I bring the boats", {
      author: { id: "88", name: "tomas_l", isOwn: false },
    });
    await round();
    // He left the room, and changes his mind on Discord.
    world.members.delete(TOMAS);
    world.change(theirs, { text: "I bring one boat", edited: "1" });
    world.write(MIRA, "Who brings the boats?");
    await round([theirs]);
    expect(texts()).toEqual(["Who brings the boats?"]);
    world.refused.add(TOMAS).add(world.events[1]?.eventId ?? "");
    world.drop(theirs);
    world.write(MIRA, "Anyone?");
    await round([theirs]);
    expect(texts().at(-1)).toBe("Anyone?");
    expect(world.forgotten).toHaveLength(1);
  });

  it("leaves out a message that can never cross, and says so", async () => {
    world.breaks = [{ call: "write", when: "before", times: 1000 }];
    world.write(MIRA, "Cursed");
    await round();
    world.write(MIRA, "Fine");
    world.now += 29 * 60_000;
    await round();
    expect(world.written).toEqual([]);
    world.now += 2 * 60_000;
    await round();
    world.breaks = [];
    await round();
    expect(texts()).toEqual(["Fine"]);
    expect(world.said.join()).toContain("could not be brought over");
    expect(world.reported).toContain("Left out a message that could not cross");
  });

  it("tells the channel too of a message that never came there", async () => {
    // Every time it is tried, until it is left out.
    world.breaks = [{ call: "write", when: "before", times: 3 }];
    world.write(MIRA, "Cursed");
    await round();
    world.write(MIRA, "Fine");
    world.now += 29 * 60_000;
    await round();
    world.now += 2 * 60_000;
    await round();
    expect(texts()).toEqual([MISSING, "Fine"]);
  });

  it("names a file that cannot be fetched, and goes on", async () => {
    world.lostFiles = true;
    world.write(MIRA, "Our map", {
      msgtype: "m.image",
      filename: "map.png",
      url: "mxc://brain/1",
    });
    world.write(MIRA, "Did you get it?");
    await round();
    expect(world.written).toEqual([]);
    world.now += 3 * 60_000;
    await round();
    expect(texts()).toEqual([
      "map.png (this file could not come over; it is in the room)\nOur map",
      "Did you get it?",
    ]);
  });

  it("sends what a file's sender says about it", async () => {
    world.write(MIRA, "Our map", {
      msgtype: "m.image",
      filename: "map.png",
      url: "mxc://brain/1",
    });
    world.write(MIRA, "plain.png", {
      msgtype: "m.image",
      url: "mxc://brain/2",
    });
    await round();
    expect(world.written).toMatchObject([
      { file: "map.png", text: "Our map" },
      { file: "plain.png", text: "" },
    ]);
  });

  it("lets nobody change what someone else said there", async () => {
    const target = world.write(MIRA, "The boats are booked");
    await round();
    world.write(TOMAS, "* The boats are cancelled", {
      "m.new_content": { body: "The boats are cancelled" },
      "m.relates_to": { rel_type: "m.replace", event_id: target },
    });
    await round();
    expect(texts()).toEqual(["The boats are booked"]);
  });

  it("sends all of a long message, wherever it was cut off", async () => {
    world.parts = 3;
    world.write(BOT, "A long answer");
    await round();
    expect(world.written).toHaveLength(1);
    world.breaks = [{ call: "write", when: "after", times: 1 }];
    await round();
    world.restart();
    await round();
    await round();
    expect(world.written).toHaveLength(3);
    world.write(MIRA, "Thanks");
    world.parts = 1;
    await round();
    expect(texts().at(-1)).toBe("Thanks");
    expect(world.written).toHaveLength(4);
  });

  it("removes what arrived although the brain never heard so", async () => {
    world.breaks = [{ call: "write", when: "after", times: 1 }];
    const target = world.write(MIRA, "Oops");
    await round();
    expect(world.written).toHaveLength(1);
    world.redact(MIRA, target);
    world.restart();
    await round();
    expect(world.written).toEqual([]);
  });

  it("waits for a teammate's own device after a start", async () => {
    world.linked.set("88", "tomas");
    world.starting.add("tomas");
    world.restart();
    world.say("On my way", {
      author: { id: "88", name: "tomas_l", isOwn: false },
    });
    await round();
    expect(world.said.join()).not.toContain("On my way");
    world.starting.clear();
    await round();
    expect(world.said.at(-1)).toBe("tomas: On my way");
  });

  it("brings in a message longer than an event may be, in parts", async () => {
    world.say("word ".repeat(5000));
    await round();
    const parts = world.events.filter(({ sender }) => sender === INES);
    expect(parts.length).toBeGreaterThan(1);
    expect(
      await world.doors.change("mira", ROOM, {
        kind: "remove-person",
        person: "77",
      }),
    ).toEqual({ outcome: "done" });
    expect(world.said.join()).not.toContain("word word");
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
    expect(texts()).toEqual([MISSING, "After it"]);
  });

  it("tells the channel once of a row of messages it is missing", async () => {
    const unreadable = (): string =>
      world.write(TOMAS, "", {}, "m.room.encrypted");
    unreadable();
    unreadable();
    world.now += 3 * 60_000;
    await round();
    unreadable();
    world.write(TOMAS, "Still here");
    world.now += 3 * 60_000;
    world.restart();
    await round();
    expect(texts()).toEqual([MISSING, "Still here"]);

    // Much later it is news again.
    world.now += 61 * 60_000;
    unreadable();
    world.now += 3 * 60_000;
    await round();
    expect(texts()).toEqual([MISSING, "Still here", MISSING]);
    // The brain's own words about the door do not come into the room.
    expect(world.said.join()).not.toContain("missing");
  });

  it("does not tell the channel of what it wrote itself", async () => {
    world.write(INES, "", {}, "m.room.encrypted");
    world.write(TOMAS, "After it");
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
    expect((await world.connect()).outcome).toBe("done");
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

it("stays disconnected when an older brain was still carrying something over", async () => {
  await world.connect();
  world.say("Just before");
  const { doors: older, store } = world;
  const cameIn = store.cameIn.bind(store);
  store.cameIn = async (roomId, messageId): ReturnType<typeof cameIn> => {
    store.cameIn = cameIn;
    world.restart();
    await world.doors.change("mira", ROOM, { kind: "disconnect", keep: true });
    return cameIn(roomId, messageId);
  };
  await older.poke(ROOM);
  expect((await world.store.door(ROOM))?.state).not.toBe("open");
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
    const { outcome } = await world.doors.change("mira", ROOM, {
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

  it("does not bring back who was removed when they ask for that at the same time", async () => {
    const { store } = world;
    const writers = store.writers.bind(store);
    store.writers = async (roomId): ReturnType<typeof writers> => {
      const found = await writers(roomId);
      await store.dropWriter(ROOM, "77");
      return found;
    };
    await world.doors.askRemoval({
      kind: "external",
      externalActorId: createExternalActorId("matrix", INES),
    });
    expect(await store.writer(ROOM, "77")).toBeNull();
    expect(await store.writer(ROOM, "88")).toMatchObject({ name: "omar" });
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
    const { outcome } = await world.doors.change("mira", ROOM, {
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
    expect(await world.doors.change("mira", ROOM, disconnect)).toEqual({
      outcome: "partly",
    });
    expect(discord()).toEqual(["_door_discord_77: From Ines"]);
    expect(await world.doors.view("mira", ROOM)).toMatchObject({
      door: { state: "ended", people: [{ name: "ines.m" }] },
    });
    world.refused.clear();
    expect(await world.doors.change("mira", ROOM, disconnect)).toEqual({
      outcome: "done",
    });
    expect(discord()).toEqual([]);
    expect(await world.store.door(ROOM)).toBeNull();
  });
});
