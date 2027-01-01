import { describe, expect, it } from "bun:test";
import { baseEntitySchema } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  apiRequest,
  createEditorTestShell,
  createSessionCookie,
  findRoute,
  registerPlugin,
  TestAdapter,
} from "./editor-api-fixture";

/**
 * What the Library's New offers and what its form opens with: a type whose
 * form cannot make an entry is not offered, and the writing starts from the
 * body the type states for a new record.
 */

const typesReply = z.object({
  types: z.array(
    z.object({
      entityType: z.string(),
      capabilities: z.object({ canCreate: z.boolean() }),
      createdElsewhere: z.literal(true).optional(),
    }),
  ),
});
const schemaReply = z.object({ bodyTemplate: z.string().optional() });

class ScaffoldedAdapter extends TestAdapter {
  public override getBodyTemplate(): string {
    return "## What happened\n\n## What we learned\n";
  }
}

async function studio(): Promise<(path: string) => Promise<unknown>> {
  const shell = createEditorTestShell();
  const registry = shell.getEntityRegistry();
  const schemaOf = registry.getEffectiveFrontmatterSchema;
  const retrospective = z.object({ title: z.string() });
  registry.registerEntityType(
    "retrospective",
    baseEntitySchema,
    new ScaffoldedAdapter({
      entityType: "retrospective",
      frontmatterSchema: retrospective,
      isSingleton: false,
      hasBody: true,
    }),
  );
  registry.getEffectiveFrontmatterSchema = (
    type: string,
  ): z.ZodObject<z.ZodRawShape> | undefined =>
    type === "retrospective" ? retrospective : schemaOf(type);
  const cookie = await createSessionCookie(shell);
  const plugin = await registerPlugin(shell);
  return async (path): Promise<unknown> => {
    const response = await findRoute(
      plugin,
      `/studio/api/${path.replace(/\?.*$/, "")}`,
    ).handler(apiRequest(`/studio/api/${path}`, { cookie }));
    return response.json();
  };
}

describe("what New offers", () => {
  it("leaves out a type that cannot do without a fact the form only shows", async () => {
    const { types } = typesReply.parse(await (await studio())("types"));
    const madeElsewhere = (entityType: string): unknown =>
      types.find((type) => type.entityType === entityType)?.createdElsewhere;

    // An endpoint the brain reads from the other party, shown read-only.
    expect(madeElsewhere("contact")).toBe(true);
    // They may be created, on a page of their own or by the brain.
    expect(
      types.find((type) => type.entityType === "contact")?.capabilities
        .canCreate,
    ).toBe(true);
    // Facts it can do without leave a type the form can make.
    expect(madeElsewhere("opportunity")).toBeUndefined();
    expect(madeElsewhere("post")).toBeUndefined();
    expect(madeElsewhere("note")).toBeUndefined();
  });

  it("opens with the body the type starts a new record from", async () => {
    const read = await studio();
    expect(
      schemaReply.parse(await read("schema?type=retrospective")).bodyTemplate,
    ).toBe("## What happened\n\n## What we learned\n");
    expect(
      schemaReply.parse(await read("schema?type=post")).bodyTemplate,
    ).toBeUndefined();
  });
});
