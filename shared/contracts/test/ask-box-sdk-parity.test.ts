import { describe, expect, it } from "bun:test";
import * as sdk from "@rizom/site";
import * as contract from "../src/ask-box";

/**
 * `@rizom/site` is published and may not depend on private `@brains/*`
 * packages, so it carries its own copy of the Ask box host contract that Web
 * Chat's box script reads. This holds the copy to the contract.
 */
const SHARED = [
  "ASK_BOX_ATTRIBUTE",
  "ASK_BOX_SCRIPT_PATH",
  "ASK_FILL_ATTRIBUTE",
  "ASK_NAME_ATTRIBUTE",
  "ASK_PLACEHOLDER_ATTRIBUTE",
  "ASK_READY_ATTRIBUTE",
  "ASK_SEND_ATTRIBUTE",
  "ASK_STATUS_ATTRIBUTE",
  "ASK_STYLED_ATTRIBUTE",
] as const;

describe("@rizom/site Ask box parity", () => {
  it("carries the contract's attribute names and script path", () => {
    for (const name of SHARED) expect(sdk[name]).toBe(contract[name]);
  });
});
