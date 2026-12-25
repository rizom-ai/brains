import { describe, expect, it } from "bun:test";
import type { Room, RoomMessageView, RoomPerson } from "@brains/contracts";
import { createStudioCreatePrefillState } from "../../src/create-prefill-contract";
import { noteWritingBody } from "../../src/note-draft-contract";
import { createPrefilledDraft } from "./create-prefill";
import { roomNote } from "./room-note";

const room = (kind: Room["kind"], name: string): Room => ({
  id: "!abc(1):brain",
  kind,
  name,
  access: "ready",
  people: [],
});
const said = (id: string, from: string, text: string): RoomMessageView => ({
  id,
  from,
  sentAt: 1_760_000_000_000,
  body: { kind: "text", text },
});
const senderOf = ({ from: id }: RoomMessageView): RoomPerson => ({
  id,
  name: `${id} Vale`,
});

describe("a note from a room", () => {
  it("says who said what, and links to where it begins", () => {
    const note = roomNote(
      room("team", "Everyone [all]"),
      [
        said("$1", "Ada", "The poster goes out Monday\n# Not a heading"),
        { ...said("$2", "Bob", ""), body: { kind: "removed" } },
        {
          ...said("$3", "Bob", ""),
          body: { kind: "file", name: "poster.pdf" },
        },
      ],
      senderOf,
    );
    if (!note) throw new Error("No note");
    expect(note.title).toBe("The poster goes out Monday");
    expect(note.body).toContain("> **Ada Vale**, ");
    expect(note.body).toContain(
      "> The poster goes out Monday\n> # Not a heading",
    );
    expect(note.body).toContain("> File: poster.pdf");
    expect(note.source).toEqual({
      label: "Everyone all",
      href: "/chat?room=%21abc%281%29%3Abrain&message=%241",
    });
    // The page it is handed to accepts it, and a post made from the note
    // leaves the link out.
    createStudioCreatePrefillState(note);
    const { body } = createPrefilledDraft([], note);
    expect(body).toContain("## Source\n\n[Everyone all](/chat?room=");
    expect(noteWritingBody(body, note.title, "body")).toBe(note.body);
  });

  it.each([
    ["team", "shared"],
    ["group", "restricted"],
    ["room", "restricted"],
    ["person", "restricted"],
    ["brain", "restricted"],
  ] as const)("from a %s chat starts as %s", (kind, visibility) => {
    expect(
      roomNote(room(kind, "Bob"), [said("$1", "Bob", "Hi")], senderOf)
        ?.visibility,
    ).toBe(visibility);
  });

  it("from a group's room is written for that group, and from no other", () => {
    const of = (kind: Parameters<typeof room>[0]): string | undefined =>
      roomNote(room(kind, "Board"), [said("$1", "Bob", "Hi")], senderOf)
        ?.forGroup;
    expect(of("group")).toBe("Board");
    expect(of("team")).toBeUndefined();
    expect(of("room")).toBeUndefined();
    expect(of("person")).toBeUndefined();
  });

  it("takes any text people write, long or with odd characters", () => {
    const note = roomNote(
      room("person", "Bob"),
      [
        said(
          "$1",
          "Bob",
          `\u202eFamily 👨‍👩‍👧 ${"word ".repeat(60)}\r\nnext\u0007`,
        ),
      ],
      senderOf,
    );
    if (!note) throw new Error("No note");
    createStudioCreatePrefillState(note);
    expect(note.title.length).toBeLessThanOrEqual(81);
    expect(note.title).toEndWith("word…");
    expect(note.body).toContain("👨‍👩‍👧");
    expect(note.source.label).toBe("Chat with Bob");
  });

  it("is none when nothing picked can be read", () => {
    expect(
      roomNote(
        room("team", "Everyone"),
        [{ ...said("$1", "Bob", ""), body: { kind: "unreadable" } }],
        senderOf,
      ),
    ).toBeUndefined();
  });
});
