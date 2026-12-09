import { describe, expect, it } from "bun:test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import {
  createPluginHarness,
  isDeclaredEntityType,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { paperstageSetPackage } from "../src";
import { paperstageSetMarkdown } from "../src/lib/paperstage-set-markdown";

describe("a set of pieces", () => {
  it("is a type of its own package", async () => {
    const [plugin] = instantiatePluginPackageDefinition(
      paperstageSetPackage,
      {},
      { name: "@brains/paperstage", version: "0.0.0-test" },
      { pluginId: "paperstage-set" },
    );
    if (!isDeclaredEntityType(plugin)) throw new Error("No entity plugin");
    const harness = createPluginHarness({
      logger: createSilentLogger("paperstage"),
    });
    await harness.installPlugin(plugin);
    expect(
      harness.getEntityRegistry().getAdapter("paperstage-set"),
    ).toBeDefined();
  });

  it("reads its frontmatter, and its title from its heading when it states none", () => {
    expect(
      paperstageSetMarkdown.decode({
        content: "![Moon](entity://image/moon)\n",
        frontmatter: {
          title: "Night landscape",
          status: "published",
          stages: ["night", "Bad Stage", "theatre"],
        },
      }).metadata,
    ).toEqual({
      title: "Night landscape",
      status: "published",
      stages: ["night", "theatre"],
    });
    expect(
      paperstageSetMarkdown.decode({
        content: "# Pitch pieces\n\n![Moon](entity://image/moon)\n",
        frontmatter: { status: "nonsense" },
      }).metadata,
    ).toEqual({ title: "Pitch pieces", stages: [] });
  });

  it("writes its frontmatter back", () => {
    expect(
      paperstageSetMarkdown.encode?.({
        content: "![Moon](entity://image/moon)\n",
        metadata: { title: "Night", status: "published", stages: ["night"] },
      }).frontmatter,
    ).toEqual({ title: "Night", status: "published", stages: ["night"] });
  });
});
