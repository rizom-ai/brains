import { describe, expect, it } from "bun:test";
import { editableFieldsOf } from "@brains/entity-service";
import { agentFrontmatterSchema } from "../src/schemas/agent";

describe("an agent's editable fields", () => {
  const editable = Object.keys(editableFieldsOf(agentFrontmatterSchema).shape);

  it("are the owner's own: the name it is shown under and its status", () => {
    expect(editable).toEqual(["shownAs", "status"]);
  });

  it.each(["name", "kind", "organization", "brainName", "url"])(
    "leave out %s, which the peer's card states",
    (field) => {
      expect(editable).not.toContain(field);
    },
  );

  it.each([
    "repoDid",
    "brainDid",
    "cardUri",
    "discoveredAt",
    "introducedBy",
    "hops",
  ])("leave out %s, which records where the agent came from", (field) => {
    expect(editable).not.toContain(field);
  });
});
