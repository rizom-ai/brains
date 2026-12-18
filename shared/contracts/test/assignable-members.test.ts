import { assignableMembers } from "@brains/contracts";
import { describe, expect, it } from "bun:test";

describe("the members people fields assign from", () => {
  it("are the brain's active and invited people, by name, without suspended ones", () => {
    expect(
      assignableMembers([
        {
          userId: "u-sam",
          displayName: "Sam Rivera",
          status: "active",
          role: "admin",
        },
        {
          userId: "u-old",
          displayName: "Old Hand",
          status: "suspended",
          role: "trusted",
        },
        {
          userId: "u-alex",
          displayName: "Alex Morgan",
          status: "invited",
          role: "trusted",
        },
        {
          userId: "u-reader",
          displayName: "Reader",
          status: "active",
          role: "public",
        },
        {
          userId: "u-guest",
          displayName: "Guest",
          status: "invited",
          role: "public",
        },
      ]),
    ).toEqual([
      { id: "u-alex", name: "Alex Morgan" },
      { id: "u-sam", name: "Sam Rivera" },
    ]);
  });
});
