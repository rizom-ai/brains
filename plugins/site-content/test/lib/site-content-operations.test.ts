import { siteContentDepsOf } from "../site-content-deps";
import {
  createMockServicePluginContext,
  type MockServicePluginContext,
} from "@brains/plugins/test";
import { createTestEntity } from "@brains/entity-service/test";
import { describe, test, expect, beforeEach, mock, spyOn } from "bun:test";
import { SiteContentOperations } from "../../src/lib/site-content-operations";
import type { RouteDefinitionInput } from "@brains/plugins";
import { siteBuilderRoutesContract } from "@brains/site-composition";

const testRoutes: RouteDefinitionInput[] = [
  {
    id: "landing",
    path: "/",
    title: "Home",
    description: "Landing page",
    layout: "default",
    sections: [
      { id: "hero", template: "site-builder:hero" },
      { id: "features", template: "site-builder:features" },
    ],
    pluginId: "site-builder",
  },
  {
    id: "about",
    path: "/about",
    title: "About",
    description: "About us page",
    layout: "default",
    sections: [{ id: "main", template: "site-builder:content" }],
    pluginId: "site-builder",
  },
  {
    id: "dashboard",
    path: "/dashboard",
    title: "System Dashboard",
    description: "Monitor the system",
    layout: "default",
    sections: [{ id: "main", template: "site-builder:dashboard" }],
    pluginId: "site-builder",
  },
];

/** A context whose site builder answers with these routes. */
function contextWithRoutes(
  routes: RouteDefinitionInput[],
): MockServicePluginContext {
  const context = createMockServicePluginContext();
  context.messaging.answer(siteBuilderRoutesContract, async () => routes);
  return context;
}

function mockSuccessfulGeneration(
  context: MockServicePluginContext,
  batchId = "batch-123",
): void {
  spyOn(context.content, "generate").mockImplementation(
    mock(async (request) => {
      const dryRun = request.dryRun ?? false;
      return {
        items: request.targets.map((target, index) => {
          const base = {
            destination: {
              ...target.destination,
              idPath: [...target.destination.idPath] satisfies [
                string,
                ...string[],
              ],
              entityId: `stored-${index}`,
            },
            templateName: target.templateName,
          };
          return dryRun
            ? { ...base, status: "planned" as const }
            : {
                ...base,
                status: "queued" as const,
                jobId: `${batchId}-${index}`,
              };
        }),
        totalTargets: request.targets.length,
        plannedTargets: request.targets.length,
        queuedTargets: dryRun ? 0 : request.targets.length,
        skippedTargets: 0,
        ...(!dryRun && request.targets.length > 0 && { batchId }),
      };
    }),
  );
}

describe("SiteContentOperations", () => {
  let context: MockServicePluginContext;
  let operations: SiteContentOperations;

  beforeEach(() => {
    context = contextWithRoutes(testRoutes);
    operations = new SiteContentOperations(siteContentDepsOf(context));
    mockSuccessfulGeneration(context);
  });

  test("maps all route sections to structured generation targets", async () => {
    const result = await operations.generate({});

    expect(context.content.generate).toHaveBeenCalledTimes(1);
    const request = context.content.generate.mock.calls[0]?.[0];
    expect(request?.targets).toHaveLength(4);
    expect(request?.targets[0]).toEqual({
      templateName: "site-builder:hero",
      context: {
        data: {
          routeId: "landing",
          sectionId: "hero",
          routeTitle: "Home",
          routeDescription: "Landing page",
        },
      },
      destination: {
        entityType: "site-content",
        idPath: ["landing", "hero"],
        metadata: {},
      },
    });
    expect(result).toEqual({
      jobs: [
        { jobId: "batch-123-0", routeId: "landing", sectionId: "hero" },
        {
          jobId: "batch-123-1",
          routeId: "landing",
          sectionId: "features",
        },
        { jobId: "batch-123-2", routeId: "about", sectionId: "main" },
        { jobId: "batch-123-3", routeId: "dashboard", sectionId: "main" },
      ],
      // A run that queues work plans none of its own.
      planned: [],
      totalSections: 4,
      queuedSections: 4,
      batchId: "batch-123",
    });
  });

  test("passes a public style guide's voice to every section", async () => {
    spyOn(context.entityService, "getEntity").mockResolvedValue(
      createTestEntity("style-guide", {
        id: "style-guide",
        content: "---\nname: Voice\nvoice:\n  summary: Plain and exact\n---\n",
        metadata: {},
        visibility: "public",
      }),
    );

    await operations.generate({});

    const targets = context.content.generate.mock.calls[0]?.[0].targets ?? [];
    expect(targets).toHaveLength(4);
    for (const target of targets) {
      expect(target.context?.styleGuide?.voice).toContain("Plain and exact");
    }
  });

  test("keeps a non-public style guide out of public site copy", async () => {
    spyOn(context.entityService, "getEntity").mockResolvedValue(
      createTestEntity("style-guide", {
        id: "style-guide",
        content: "---\nname: Voice\nvoice:\n  summary: Private voice\n---\n",
        metadata: {},
        visibility: "restricted",
      }),
    );

    await operations.generate({});

    const targets = context.content.generate.mock.calls[0]?.[0].targets ?? [];
    for (const target of targets) {
      expect(target.context?.styleGuide).toBeUndefined();
    }
  });

  test("passes the tool context through so the runtime owns caller attribution", async () => {
    const toolContext = {
      interfaceType: "mcp",
      actor: { kind: "external", externalActorId: "ext_test" } as const,
      userPermissionLevel: "trusted" as const,
    };

    await operations.generate({ routeId: "about" }, toolContext);

    expect(context.content.generate.mock.calls[0]?.[0].toolContext).toBe(
      toolContext,
    );
  });

  test("filters by route", async () => {
    const result = await operations.generate({ routeId: "landing" });
    const targets = context.content.generate.mock.calls[0]?.[0].targets;

    expect(targets?.map((target) => target.destination.idPath)).toEqual([
      ["landing", "hero"],
      ["landing", "features"],
    ]);
    expect(result.totalSections).toBe(2);
  });

  test("filters by section within a route", async () => {
    const result = await operations.generate({
      routeId: "landing",
      sectionId: "hero",
    });
    const targets = context.content.generate.mock.calls[0]?.[0].targets;

    expect(targets?.map((target) => target.destination.idPath)).toEqual([
      ["landing", "hero"],
    ]);
    expect(result.jobs).toEqual([
      { jobId: "batch-123-0", routeId: "landing", sectionId: "hero" },
    ]);
  });

  test("passes force to generic generation", async () => {
    await operations.generate({ routeId: "landing", force: true });

    expect(context.content.generate.mock.calls[0]?.[0].force).toBe(true);
  });

  test("uses exact generic planning counts for dry runs", async () => {
    context.content.generate.mockResolvedValueOnce({
      items: [],
      totalTargets: 4,
      plannedTargets: 3,
      queuedTargets: 0,
      skippedTargets: 1,
    });

    const result = await operations.generate({ dryRun: true });

    expect(context.content.generate.mock.calls[0]?.[0].dryRun).toBe(true);
    expect(result).toMatchObject({
      jobs: [],
      totalSections: 3,
      queuedSections: 0,
      batchId: "",
    });
  });

  test("names the sections a dry run would generate", async () => {
    const result = await operations.generate({ dryRun: true });

    expect(result.planned).toEqual([
      { routeId: "landing", sectionId: "hero" },
      { routeId: "landing", sectionId: "features" },
      { routeId: "about", sectionId: "main" },
      { routeId: "dashboard", sectionId: "main" },
    ]);
  });

  test("returns no invented batch reference when nothing is eligible", async () => {
    context.content.generate.mockResolvedValueOnce({
      items: [],
      totalTargets: 4,
      plannedTargets: 0,
      queuedTargets: 0,
      skippedTargets: 4,
    });

    expect(await operations.generate({})).toEqual({
      jobs: [],
      planned: [],
      totalSections: 0,
      queuedSections: 0,
      batchId: "",
    });
  });

  test("skips static and untemplated sections before generation", async () => {
    context = contextWithRoutes([
      {
        id: "mixed",
        path: "/mixed",
        layout: "default",
        sections: [
          {
            id: "static",
            template: "site-builder:content",
            content: "Static copy",
          },
          { id: "untemplated", template: "" },
          { id: "dynamic", template: "site-builder:content" },
        ],
        pluginId: "site-builder",
      },
    ]);
    operations = new SiteContentOperations(siteContentDepsOf(context));
    mockSuccessfulGeneration(context);

    await operations.generate({});

    expect(context.content.generate.mock.calls[0]?.[0].targets).toHaveLength(1);
    expect(
      context.content.generate.mock.calls[0]?.[0].targets[0]?.destination
        .idPath,
    ).toEqual(["mixed", "dynamic"]);
  });

  test("throws when the selected route does not exist", async () => {
    await expect(operations.generate({ routeId: "missing" })).rejects.toThrow(
      "Route not found: missing",
    );
  });

  test("throws when site-builder route discovery is unavailable", async () => {
    context = createMockServicePluginContext();
    operations = new SiteContentOperations(siteContentDepsOf(context));

    await expect(operations.generate({})).rejects.toThrow(
      "Failed to fetch routes from site-builder",
    );
  });
});
