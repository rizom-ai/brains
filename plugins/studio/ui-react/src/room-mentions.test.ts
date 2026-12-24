import type { RoomPerson } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import {
  completeMention,
  mentionedIn,
  mentionOf,
  mentionSuggestions,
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
