import { expect, it } from "bun:test";
import { selectionFollowup } from "./selection-followup";
it("only changes the presentation for a clear read request in the selected thread", () => {
  const modes = ["list", "calendar", "timeline"];
  expect(selectionFollowup("Show those on a calendar.", modes)).toEqual({
    mode: "calendar",
  });
  expect(selectionFollowup("Show those on a map", modes)).toEqual({
    unsupported: "map",
  });
  expect(
    selectionFollowup("Show them on a calendar or timeline", modes),
  ).toEqual({ clarify: true });
  expect(selectionFollowup("Create a calendar event", modes)).toBeNull();
  expect(selectionFollowup("Just listen", modes)).toBeNull();
  expect(
    selectionFollowup(
      "Show those on a calendar and send them to the room",
      modes,
    ),
  ).toBeNull();
});
