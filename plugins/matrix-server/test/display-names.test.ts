import { describe, expect, it } from "bun:test";
import { nameAccount, withoutAddedSuffix } from "../src/display-names";

/** An account's profile on the homeserver, and what was written to it. */
function account(displayname: string | undefined): {
  request: Parameters<typeof nameAccount>[0]["request"];
  written: unknown[];
} {
  const written: unknown[] = [];
  return {
    written,
    request: async (method, path, body): Promise<unknown> => {
      expect(path).toBe("/profile/%40ada%3Abrain.example.com/displayname");
      if (method === "GET") {
        return displayname === undefined ? undefined : { displayname };
      }
      written.push(body);
      return {};
    },
  };
}

describe("nameAccount", () => {
  const userId = "@ada:brain.example.com";

  it("writes the name when the account shows another one", async () => {
    const { request, written } = account("_brain 💕");
    await nameAccount({ request, userId, name: () => "Team Brain" });
    expect(written).toEqual([{ displayname: "Team Brain" }]);
  });

  it("writes the name when the account shows none", async () => {
    const { request, written } = account(undefined);
    await nameAccount({ request, userId, name: () => "Team Brain" });
    expect(written).toEqual([{ displayname: "Team Brain" }]);
  });

  it("writes nothing when the account already shows it", async () => {
    const { request, written } = account("Team Brain");
    await nameAccount({ request, userId, name: () => "Team Brain" });
    expect(written).toEqual([]);
  });

  it("writes nothing when there is no name to give", async () => {
    const { request, written } = account("Ada");
    await nameAccount({ request, userId, name: () => undefined });
    expect(written).toEqual([]);
  });
});

describe("withoutAddedSuffix", () => {
  const assigned = ["Ada Lovelace", "ada"];

  it("takes the homeserver's hearts off a name it assigned", () => {
    expect(withoutAddedSuffix("Ada Lovelace 💕", assigned)).toBe(
      "Ada Lovelace",
    );
    expect(withoutAddedSuffix("ada 💕", assigned)).toBe("ada");
  });

  it("leaves a name the person chose, hearts or not", () => {
    expect(withoutAddedSuffix("Countess 💕", assigned)).toBeUndefined();
    expect(withoutAddedSuffix("Ada Lovelace 💕💕", assigned)).toBeUndefined();
    expect(withoutAddedSuffix("Ada Lovelace💕", assigned)).toBeUndefined();
    expect(withoutAddedSuffix("Ada Lovelace", assigned)).toBeUndefined();
    expect(withoutAddedSuffix(undefined, assigned)).toBeUndefined();
  });
});
