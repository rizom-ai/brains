import { expect, it } from "bun:test";
import commentsPackage from "@brains/comments";
import {
  commentActContract,
  commentProposeContract,
  type AuthPrincipal,
} from "@brains/contracts";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  instantiatePluginPackageDefinition,
  type BaseEntity,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { createEditorRoutes } from "../src/editor-routes";
import { studioContextOn } from "./studio-plugins";

class NoteAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "note",
      purpose: "An entry to comment on",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({ title: z.string() }),
    });
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown };
  }
}

const listed = z.object({ entities: z.array(z.object({ id: z.string() })) });

it("lists a comment suggested to some people to admins only, until one of them accepts it", async () => {
  const harness = createPluginHarness();
  for (const plugin of instantiatePluginPackageDefinition(
    commentsPackage,
    {},
    { name: "@brains/comments", version: "0.0.0" },
    { pluginId: "comments" },
  )) {
    await harness.installPlugin(plugin);
  }
  await harness.finalizeRegistration();
  const shell = harness.getMockShell();
  shell
    .getEntityRegistry()
    .registerEntityType("note", baseEntitySchema, new NoteAdapter());
  shell.addEntities([
    {
      id: "lantern-night",
      entityType: "note",
      content:
        "---\ntitle: Lantern night\n---\n\nThe lanterns go out at eleven.\n",
      metadata: { title: "Lantern night" },
      visibility: "shared",
      contentHash: "lantern-night-hash",
      created: "2026-12-24T12:00:00.000Z",
      updated: "2026-12-24T12:00:00.000Z",
    },
  ]);
  const { messaging } = harness.getServiceContext("comments");
  expect(
    await messaging.request(commentProposeContract, {
      entityType: "note",
      entityId: "lantern-night",
      quote: "The lanterns go out at eleven",
      remarks: [
        {
          by: "user-tomas",
          name: "Tomas Lund",
          at: "2026-12-24T13:40:00.000Z",
          text: "Is eleven right?",
        },
      ],
      conversationId: "room-board",
      audience: ["user-tomas"],
      key: "room-board:12",
    }),
  ).toEqual({ status: "answered", data: { outcome: "proposed" } });

  const context = await studioContextOn(shell);
  const list = async (
    level: AuthPrincipal["permissionLevel"],
  ): Promise<string[]> => {
    const route = createEditorRoutes({
      routePath: "/studio",
      getContext: () => context,
      getEntityDisplay: () => undefined,
      workspaceRegistry: new StudioWorkspaceRegistry(),
      resolveAuthPrincipal: async () => ({
        userId: "user-noor",
        personId: "person-noor",
        displayName: "Noor Reed",
        role: level,
        status: "active",
        permissionLevel: level,
        isAnchor: false,
      }),
    }).find(
      ({ path, method }) => path === "/studio/api/entities" && method === "GET",
    );
    if (!route) throw new Error("Studio lists no entities");
    const response = await route.handler(
      new Request("https://example.com/studio/api/entities?type=comment"),
    );
    expect(response.status).toBe(200);
    return listed.parse(await response.json()).entities.map(({ id }) => id);
  };

  expect(await list("trusted")).toEqual([]);
  const [threadId = ""] = await list("admin");
  expect(threadId).toStartWith("note:lantern-night:");

  await messaging.request(commentActContract, {
    action: { act: "accept", threadId },
    person: {
      userId: "user-tomas",
      displayName: "Tomas Lund",
      permissionLevel: "trusted",
    },
  });
  expect(await list("trusted")).toEqual([threadId]);
});
