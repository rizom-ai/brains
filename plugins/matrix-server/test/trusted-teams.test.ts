import { describe, expect, it } from "bun:test";
import { introductions } from "../src/trusted-teams";

const card = (name?: string): Response =>
  Response.json({
    name: "Rover",
    capabilities: {
      extensions: [
        { uri: "https://rizom.ai/ext/other" },
        {
          uri: "https://rizom.ai/ext/anchor-profile/v1",
          params: { name },
        },
      ],
    },
  });

describe("what another team is called", () => {
  it("is what its brain says, asked once", async () => {
    const asked: string[] = [];
    const introduced = introductions(async (url) => {
      asked.push(url);
      return card(" Marrow\n Quay ");
    });
    expect(await introduced("alder.test")).toBe("Marrow Quay");
    expect(await introduced("alder.test")).toBe("Marrow Quay");
    expect(asked).toEqual(["https://alder.test/.well-known/agent-card.json"]);
  });

  it("is not known while its brain is away or says nothing of use", async () => {
    const answers = [
      new Response("", { status: 502 }),
      new Response("<html>"),
      card(),
      card("  "),
      card("Quay"),
    ];
    const introduced = introductions(async () => {
      const next = answers.shift();
      if (!next) throw new Error("Away");
      return next;
    });
    for (const expected of [undefined, undefined, undefined, undefined, "Quay"])
      expect(await introduced("alder.test")).toBe(expected);
  });
});
