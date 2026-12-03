import { describe, expect, it } from "bun:test";
import type { SiteBuilderServices } from "../../src/lib/site-builder-services";
import { resolveSiteSectionContent } from "../../src/lib/content-resolver";
import { createTestPipelineContext } from "../pipeline-context";

/**
 * What a build shows for a section whose page's copy is the brain's
 * (docs/plans/site-copy-in-the-brain.md).
 */
const section = {
  id: "intro",
  template: "talk:intro",
  content: { text: "The package's" },
};

function resolved(
  copy: "brain" | undefined,
  brain: { started: boolean; saved?: unknown; unreadable?: boolean },
): Promise<unknown> {
  const { pipeline } = createTestPipelineContext();
  const services: SiteBuilderServices = {
    ...pipeline.services,
    isCopyStarted: async () => brain.started,
    hasSavedContent: async () =>
      brain.saved !== undefined || brain.unreadable === true,
    resolveTemplateContent: async (_template, options) =>
      brain.saved ?? options?.fallback ?? null,
  };
  return resolveSiteSectionContent(
    section,
    { id: "contact", copy },
    true,
    "public",
    {
      pipelineContext: {
        services,
        entityDisplay: undefined,
      },
    },
  );
}

describe("a section's text in a build", () => {
  it("is the brain's once its copy is started, and the default until then", async () => {
    expect(
      await resolved("brain", { started: true, saved: { text: "Ours" } }),
    ).toEqual({ text: "Ours" });
    expect(await resolved("brain", { started: false })).toEqual(
      section.content,
    );
    expect(await resolved(undefined, { started: true })).toEqual(
      section.content,
    );
  });

  it("is left out when the owner deleted it, not the default again", async () => {
    expect(await resolved("brain", { started: true })).toBeNull();
  });

  it("stops the build when it is there but does not fit its section", async () => {
    let failure: unknown;
    await resolved("brain", { started: true, unreadable: true }).catch(
      (error: unknown) => {
        failure = error;
      },
    );
    expect(String(failure)).toContain("contact:intro does not fit its section");
  });
});
