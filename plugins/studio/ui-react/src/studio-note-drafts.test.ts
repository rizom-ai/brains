import { expect, test } from "bun:test";
import { StudioNoteDrafts } from "./studio-note-drafts";

test("Home keeps the exact text and audience until that draft is saved", () => {
  const notes = new StudioNoteDrafts();
  notes.updateHome({ visibility: "restricted" });
  notes.updateHome({ text: "  private\nthought  " });
  const first = notes.readHome();
  expect(first).toEqual({
    visibility: "restricted",
    text: "  private\nthought  ",
  });
  expect(new StudioNoteDrafts().readHome().text).toBe("");
  notes.updateHome({ text: "Another note" });
  notes.savedHome(first);
  expect(notes.readHome()).toEqual({
    visibility: "restricted",
    text: "Another note",
  });
  expect(notes.hasDrafts()).toBe(true);
  notes.savedHome(notes.readHome());
  expect(notes.hasDrafts()).toBe(false);
});

test("Board notes stay with their card, even during a slow submission", () => {
  const notes = new StudioNoteDrafts();
  notes.updateCard("first", "one");
  expect(notes.readCards().get("second")).toBeUndefined();
  notes.updateCard("second", "two");
  notes.updateCard("first", "changed");
  notes.savedCard("first", "one");
  expect(notes.readCards().get("first")).toBe("changed");
  notes.savedCard("first", "changed");
  expect([...notes.readCards()]).toEqual([["second", "two"]]);
  notes.updateCard("second", "");
  expect(notes.hasDrafts()).toBe(false);
});
