import { describe, expect, test } from "bun:test";
import {
  entityStartersRequestSchema,
  type EntityStarter,
} from "@brains/contracts";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createEditorRoutes } from "../src/editor-routes";
import type { StudioContext } from "../src/studio-context";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { studioContextOn } from "./studio-plugins";

class FormAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Starter fixture",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({ title: z.string(), target: z.string() }),
    });
  }
  fromMarkdown(content: string): Partial<BaseEntity> {
    return { content };
  }
}

const contact: EntityStarter = {
  id: "contact",
  label: "Contact form — messages to you",
  description: "A name, an email and a message.",
  fields: { title: "Get in touch", target: "contact-request" },
};
const quiz: EntityStarter = {
  id: "quiz",
  label: "Quiz — scored questions with results",
  description: "Two scored questions.",
  fields: { title: "Quick quiz", target: "quiz-result" },
};

/** Studio's routes, each package answering the starters it offers for a
 * type: per type, one answer per package. */
async function studio(answers: Record<string, EntityStarter[][]>): Promise<{
  get: (path: string) => Promise<unknown>;
  asked: unknown[];
}> {
  const shell = createMockShell();
  for (const type of ["form", "memo"])
    shell
      .getEntityRegistry()
      .registerEntityType(type, baseEntitySchema, new FormAdapter(type));
  const base = await studioContextOn(shell);
  const asked: unknown[] = [];
  const context: StudioContext = {
    ...base,
    messaging: {
      request: base.messaging.request,
      gather: async (contract, payload) => {
        if (contract.name !== "entities:starters")
          return { status: "unavailable" };
        asked.push(payload);
        const { entityType } = entityStartersRequestSchema.parse(payload);
        const offered = answers[entityType] ?? [];
        return offered.length === 0
          ? { status: "unavailable" }
          : {
              status: "answered",
              answers: offered.map((answer) => contract.response.parse(answer)),
              failures: [],
            };
      },
    },
  };
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => context,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
    resolveAuthPrincipal: async () => ({
      userId: "user",
      personId: "person",
      displayName: "Writer",
      role: "trusted",
      status: "active",
      permissionLevel: "trusted",
      isAnchor: false,
    }),
  });
  return {
    asked,
    get: async (path): Promise<unknown> => {
      const route = routes.find(
        (candidate) =>
          candidate.path === `/studio/api/${path.split("?")[0]}` &&
          candidate.method === "GET",
      );
      if (!route) throw new Error(`No route ${path}`);
      const response = await route.handler(
        new Request(`https://example.com/studio/api/${path}`),
      );
      return response.json();
    },
  };
}

const typesSchema = z.object({
  types: z.array(
    z.looseObject({
      entityType: z.string(),
      starters: z.array(z.unknown()).optional(),
    }),
  ),
});

async function startersOf(
  answers: Record<string, EntityStarter[][]>,
): Promise<Record<string, unknown>> {
  const { types } = typesSchema.parse(
    await (await studio(answers)).get("types"),
  );
  return Object.fromEntries(
    types.map((type) => [type.entityType, type.starters]),
  );
}

// Studio learns every type's starters with its types, so the Library's New
// and the palette offer the same ones.
describe("a type's starters", () => {
  test("are what every installed package offers for a new entry of the type", async () => {
    const { asked, get } = await studio({ form: [[contact], [quiz]] });
    const { types } = typesSchema.parse(await get("types"));
    expect(asked).toEqual([{ entityType: "form" }, { entityType: "memo" }]);
    expect(types.find((type) => type.entityType === "form")).toMatchObject({
      starters: [contact, quiz],
    });
  });

  test("keep the first of two under one id", async () => {
    expect(
      await startersOf({
        form: [[contact], [{ ...contact, label: "Another contact form" }]],
      }),
    ).toMatchObject({ form: [contact] });
  });

  test("are none for a type no package offers one for", async () => {
    expect(await startersOf({ form: [[]] })).toEqual({
      form: undefined,
      memo: undefined,
    });
  });

  test("stay out of a type's schema, which the editor reads its fields from", async () => {
    const { get } = await studio({ form: [[contact]] });
    expect(await get("schema?type=form")).not.toHaveProperty("starters");
  });
});
