import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";

/**
 * A public note the brain could not write stays out of everyone's reading
 * when somebody writes in it. The editor is told, also for a note it opens as
 * one document, whose status is no field of its form.
 */

const header = z.object({
  title: z.string().optional(),
  status: z.enum(["generating", "failed"]).optional(),
});

class NoteAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "note",
      purpose: "A note.",
      schema: baseEntitySchema,
      frontmatterSchema: header,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return {
      entityType: "note",
      content: markdown,
      metadata: parseMarkdown(markdown).frontmatter,
    };
  }
}

async function opened(
  note: Pick<BaseEntity, "content" | "visibility">,
): Promise<Record<string, unknown>> {
  const shell = createMockShell({ domain: "yeehaa.io" });
  const registry = shell.getEntityRegistry();
  registry.registerEntityType("note", baseEntitySchema, new NoteAdapter());
  registry.getEffectiveFrontmatterSchema = (): typeof header => header;
  await shell.getEntityService().createEntity({
    entity: {
      ...note,
      id: "harvest",
      entityType: "note",
      metadata: parseMarkdown(note.content).frontmatter,
      created: "2026-07-01T00:00:00.000Z",
      updated: "2026-07-01T00:00:00.000Z",
    },
  });
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-held-"),
  });
  await auth.register(shell);
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const plugin = studioPlugin();
  await plugin.register(shell);
  const route = plugin
    .getWebRoutes()
    .find(
      ({ path, method }) =>
        path === "/studio/api/entities" && (method ?? "GET") === "GET",
    );
  if (!route) throw new Error("No route");
  const response = await route.handler(
    new Request("https://yeehaa.io/studio/api/entities?type=note&id=harvest", {
      headers: { Cookie: cookie },
    }),
  );
  return z
    .object({ entity: z.record(z.string(), z.unknown()) })
    .parse(await response.json()).entity;
}

const failed = "---\ntitle: Harvest\nstatus: failed\n---\n";

describe("a note somebody wrote in after the brain failed to", () => {
  it("is told to be held back while it is public", async () => {
    expect(
      await opened({
        content: `${failed}The apples are in.`,
        visibility: "public",
      }),
    ).toMatchObject({ heldFromPublic: true });
  });

  it.each([
    ["holds nothing yet", failed, "public"],
    ["is not public", `${failed}The apples are in.`, "shared"],
    [
      "is like any other",
      "---\ntitle: Harvest\n---\nThe apples are in.",
      "public",
    ],
  ] as const)("is not when it %s", async (_, content, visibility) => {
    expect(await opened({ content, visibility })).not.toHaveProperty(
      "heldFromPublic",
    );
  });
});
