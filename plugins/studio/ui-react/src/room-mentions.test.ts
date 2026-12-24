import type { RoomPerson } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import {
  completeMention,
  mentionedIn,
  mentionSuggestions,
  roomAudience,
  roomSuggestions,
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
