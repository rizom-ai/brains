import { beforeEach, describe, expect, it } from "bun:test";
import {
  instantiatePluginPackageDefinition,
  type BaseDataSourceContext,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell, type MockShell } from "@brains/plugins/test";
import { askContentSchema } from "@brains/contracts";
import askContentPackage, { createAskContent } from "../src";

function record(visibility: BaseEntity["visibility"]): BaseEntity {
  return {
    id: "ask-content",
    entityType: "ask-content",
    content: createAskContent(
      {
        title: "Ask Stagehand",
        topics: ["What is a paperstage?", "Can I save one as a PDF?"],
        faqHeading: "Asked before",
      },
      "Ask about writing, staging or presenting a paperstage.",
    ),
    contentHash: "hash",
    created: "2026-12-10T00:00:00.000Z",
    updated: "2026-12-10T00:00:00.000Z",
    visibility,
    metadata: {
      title: "Ask Stagehand",
      topics: ["What is a paperstage?", "Can I save one as a PDF?"],
      faqHeading: "Asked before",
    },
  };
}

describe("the Ask content data source", () => {
  let shell: MockShell;
  let context: BaseDataSourceContext;
  const fetch = (): Promise<unknown> => {
    const source = shell.getDataSourceRegistry().get("ask-content:content");
    if (!source?.fetch) throw new Error("No ask-content:content data source");
    return source.fetch({}, askContentSchema, context);
  };

  beforeEach(async () => {
    shell = createMockShell();
    context = { entityService: shell.getEntityService() };
    for (const plugin of instantiatePluginPackageDefinition(
      askContentPackage,
      {},
      { name: "@brains/ask-content", version: "0.0.0-test" },
      { pluginId: "ask-content" },
    )) {
      await plugin.register(shell);
    }
  });

  it("gives a page the public Ask copy: its title, introduction, questions and FAQ heading", async () => {
    shell.addEntities([record("public")]);
    expect(await fetch()).toEqual({
      title: "Ask Stagehand",
      introduction: "Ask about writing, staging or presenting a paperstage.",
      topics: ["What is a paperstage?", "Can I save one as a PDF?"],
      faqHeading: "Asked before",
    });
  });

  it("gives nothing where the brain keeps no Ask copy", async () => {
    expect(await fetch()).toEqual({});
  });

  it("gives nothing of copy that is not public", async () => {
    shell.addEntities([record("restricted")]);
    expect(await fetch()).toEqual({});
  });
});
