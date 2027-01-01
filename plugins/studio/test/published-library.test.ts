import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { stageDocumentEntity } from "@brains/document";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";

const navigation = z.object({
  types: z.array(z.unknown()),
  workspaces: z.array(z.looseObject({ id: z.string() })),
});
const pdf = Buffer.from("%PDF-1.4\npublished contents\n%%EOF");

describe("Studio published shelves for Public readers", () => {
  let dir: string;
  let service: EntityService;
  let studio: StudioPlugin;
  let backend: ReturnType<typeof authServicePlugin>;
  let guest: string;
  let trusted: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-published-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note", { hasBody: true }),
    );
    registry.registerEntityType(
      "document",
      baseEntitySchema,
      createTestEntityAdapter("document"),
      { binaryStorage: "asset", embeddable: false, fullTextSearchable: false },
    );
    registry.registerEntityType(
      "summary",
      baseEntitySchema,
      Object.assign(createTestEntityAdapter("summary", { hasBody: true }), {
        reader: { exclude: "Distilled from private conversations." },
      }),
    );
    registry.registerEntityType(
      "prompt",
      baseEntitySchema,
      createTestEntityAdapter("prompt", { hasBody: true }),
      { classification: "system" },
    );
    const dbConfig = { url: `file:${dir}/entities.db` };
    await migrateEntities(dbConfig, logger);
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    const shell = createMockShell({
      domain: "brain.test",
      entityService: service,
    });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const session = async (role: "trusted" | "public"): Promise<string> => {
      const account = await auth.createUser({
        displayName: role,
        role,
        status: "active",
      });
      return (await auth.createAuthSession(account.userId)).cookie;
    };
    guest = await session("public");
    trusted = await session("trusted");
    studio = studioPlugin();
    await studio.register(shell);
    const note = (
      id: string,
      visibility: "public" | "shared",
      metadata: Record<string, unknown> = {},
    ): ReturnType<typeof createTestEntity> =>
      createTestEntity("note", {
        id,
        content: `# ${id}\n\nThe ${id} body with **strong** words.`,
        visibility,
        metadata,
      });
    for (const entity of [
      note("essay", "public"),
      note("draft", "public", { status: "draft" }),
      note("team", "shared"),
      createTestEntity("summary", { id: "digest", visibility: "public" }),
      createTestEntity("prompt", { id: "system", visibility: "public" }),
    ])
      await service.createEntity({ entity });
    const madeFrom = async (
      id: string,
      sourceEntityId: string,
    ): Promise<void> => {
      const { entity, stagedAsset } = await stageDocumentEntity(service, pdf, {
        origin: "rendered",
        filename: `${id}.pdf`,
        title: "Field report",
        sourceEntityId,
        sourceEntityType: "note",
      });
      await service.createEntity({
        entity: {
          ...createTestEntity("document", { id }),
          ...entity,
          visibility: "public",
        },
        stagedAsset,
      });
    };
    await madeFrom("report", "essay");
    // Stored public, but made from a note the public cannot read.
    await madeFrom("team-report", "team");
  });
  afterEach(async () => {
    await studio.shutdown();
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });
  async function api(path: string, cookie?: string): Promise<Response> {
    const url = new URL(`/studio/api/${path}`, "https://brain.test");
    const route = studio
      .getWebRoutes()
      .find((route) => route.path === url.pathname && route.method === "GET");
    if (!route) throw new Error(`Missing GET ${path}`);
    return route.handler(
      new Request(url, { headers: cookie ? { Cookie: cookie } : {} }),
    );
  }
  async function workspaceIds(cookie: string): Promise<string[]> {
    return navigation
      .parse(await (await api("types", cookie)).json())
      .workspaces.map((workspace) => workspace.id);
  }

  it("shelves only readable types with published public records, for Public readers alone", async () => {
    expect(await workspaceIds(guest)).toEqual([
      "studio:account",
      "studio:shared",
      "studio:published:document",
      "studio:published:note",
    ]);
    const body = navigation.parse(await (await api("types", guest)).json());
    expect(body.types).toEqual([]);
    expect(body.workspaces.at(-1)).toMatchObject({
      label: "Notes",
      rendererName: "StudioPublishedShelf",
      entityTypes: ["note"],
      section: "library",
      permission: "public",
    });
    expect(
      (await workspaceIds(trusted)).filter((id) =>
        id.startsWith("studio:published:"),
      ),
    ).toEqual([]);
  });

  it("lists and reads just published public records through the reader view", async () => {
    const list = await api("published-records?type=note", guest);
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({
      records: [
        {
          entityType: "note",
          id: "essay",
          label: "Note",
          format: "text",
          title: expect.any(String),
          updated: expect.any(String),
        },
      ],
    });
    const detail = await api("published-records?type=note&id=essay", guest);
    expect(await detail.json()).toMatchObject({
      record: { id: "essay", body: expect.stringContaining("**strong**") },
    });
    for (const hidden of [
      "type=note&id=draft",
      "type=note&id=team",
      "type=summary&id=digest",
      "type=prompt&id=system",
      "type=summary",
      "type=prompt",
      "type=missing",
      "type=note&id=essay&extra=1",
    ])
      expect((await api(`published-records?${hidden}`, guest)).status).toBe(
        404,
      );
    expect((await api("published-records?type=note")).status).toBe(401);
  });

  it("serves a published file and no unpublished or unshelved one", async () => {
    const list = await api("published-records?type=document", guest);
    expect(await list.json()).toMatchObject({
      records: [{ id: "report", format: "pdf", title: "Field report" }],
    });
    expect(
      (await api("published-file?type=document&id=team-report", guest)).status,
    ).toBe(404);
    const preview = await api("published-file?type=document&id=report", guest);
    expect(preview.headers.get("content-type")).toBe("application/pdf");
    expect(preview.headers.get("content-disposition")).toContain("inline");
    expect(await preview.text()).toBe(pdf.toString());
    const download = await api(
      "published-file?type=document&id=report&download=1",
      guest,
    );
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect((await api("published-file?type=note&id=essay", guest)).status).toBe(
      404,
    );
    expect((await api("published-file?type=document&id=report")).status).toBe(
      401,
    );
  });
});
