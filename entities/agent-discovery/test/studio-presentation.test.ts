import { describe, expect, it } from "bun:test";
import { agentFrontmatterSchema } from "../src/schemas/agent";

function widget(field: { meta(): unknown }): unknown {
  const meta = field.meta();
  return typeof meta === "object" && meta !== null
    ? Reflect.get(meta, "studioWidget")
    : undefined;
}

describe("an agent in Studio", () => {
  it("shows what its card states and where it came from as facts", () => {
    const shape = agentFrontmatterSchema.shape;
    expect(
      Object.fromEntries(
        Object.entries(shape)
          .map(([name, field]) => [name, widget(field)])
          .filter(([, value]) => value !== undefined),
      ),
    ).toEqual({
      name: "provenance",
      kind: "provenance",
      organization: "provenance",
      brainName: "provenance",
      url: "provenance",
      repoDid: "provenance",
      brainDid: "provenance",
      cardUri: "provenance",
      discoveredAt: "provenance",
      introducedBy: "provenance",
      hops: "provenance",
    });
  });
});
