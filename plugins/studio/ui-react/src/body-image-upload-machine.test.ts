import { expect, it } from "bun:test";
import {
  uploadsSaid,
  uploadSettled,
  uploadStarted,
} from "./body-image-upload-machine";

it("keeps each upload's own end apart", () => {
  const first = uploadStarted({}, "a", 1);
  const both = uploadStarted(first, "b", 2);
  expect(uploadsSaid(both)).toBe("Adding 3 images…");
  const failed = uploadSettled(both, "a", "Could not add a.png: too large");
  expect(uploadsSaid(failed)).toBe(
    "Could not add a.png: too large · Adding 2 images…",
  );
  // The other's success does not take the failure away; a new one does.
  const ended = uploadSettled(failed, "b", null);
  expect(uploadsSaid(ended)).toBe("Could not add a.png: too large");
  expect(uploadsSaid(uploadStarted(ended, "c", 1))).toBe("Adding the image…");
  expect(uploadSettled(ended, "unknown", null)).toBe(ended);
});
