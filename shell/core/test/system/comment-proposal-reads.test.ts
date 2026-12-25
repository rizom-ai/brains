import { expect, it } from "bun:test";
import commentsPackage from "@brains/comments";
import { commentActContract, commentProposeContract } from "@brains/contracts";
import { baseEntitySchema } from "@brains/entity-service";
import {
  BaseEntityAdapter,
  instantiatePluginPackageDefinition,
  type BaseEntity,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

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

const REMARK = "Is eleven right? The last ferry leaves at 22:40.";

it("gives a comment suggested to some people to nobody else on the team, by any read tool", async () => {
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
          text: REMARK,
        },
      ],
      conversationId: "room-board",
      audience: ["user-tomas"],
      key: "room-board:12",
    }),
  ).toEqual({ status: "answered", data: { outcome: "proposed" } });
  const [thread] = await shell.getEntityService().listEntities({
    entityType: "comment",
    options: { filter: { visibilityScope: "restricted" } },
  });
  const threadId = thread?.id ?? "";

  const tools = createSystemTools(
    createMockSystemServices({
      entityService: shell.getEntityService(),
      entityRegistry: shell.getEntityRegistry(),
    }),
  );
  const answers = (level: UserPermissionLevel): Promise<boolean[]> =>
    Promise.all(
      [
        // Its refusal repeats the id, so what counts is what was said.
        {
          name: "system_get",
          input: { entityType: "comment", id: threadId },
          shows: REMARK,
        },
        {
          name: "system_list",
          input: { entityType: "comment" },
          shows: threadId,
        },
        {
          name: "system_search",
          input: {
            query: "eleven",
            scope: { kind: "type", entityType: "comment" },
          },
          shows: REMARK,
        },
      ].map(async ({ name, input, shows }) => {
        const tool = tools.find((one) => one.name === name);
        if (!tool) throw new Error(`No ${name}`);
        const answer = await tool.handler(input, {
          interfaceType: "test",
          actor: { kind: "user", userId: "user-noor" },
          userPermissionLevel: level,
        });
        return JSON.stringify(answer).includes(shows);
      }),
    );

  expect(await answers("trusted")).toEqual([false, false, false]);
  expect(await answers("admin")).toEqual([true, true, true]);

  await messaging.request(commentActContract, {
    action: { act: "accept", threadId },
    person: {
      userId: "user-tomas",
      displayName: "Tomas Lund",
      permissionLevel: "trusted",
    },
  });
  expect(await answers("trusted")).toEqual([true, true, true]);
});
