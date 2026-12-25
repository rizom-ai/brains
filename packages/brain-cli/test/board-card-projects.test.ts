import { afterEach, describe, expect, spyOn, test } from "bun:test";
import blogPackage from "@brains/blog";
import conversationMemoryPackage from "@brains/conversation-memory";
import linkPackage from "@brains/link";
import notePackage from "@brains/note";
import type { Tool, ToolContext } from "@brains/plugins";
import { registerAll } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import type { EntityGrouping, EntityRegistry } from "@brains/entity-service";
import { createActionBoardPlugins } from "./helpers/action-board-plugins";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";
import { declaredType } from "./helpers/declared-type";

/**
 * A card tracked on the Board from an entry in a project joins that project,
 * on the brain's own entity store and over the types as it installs them.
 */

const projects: EntityGrouping = {
  key: "projects",
  field: "projects",
  label: "Projects",
  types: ["action-item", "note", "post", "decision", "link"],
  multiple: true,
};

const admin: ToolContext = {
  interfaceType: "discord",
  actor: { kind: "user", userId: "u-ada" },
  displayName: "Ada Lovelace",
  userPermissionLevel: "admin",
  conversationId: "discord:1",
  channelId: "1",
  channelName: "executive-room",
};

const FIELDS = {
  note: "title: Budget",
  post: "title: Budget\nstatus: draft\nexcerpt: What it costs\nauthor: Ada Lovelace",
  decision:
    "conversationId: conv-1\nchannelId: events\ninterfaceType: discord\nstatus: active",
  link: "title: Budget\nstatus: draft\nurl: https://budget.example\ncapturedAt: '2026-03-02T00:00:00.000Z'\nsource:\n  ref: 'manual:budget'\n  label: Manual",
};

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

/** The types as the canonical brain installs them, each open to projects. */
function registerTypes(registry: EntityRegistry): void {
  const note = declaredType(notePackage, "@brains/note", "note");
  registry.registerEntityType("note", note.schema, note.adapter);
  const post = declaredType(blogPackage, "@brains/blog", "blog");
  registry.registerEntityType("post", post.schema, post.adapter);
  const link = declaredType(linkPackage, "@brains/link", "link");
  registry.registerEntityType("link", link.schema, link.adapter);
  registry.registerGrouping(projects);
}

async function brain(): Promise<{ opened: DeclaredEntityStore; act: Tool }> {
  const opened = await declaredEntityStore(
    conversationMemoryPackage,
    "@brains/conversation-memory",
    "conversation-memory",
    {},
    [],
    {},
    registerTypes,
  );
  stores.push(opened);
  const { shell } = opened;
  spyOn(shell.getEntityRegistry(), "getGroupings").mockReturnValue([projects]);
  const act = (await registerAll(shell, createActionBoardPlugins()))
    .flatMap(({ tools }) => tools)
    .find(({ name }) => name === "action-board_act");
  if (!act) throw new Error("No action-board_act");
  return { opened, act };
}

/** Tracks the entry from chat, confirming when asked, and reads the card. */
async function track(
  { opened, act }: Awaited<ReturnType<typeof brain>>,
  entityType: string,
): Promise<string> {
  const ask = await act.handler(
    {
      action: "track",
      items: [
        {
          sourceId: "entries",
          entityType,
          entityId: "budget",
          title: "Check the budget",
          text: "Check the amounts",
        },
      ],
    },
    admin,
  );
  const done =
    "needsConfirmation" in ask ? await act.handler(ask.args, admin) : ask;
  expect(done).toMatchObject({ success: true });
  const cards = await opened.service.listEntities({
    entityType: "action-item",
    options: { filter: { visibilityScope: "restricted" } },
  });
  return z.tuple([z.looseObject({ content: z.string() })]).parse(cards)[0]
    .content;
}

describe("a card tracked from an entry in a project", () => {
  test.each(Object.entries(FIELDS))(
    "joins the project of a %s",
    async (entityType, fields) => {
      const made = await brain();
      await made.opened.service.createEntityFromMarkdown({
        input: {
          entityType,
          id: "budget",
          markdown: `---\n${fields}\nprojects: [Harbor]\n---\n\n# Budget\n\nThe amounts.\n`,
        },
      });

      expect(await track(made, entityType)).toMatch(
        /projects:\s*(\[Harbor\]|- Harbor)/u,
      );
    },
  );

  test("joins none when only the note's text opens with a projects block", async () => {
    const made = await brain();
    await made.opened.service.createEntity({
      entity: {
        entityType: "note",
        id: "budget",
        visibility: "restricted",
        metadata: { title: "Budget" },
        content: "---\nprojects: [Harbor]\n---\n\nAn example header.",
      },
    });

    expect(await track(made, "note")).not.toContain("projects:");
  });
});
