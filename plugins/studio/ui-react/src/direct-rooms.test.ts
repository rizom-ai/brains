import { expect, it } from "bun:test";
import type { Room } from "@brains/contracts";
import { colleagueRoom, directRooms, roomLabels } from "./direct-rooms";

const chat = (id: string, name: string, recipient = `@${id}`): Room => ({
  id: `!${id}`,
  kind: "person",
  name,
  access: "ready",
  directRecipient: recipient,
  people: [
    { id: "@me", name: "Me", is: "you" },
    { id: recipient, name },
  ],
});
const sam = chat("sam", "Sam Okoro");
const mina = chat("mina", "Mina Berg");

it("offers only conversations with one confirmed person", () => {
  const { directRecipient: _, ...unconfirmed } = chat("eve", "Eve");
  expect(
    directRooms([sam, unconfirmed, { ...mina, access: "left" }]).map(
      ({ id }) => id,
    ),
  ).toEqual(["!sam"]);
});

it("chooses the colleague they named, and nobody when that is unclear", () => {
  expect(colleagueRoom([sam, mina], "Sam")?.id).toBe("!sam");
  expect(colleagueRoom([sam, mina], "sam okoro")?.id).toBe("!sam");
  expect(colleagueRoom([sam, mina], "Sa")).toBeUndefined();
  expect(colleagueRoom([sam, mina], undefined)).toBeUndefined();
  expect(
    colleagueRoom([sam, chat("sam2", "Sam Visser")], "Sam"),
  ).toBeUndefined();
});

it("shows an address only to tell two people of one name apart", () => {
  const labels = roomLabels([sam, mina, chat("sam2", "Sam Okoro")]);
  expect([...labels.values()]).toEqual([
    "Sam Okoro · @sam",
    "Mina Berg",
    "Sam Okoro · @sam2",
  ]);
});
