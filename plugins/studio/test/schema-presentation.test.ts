import type { AuthPrincipal } from "@brains/contracts";
import { describe, expect, it } from "bun:test";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { entityDisplayTitle } from "../src/entity-display-title";
import { studioActivityDescriber } from "../src/overview-workspace";
import { createEditorRoutes } from "../src/editor-routes";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "../src/studio-context";
import { studioContextOn } from "./studio-plugins";

const frontmatterSchema = z.object({
  title: z.string().optional(),
  checksum: z.string().optional().meta({ studioWidget: "hidden" }),
  intro: z.string().meta({ translatable: true }).optional(),
});

/** A type whose title is its body heading, as action items are. */
class HeadingAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "card",
      purpose: "Studio presentation fixtures",
      schema: baseEntitySchema,
      frontmatterSchema,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { entityType: "card", content: markdown, metadata: {} };
  }

  public displayTitle(entity: BaseEntity): string | undefined {
    return entity.content.match(/^#\s+(.+)$/m)?.[1];
  }
}

const trusted: AuthPrincipal = {
  userId: "usr_trusted",
  personId: "person_trusted",
  displayName: "A trusted member",
  role: "trusted",
  status: "active",
  permissionLevel: "trusted",
  isAnchor: false,
};

async function studio(): Promise<{
  context: StudioContext;
  schemaRoute: ReturnType<typeof createEditorRoutes>[number];
}> {
  const shell = createMockShell();
  const registry = shell.getEntityRegistry();
  registry.registerEntityType("card", baseEntitySchema, new HeadingAdapter());
  registry.getEffectiveFrontmatterSchema = (
    entityType,
  ): typeof frontmatterSchema | undefined =>
    entityType === "card" ? frontmatterSchema : undefined;
  const context = await studioContextOn(shell);
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => context,
    resolveAuthPrincipal: async () => trusted,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
  });
  const schemaRoute = routes.find(
    (route) => route.path === "/studio/api/schema" && route.method === "GET",
  );
  if (!schemaRoute) throw new Error("Missing GET /studio/api/schema");
  return { context, schemaRoute };
}

describe("how Studio presents an entity", () => {
  it("leaves out fields the schema hides", async () => {
    const { schemaRoute } = await studio();
    const response = await schemaRoute.handler(
      new Request("https://brain.test/studio/api/schema?type=card"),
    );
    const body = z
      .object({ fields: z.array(z.object({ name: z.string() })) })
      .parse(await response.json());

    expect(body.fields.map((field) => field.name)).toContain("title");
    expect(body.fields.map((field) => field.name)).not.toContain("checksum");
  });

  it("marks each text a language version translates", async () => {
    const { schemaRoute } = await studio();
    const response = await schemaRoute.handler(
      new Request("https://brain.test/studio/api/schema?type=card"),
    );
    const body = z
      .object({
        fields: z.array(
          z.object({ name: z.string(), translatable: z.boolean().optional() }),
        ),
      })
      .parse(await response.json());
    expect(
      body.fields.filter((field) => field.translatable).map(({ name }) => name),
    ).toEqual(["intro"]);
    expect(body).not.toHaveProperty("translations");
  });

  it("names an entity by its adapter's display title", async () => {
    const { context } = await studio();
    expect(
      entityDisplayTitle(context, {
        id: "order-name-badges-k3f9a2",
        entityType: "card",
        content: "# Rent tables\n\nFor the spring gathering.\n",
        contentHash: "hash",
        metadata: {},
        visibility: "shared",
        created: "2026-10-21T00:00:00.000Z",
        updated: "2026-10-21T00:00:00.000Z",
      }),
    ).toBe("Rent tables");
  });

  it("names an activity entry the way the palette and editor do", async () => {
    const { context } = await studio();
    const describe = studioActivityDescriber(context, () => undefined);
    const card = {
      id: "order-name-badges-k3f9a2",
      entityType: "card",
      content: "# Rent tables\n\nFor the spring gathering.\n",
      contentHash: "hash",
      metadata: {},
      visibility: "shared" as const,
      created: "2026-10-21T00:00:00.000Z",
      updated: "2026-10-21T00:00:00.000Z",
    };
    // The event carries the entry (the prior one for a delete) without a
    // title in its metadata; the feed still names it, not by its id.
    expect((await describe("card", card, card.id)).title).toBe("Rent tables");
  });
});
