import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import type { App } from "@brains/app";
import { authServiceOf } from "@brains/auth-service";
import { createTestDirectory } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { createFullPresetApp } from "./helpers/full-preset-app";

/**
 * What Studio's form for a new entry asks, and what the brain says when it is
 * saved, on one whole brain: a form asks for nothing the save refuses, and a
 * refusal names the box it is about.
 */

const ORIGIN = "https://brain.test";
const brainYaml = `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core, web, chat, site]
add: [action-board, opportunity]
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
plugins:
  auth-service:
    issuer: ${ORIGIN}
  action-board:
    projectGrouping: initiatives
  directory-sync:
    autoSync: false
    initialSync: false
    seedContent: false
`;

let directory: Awaited<ReturnType<typeof createTestDirectory>>;
let app: App;
let cookie: string;

async function http(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<Response> {
  const url = new URL(path, ORIGIN);
  const route = app
    .getShell()
    .getPluginWebRoutes()
    .find(
      ({ fullPath, definition }) =>
        fullPath === url.pathname && (definition.method ?? "GET") === method,
    );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  return route.definition.handler(
    new Request(url, {
      method,
      headers: {
        Origin: ORIGIN,
        "Content-Type": "application/json",
        Cookie: cookie,
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }),
  );
}

const schemaReply = z.object({
  addressedByFields: z.literal(true).optional(),
  fields: z.array(
    z.looseObject({
      name: z.string(),
      widget: z.string(),
      default: z.unknown().optional(),
      options: z.array(z.string()).optional(),
    }),
  ),
});
const refusal = z.object({
  error: z.string(),
  issues: z.array(z.object({ path: z.array(z.string()), message: z.string() })),
});

async function form(
  entityType: string,
): Promise<
  z.output<typeof schemaReply> & { field: (name: string) => unknown }
> {
  const response = await http("GET", `/studio/api/schema?type=${entityType}`);
  const schema = schemaReply.parse(await response.json());
  return {
    ...schema,
    field: (name): unknown => {
      const found = schema.fields.find((field) => field.name === name);
      return (
        found && {
          widget: found.widget,
          default: found.default,
          options: found.options,
        }
      );
    },
  };
}

const save = (
  entityType: string,
  frontmatter: Record<string, unknown>,
  idPath?: string[],
): Promise<Response> =>
  http("POST", "/studio/api/entities", {
    entityType,
    frontmatter,
    ...(idPath && { idPath }),
  });

beforeAll(async () => {
  directory = await createTestDirectory();
  app = createFullPresetApp(directory.dir, brainYaml);
  await app.migrate();
  await app.initialize(
    { mode: "startup-check" },
    { migrationsCompleted: true },
  );
  const session = await authServiceOf(
    app.getShell().getAuthRegistry(),
  ).createAuthSession(undefined, { secure: true });
  cookie = session.cookie;
}, 60_000);

afterAll(async () => {
  await app.stop();
  await directory.cleanup();
}, 30_000);

describe("a new project", () => {
  const harbor = {
    title: "Harbor fund",
    goal: "Win it",
    grouping: "initiatives",
    value: "Harbor",
    phase: "planned",
    visibility: "shared",
  };

  it("asks for a value of the grouping the brain keeps its projects in", async () => {
    const { field, addressedByFields } = await form("project");
    expect(addressedByFields).toBe(true);
    expect(field("grouping")).toEqual({
      widget: "select",
      default: "initiatives",
      options: ["initiatives"],
    });
    expect(field("value")).toMatchObject({ widget: "string" });
  });

  it("is made once for a value, and the second is refused at its value", async () => {
    expect((await save("project", harbor)).status).toBe(201);
    const second = await save("project", { ...harbor, title: "Pier fund" });
    expect(second.status).toBe(409);
    expect(refusal.parse(await second.json())).toEqual({
      error: "A project for this value already exists.",
      issues: [
        {
          path: ["value"],
          message: "A project for this value already exists.",
        },
      ],
    });
  });

  it("offers the values its grouping allows, where it allows only some", async () => {
    const saved = await save("grouping-definitions", {
      groupings: {
        initiatives: {
          label: "Initiatives",
          multiple: true,
          values: ["Harbor", "Pier"],
        },
      },
    });
    expect(saved.status).toBe(201);
    await app.getShell().getEntityService().ensureGroupingsReady();
    expect((await form("project")).field("value")).toMatchObject({
      widget: "select",
      options: ["Harbor", "Pier"],
    });
  });
});

describe("a new opportunity", () => {
  it("asks for no readers, as it has one audience, and is stored for them", async () => {
    expect((await form("opportunity")).field("visibility")).toBeUndefined();
    const saved = await save(
      "opportunity",
      {
        title: "Harbor fund",
        kind: "grant",
        status: "watch",
        applicant: "foundation",
      },
      ["harbor-fund"],
    );
    expect(saved.status).toBe(201);
    const stored = await app.getShell().getEntityService().getEntity({
      entityType: "opportunity",
      id: "harbor-fund",
      visibilityScope: "restricted",
    });
    expect(stored?.visibility).toBe("restricted");
  });
});

describe("a new form", () => {
  it("is refused at its file name where the name is no address", async () => {
    const contact = {
      title: "Contact",
      target: "contact",
      visibility: "public",
      steps: [
        {
          id: "you",
          title: "About you",
          fields: [{ kind: "text", id: "name", label: "Your name" }],
        },
      ],
    };
    const refused = await save("form", contact, ["Contact us"]);
    expect(refused.status).toBe(400);
    expect(refusal.parse(await refused.json()).issues).toEqual([
      {
        path: ["segment"],
        message:
          "Name the form with lowercase letters, numbers and hyphens, starting with a letter.",
      },
    ]);
    expect((await save("form", contact, ["contact-us"])).status).toBe(201);
  });
});
