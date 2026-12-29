import { expect, it } from "bun:test";
import type { DoorMessage } from "@brains/contracts";
import { asSaidHere } from "../../src/doors/door-app";

const message = (text: string, isBrain: boolean): DoorMessage => ({
  id: "1",
  sentAt: 1,
  author: { id: "77", name: "ines.m", isOwn: false },
  text,
  mentions: [{ id: "5", name: "Helper", isBrain }],
  files: [],
});

it("calls the brain by its own name, whatever its bot is called there", () => {
  const { text } = asSaidHere(message("@Helper hi, @Helper", true), "Ju$&r");
  expect(text).toBe("@Ju$&r hi, @Ju$&r");
  expect(asSaidHere(message("@Helper hi", false), "Juniper").text).toBe(
    "@Helper hi",
  );
});
