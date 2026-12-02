import { describe, expect, test } from "bun:test";
import type { EntityStarter } from "@brains/contracts";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createEditorRoutes } from "../src/editor-routes";
import type { StudioContext } from "../src/studio-context";
import { StudioWorkspaceRegistry } from "../src/workspace-registry";
import { studioContextOn } from "./studio-plugins";

class FormAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "form",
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

/** The schema route, each package answering the starters it offers. */
async function schemaFor(
  type: string,
  answers: EntityStarter[][],
): Promise<{ body: unknown; asked: unknown[] }> {
  const shell = createMockShell();
  shell
    .getEntityRegistry()
    .registerEntityType("form", baseEntitySchema, new FormAdapter());
  const base = await studioContextOn(shell);
  const asked: unknown[] = [];
  const context: StudioContext = {
    ...base,
    messaging: {
      request: base.messaging.request,
      gather: async (contract, payload) => {
        asked.push({ channel: contract.name, payload });
        return answers.length === 0
          ? { status: "unavailable" }
          : {
              status: "answered",
              answers: answers.map((answer) => contract.response.parse(answer)),
              failures: [],
            };
      },
    },
  };
  const route = createEditorRoutes({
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
  }).find(
    (candidate) =>
      candidate.path === "/studio/api/schema" && candidate.method === "GET",
  );
  if (!route) throw new Error("No schema route");
  const response = await route.handler(
    new Request(`https://example.com/studio/api/schema?type=${type}`),
  );
  return { body: await response.json(), asked };
}

describe("a type's starters in its schema", () => {
  test("lists what every installed package offers for a new entry of the type", async () => {
    const { body, asked } = await schemaFor("form", [[contact], [quiz]]);
    expect(asked).toEqual([
      { channel: "entities:starters", payload: { entityType: "form" } },
    ]);
    expect(body).toMatchObject({
      entityType: "form",
      starters: [contact, quiz],
    });
  });

  test("keeps the first of two starters under one id", async () => {
    const { body } = await schemaFor("form", [
      [contact],
      [{ ...contact, label: "Another contact form" }],
    ]);
    expect(body).toMatchObject({ starters: [contact] });
  });

  test("has none when no package offers one", async () => {
    expect((await schemaFor("form", [])).body).not.toHaveProperty("starters");
    expect((await schemaFor("form", [[]])).body).not.toHaveProperty("starters");
  });
});
