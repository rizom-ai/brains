import { describe, expect, it } from "bun:test";
import type { SearchQueryVector } from "@brains/entity-service";
import { createMockEntityService } from "@brains/entity-service/test";
import { z } from "@brains/utils/zod";
import { createMockShell } from "../src/test/mock-shell";
import {
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  serviceRuntime,
  withTools,
  type ServiceRuntime,
} from "../src";

/**
 * A first-party service embeds a query as the brain's own search would, to
 * send the vector beside the words to another brain.
 */
describe("a first-party service embedding a search query", () => {
  it("hands the words to the entity service and returns its vector", async () => {
    const asked: string[] = [];
    const vector: SearchQueryVector = {
      model: "test:mock",
      dimensions: 2,
      promptRevision: 0,
      values: [0.6, 0.8],
    };
    const shell = createMockShell({
      entityService: {
        ...createMockEntityService(),
        embedSearchQuery: async (query: string) => {
          asked.push(query);
          return vector;
        },
      },
    });
    let runtime: ServiceRuntime | undefined;
    const [plugin] = instantiatePluginPackageDefinition(
      withTools(
        defineServicePlugin({ id: "probe", config: z.object({}) }),
        (context) => {
          runtime = serviceRuntime(context);
          return [];
        },
      ),
      {},
      { name: "@brains/probe", version: "0.1.0" },
      { pluginId: "probe" },
    );
    await plugin?.register(shell);
    if (!runtime) throw new Error("The tools slot did not run");

    expect(await runtime.entityReads.embedSearchQuery("tea")).toEqual(vector);
    expect(asked).toEqual(["tea"]);
  });
});
