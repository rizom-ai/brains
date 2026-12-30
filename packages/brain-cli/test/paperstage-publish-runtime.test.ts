import { afterEach, describe, expect, test } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import paperstagePackage from "@brains/paperstage";
import {
  PASTE_FORM,
  idOf,
  pastedPaperstageTarget,
  removeExpired,
} from "@brains/paperstage-intake";
import {
  createEditorRoutes,
  StudioWorkspaceRegistry,
  studioContextOn,
} from "@brains/studio/test";
import { z } from "@brains/utils/zod";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * A pasted talk nobody claimed goes after its time. Its owner publishes it in
 * Studio, by the editor's own save, and it stays: a talk in the gallery is
 * not the visitor's to forget any more.
 */

const DAY = 86_400_000;
const MADE = Date.parse("2026-12-01T10:00:00.000Z");
const ID = idOf("a".repeat(64)) ?? "";
const signal = new AbortController().signal;

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

const entrySchema = z.object({
  entity: z.object({
    contentHash: z.string(),
    body: z.string(),
    frontmatter: z.record(z.string(), z.unknown()),
  }),
});
type Entry = z.output<typeof entrySchema>["entity"];

interface Studio {
  store: DeclaredEntityStore;
  /** The talk as Studio's editor opens it. */
  open(): Promise<Entry>;
  /** What the editor sends when its owner changes these fields and saves. */
  save(entry: Entry, fields: Record<string, unknown>): Promise<Response>;
}

/** A pasted talk on the brain's own store, with Studio's editor over it. */
async function studio(): Promise<Studio> {
  const store = await declaredEntityStore(
    paperstagePackage,
    "@brains/paperstage",
    "paperstage",
  );
  stores.push(store);
  const { content, metadata } = pastedPaperstageTarget.record({
    form: formDefinitionSchema.parse(PASTE_FORM.definition),
    answers: { markdown: "# How a brain works\n\n## Files\n" },
    receivedAt: MADE,
    notify: false,
    results: [],
    scores: [],
    readings: [],
  });
  await store.service.createEntity({
    entity: {
      id: ID,
      entityType: "paperstage",
      content,
      metadata,
      visibility: "restricted",
    },
  });
  const context = await studioContextOn(store.shell);
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => context,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
    resolveAuthPrincipal: async () => ({
      userId: "admin",
      personId: "admin",
      displayName: "Admin",
      role: "admin",
      permissionLevel: "admin",
      status: "active",
      isAnchor: true,
    }),
  });
  const route = async (request: Request): Promise<Response> => {
    const found = routes.find(
      ({ method, path }) =>
        method === request.method && path === "/studio/api/entities",
    );
    if (!found) throw new Error("No such route");
    return found.handler(request);
  };
  return {
    store,
    open: async () =>
      entrySchema.parse(
        await (
          await route(
            new Request(
              `https://studio.test/studio/api/entities?type=paperstage&id=${ID}`,
            ),
          )
        ).json(),
      ).entity,
    save: (entry, fields) =>
      route(
        new Request("https://studio.test/studio/api/entities", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://studio.test",
          },
          body: JSON.stringify({
            entityType: "paperstage",
            id: ID,
            frontmatter: { ...entry.frontmatter, ...fields },
            body: entry.body,
            baseContentHash: entry.contentHash,
          }),
        }),
      ),
  };
}

const maintained = async (s: Studio, days: number): Promise<number> =>
  removeExpired(
    { entityReads: s.store.service, entityWrites: s.store.service },
    signal,
    MADE + days * DAY,
  );

describe("a pasted talk published in Studio", () => {
  test("goes when its time runs out, as long as it is not", async () => {
    const s = await studio();
    expect(await maintained(s, 29)).toBe(0);
    expect(await maintained(s, 31)).toBe(1);
    expect(await s.store.stored("paperstage", ID)).toBeNull();
  });

  test("stays when its time runs out, and says nothing of an end any more", async () => {
    const s = await studio();
    const saved = await s.save(await s.open(), {
      status: "published",
      visibility: "public",
    });
    expect(saved.status).toBe(200);
    expect(await maintained(s, 31)).toBe(0);
    const { frontmatter } = await s.open();
    expect(frontmatter["status"]).toBe("published");
    expect(frontmatter["expiresAt"]).toBeUndefined();
  });

  test("stays when it is taken back to a draft after its time", async () => {
    const s = await studio();
    await s.save(await s.open(), { status: "published", visibility: "public" });
    const back = await s.save(await s.open(), {
      status: "draft",
      visibility: "restricted",
    });
    expect(back.status).toBe(200);
    expect(await maintained(s, 31)).toBe(0);
    expect((await s.open()).frontmatter["status"]).toBe("draft");
  });
});
