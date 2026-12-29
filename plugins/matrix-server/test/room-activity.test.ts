import { expect, it } from "bun:test";
import { RoomActivity } from "../src/room-activity";

it("combines tabs, clears only the tab that left, and forgets typing before presence", () => {
  let now = 0;
  const store = new RoomActivity(() => now);
  const ids = new Set(["ada"]);
  const read = (): ReturnType<RoomActivity["list"]> => store.list("room", ids);
  store.update("room", "ada", {
    tab: "1",
    status: "active",
    typing: true,
    read: "$1",
  });
  store.update("room", "ada", { tab: "2", status: "away" });
  expect(read()).toEqual([
    { id: "ada", status: "active", typing: true, read: "$1" },
  ]);
  expect(store.list("room", new Set())).toEqual([]);
  now = 8000;
  expect(read()).toEqual([{ id: "ada", status: "active", read: "$1" }]);
  store.update("room", "ada", { tab: "1" });
  expect(read()).toEqual([{ id: "ada", status: "away" }]);
  now = 31000;
  expect(read()).toEqual([]);
});
