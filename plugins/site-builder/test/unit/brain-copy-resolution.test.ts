import { describe, expect, it, spyOn } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type { SiteBuilderServices } from "../../src/lib/site-builder-services";
import { resolveSiteSectionContent } from "../../src/lib/content-resolver";
import { createTestPipelineContext } from "../pipeline-context";

/**
 * What a build shows for a section: every page's words are the brain's
 * (docs/plans/site-copy-in-the-brain.md).
 */
const section = {
  id: "intro",
  template: "talk:intro",
  content: { text: "The package's" },
};

function resolved(brain: {
  started: boolean;
  saved?: unknown;
  unreadable?: boolean;
}): Promise<unknown> {
  const { pipeline } = createTestPipelineContext();
  const services: SiteBuilderServices = {
    ...pipeline.services,
    isCopyStarted: async () => brain.started,
    hasSavedContent: async () =>
      brain.saved !== undefined || brain.unreadable === true,
    resolveTemplateContent: async (_template, options) =>
      brain.saved ?? options?.fallback ?? null,
  };
  return resolveSiteSectionContent(section, { id: "contact" }, true, "public", {
    pipelineContext: {
      services,
      entityDisplay: undefined,
    },
  });
}

describe("a section's text in a build", () => {
  it("is the brain's once its copy is started, and the default until then", async () => {
    expect(await resolved({ started: true, saved: { text: "Ours" } })).toEqual({
      text: "Ours",
    });
    expect(await resolved({ started: false })).toEqual(section.content);
  });

  it("scopes saved copy without a datasource before preparing its images on demand", async () => {
    const { pipeline } = createTestPipelineContext();
    pipeline.services.resolveTemplateContent = async (
      _name,
      options,
    ): Promise<unknown> =>
      options?.publishedOnly ? null : { photo: "entity://image/draft" };
    const prepared: string[] = [];
    await resolveSiteSectionContent(section, { id: "home" }, true, "public", {
      pipelineContext: pipeline,
      imageBuildService: {
        get: () => undefined,
        resolve: async (id) => {
          prepared.push(id);
          return undefined;
        },
      },
    });
    expect(prepared).toEqual([]);
  });

  it("leaves a draft out rather than treating its hidden image section as malformed", async () => {
    const { pipeline } = createTestPipelineContext();
    pipeline.services.isCopyStarted = async (): Promise<boolean> => true;
    pipeline.services.resolveTemplateContent = async (): Promise<null> => null;
    spyOn(pipeline.services.entityService, "getEntity").mockImplementation(
      async (request) =>
        request.publishedOnly
          ? null
          : createTestEntity("site-content", { metadata: { status: "draft" } }),
    );
    expect(
      await resolveSiteSectionContent(section, { id: "home" }, true, "public", {
        pipelineContext: pipeline,
      }),
    ).toBeNull();
  });

  it("is left out when the owner deleted it, not the default again", async () => {
    expect(await resolved({ started: true })).toBeNull();
  });

  it("stops the build when it is there but does not fit its section", async () => {
    let failure: unknown;
    await resolved({ started: true, unreadable: true }).catch(
      (error: unknown) => {
        failure = error;
      },
    );
    expect(String(failure)).toContain("contact:intro does not fit its section");
  });
});
