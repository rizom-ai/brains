import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createPluginHarness } from "../src/test/harness";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type AnyEntityDefinition,
  type EntityDefinitionConfig,
} from "../src";

/**
 * A type declares the dates people plan by, so a calendar shows them without
 * knowing the type.
 */
const permit = (config: EntityDefinitionConfig): AnyEntityDefinition =>
  defineEntity({
    type: "permit",
    purpose: "A permit that runs out.",
    metadata: z.object({
      title: z.string(),
      status: z.enum(["asked", "granted"]),
      expires: z.iso.date().optional(),
    }),
    config,
  });

async function install(
  entity: AnyEntityDefinition,
): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({
    logger: createSilentLogger("entity-dates"),
  });
  for (const plugin of instantiatePluginPackageDefinition(
    defineEntityPackage({ id: "permits", entities: [entity] }),
    {},
    { name: "@fixture/permits", version: "0.1.0" },
  )) {
    await harness.installPlugin(plugin);
  }
  return harness;
}

describe("the dates a type declares", () => {
  it("reach whoever reads the type's config", async () => {
    const dates = [
      { field: "expires", label: "Runs out", statuses: ["granted"] },
    ];
    const harness = await install(permit({ dates }));
    expect(
      harness.getEntityRegistry().getEntityTypeConfig("permit").dates,
    ).toEqual(dates);
  });

  it("are named, and declared once each", async () => {
    const refused = (dates: EntityDefinitionConfig["dates"]): Promise<string> =>
      install(permit({ dates })).then(
        () => "accepted",
        (error: unknown) => String(error),
      );
    expect(
      await refused([
        { field: "expires", label: "Runs out" },
        { field: "expires", label: "Ends" },
      ]),
    ).toContain("Declare each date once");
    expect(await refused([{ field: "expires", label: " " }])).not.toBe(
      "accepted",
    );
  });
});

describe("the next step a type declares", () => {
  it("reaches whoever reads the type's config", async () => {
    const nextStep = { field: "title", statuses: ["asked"] };
    const harness = await install(permit({ nextStep }));
    expect(
      harness.getEntityRegistry().getEntityTypeConfig("permit").nextStep,
    ).toEqual(nextStep);
  });
});
