import type { RoomPerson } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import {
  completeMention,
  mentionedIn,
  mentionOf,
  mentionSuggestions,
  roomAudience,
  roomSuggestions,
  splitMentions,
} from "./room-mentions";

const people: RoomPerson[] = [
  { id: "brain", name: "Rover", is: "brain" },
  { id: "me", name: "Roos", is: "you" },
  { id: "ada", name: "Ada" },
  { id: "lovelace", name: "Ada Lovelace" },
];
const suggested = (text: string): string[] =>
  mentionSuggestions(text, text.length, people).map(({ id }) => id);

describe("mentions in a room", () => {
  it("suggests who a name after an @ can be, and never yourself", () => {
    expect(suggested("Hi @ro")).toEqual(["brain"]);
    expect(suggested("@")).toEqual(["brain", "ada", "lovelace"]);
    expect(suggested("@Ada L")).toEqual(["lovelace"]);
    expect(suggested("(@love")).toEqual(["lovelace"]);
    expect(suggested("@Rover ")).toEqual([]);
    expect(suggested("mail me@ro")).toEqual([]);
    expect(suggested("no at sign")).toEqual([]);
  });

  it("reaches another team's brain by its name or its team's", () => {
    const teams = [{ id: "alder.test", name: "Marrow Quay" }];
    const theirs: RoomPerson = {
      id: "theirs",
      name: "Willow",
      is: "their-brain",
      team: "alder.test",
    };
    const all = [...people, theirs];
    for (const typed of ["@wil", "@marrow q", "@alder"])
      expect(
        mentionSuggestions(typed, typed.length, all, teams).map(({ id }) => id),
      ).toEqual(["theirs"]);
    for (const text of ["@Willow hi", "@Marrow Quay hi", "@alder.test hi"])
      expect(mentionedIn(text, all, teams)).toEqual(["theirs"]);
    // With a name it shares, its team's says which of the two is meant.
    const same = { ...theirs, name: "Rover" };
    expect(mentionOf(theirs, all, teams)).toBe("Willow");
    expect(mentionOf(same, [...people, same], teams)).toBe("Marrow Quay");
    expect(mentionedIn("@Rover", [...people, same], teams)).toEqual(["brain"]);
  });

  it("keeps broad mentions deliberate and out of direct messages, names and quotes", () => {
    const room = {
      id: "r",
      kind: "group" as const,
      name: "Team",
      access: "ready" as const,
      people,
    };
    expect(roomSuggestions(room, "@he", 3).map((p) => p.name)).toEqual([
      "here",
    ]);
    expect(roomAudience(room, "Hi @HERE! ")).toBe("here");
    expect(splitMentions("Hi @HERE, @Rover", room)).toEqual([
      "Hi ",
      "@HERE",
      ", ",
      "@Rover",
      "",
    ]);
    expect(splitMentions("See a@here.now", room)).toEqual(["See a@here.now"]);
    expect(roomAudience(room, "@here and @everyone.")).toBe("everyone");
    for (const text of [
      "> @everyone",
      "hi@everyone.com",
      "@here-now",
      "@here:brain",
      "@everyoneElse",
      "`@here`",
    ]) {
      expect(roomAudience(room, text)).toBeUndefined();
    }
    expect(
      roomAudience({ ...room, kind: "person" }, "@everyone"),
    ).toBeUndefined();
    expect(
      roomAudience(
        { ...room, people: [{ id: "a", name: "Everyone" }] },
        "@everyone",
      ),
    ).toBeUndefined();
  });

  it("writes the name out where it is typed", () => {
    expect(completeMention("Hi @ro, lunch?", 6, "Rover")).toEqual({
      text: "Hi @Rover , lunch?",
      cursor: 10,
    });
  });

  it("finds each person named, and nobody else", () => {
    expect(mentionedIn("@rover and @Ada Lovelace!", people)).toEqual([
      "lovelace",
      "brain",
    ]);
    expect(mentionedIn("@Adam, a@rover.com, Ada", people)).toEqual([]);
  });
});
