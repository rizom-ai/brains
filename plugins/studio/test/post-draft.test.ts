import { describe, expect, test } from "bun:test";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { createEditorRoutes } from "../src/editor-routes";
import { postOriginSchema } from "../src/post-draft";
import { noteWritingBody } from "../src/note-draft-contract";
import { studioContextOn } from "./studio-plugins";

const header = z.object({
  title: z.string(),
  status: z.enum(["draft", "published"]),
  author: z.string(),
  excerpt: z.string(),
});
class FixtureAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Studio note handoff",
      schema: baseEntitySchema,
      frontmatterSchema: header,
    });
  }
  fromMarkdown(content: string): Partial<BaseEntity> {
    return { content };
  }
  override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
}
const note: BaseEntity = {
  entityType: "note",
  id: "planning",
  visibility: "shared",
  contentHash: "saved-version",
  content:
    "---\nextra: secret\n---\n# Friday\n\nKeep **four** afternoons free.\n\n## Source\n\n[Open the Inbox item](entity://mail-item/sensitive)",
  metadata: { title: "Friday" },
  created: "2026-01-01T00:00:00.000Z",
  updated: "2026-01-01T00:00:00.000Z",
};
const fromNote = {
  id: note.id,
  contentHash: note.contentHash,
  visibility: note.visibility,
};
const create = {
  entityType: "post",
  idPath: ["friday"],
  fromNote,
  frontmatter: {
    title: "Friday",
    visibility: "shared",
    author: "injected",
    status: "published",
  },
  body: "client copy",
};

async function fixture(role: "admin" | "trusted" = "admin"): Promise<{
  request: (path: string, body?: unknown) => Promise<Response>;
  revoke: () => void;
  replace: (entity: BaseEntity) => void;
  failLink: () => void;
}> {
  const shell = createMockShell();
  const registry = shell.getEntityRegistry();
  registry.registerEntityType(
    "note",
    baseEntitySchema,
    new FixtureAdapter("note"),
  );
  registry.registerEntityType(
    "post",
    baseEntitySchema,
    new FixtureAdapter("post"),
    {
      publish: {
        publishStatuses: ["published"],
        requiredFields: ["author", "excerpt"],
      },
    },
  );
  shell.addEntities([note]);
  const workspaceRegistry = new StudioWorkspaceRegistry();
  let allowed = true;
  workspaceRegistry.register({
    id: "content-pipeline:publishing",
    pluginId: "content-pipeline",
    label: "Publishing",
    rendererName: "DeclarativeOperatorWorkspace",
    priority: 40,
    entityTypes: ["post"],
    lifecycle: {
      field: "status",
      initial: "draft",
      states: [
        { id: "draft", label: "Draft" },
        { id: "published", label: "Published" },
      ],
      steps: [
        {
          action: "publish",
          from: ["draft"],
          to: "published",
          label: "Publish now",
        },
      ],
    },
    accessHandler: () => allowed,
    dataProvider: async () => ({}),
  });
  const base = await studioContextOn(shell);
  const links = new Map<string, z.output<typeof postOriginSchema>>();
  let failing = false;
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => ({
      ...base,
      postOrigins: {
        get: async (key): Promise<z.output<typeof postOriginSchema> | null> =>
          links.get(key) ?? null,
        set: async (key, value): Promise<void> => {
          if (failing) throw new Error("storage");
          links.set(key, postOriginSchema.parse(value));
        },
      },
      entityService: {
        ...base.entityService,
        createEntity: async (
          request,
        ): ReturnType<typeof base.entityService.createEntity> => {
          expect(request.options?.conditionalWrite).toEqual({
            expectedRevision: null,
          });
          return base.entityService.createEntity(request);
        },
      },
    }),
    workspaceRegistry,
    getEntityDisplay: () => undefined,
    resolveAuthPrincipal: async () => ({
      userId: "writer",
      personId: "sample",
      displayName: "Writer",
      role,
      status: "active",
      permissionLevel: role,
      isAnchor: false,
    }),
  });
  return {
    request: async (path, body): Promise<Response> => {
      const url = new URL("https://brain.test/studio/api/" + path);
      const method = body ? "POST" : "GET";
      const route = routes.find(
        (candidate) =>
          candidate.path === url.pathname && candidate.method === method,
      );
      if (!route) throw new Error(path);
      return route.handler(
        new Request(url, {
          method,
          headers: { origin: url.origin, "content-type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    },
    revoke: (): void => {
      allowed = false;
    },
    replace: (entity) => shell.addEntities([entity]),
    failLink: (): void => {
      failing = true;
    },
  };
}

const postPath = "entities?type=post&id=friday";
describe("Create draft from note", () => {
  test("copies only saved prose into a create-only draft and keeps its link outside the post", async () => {
    const { request, replace } = await fixture();
    const notePath = "entities?type=note&id=planning";
    const original = await (await request(notePath)).json();
    expect((await request("entities", create)).status).toBe(201);
    const post = await (await request(postPath)).json();
    expect(post).toMatchObject({
      entity: {
        sourceNoteId: "planning",
        body: "Keep **four** afternoons free.",
        frontmatter: {
          title: "Friday",
          visibility: "shared",
          status: "draft",
          author: "",
          excerpt: "",
        },
      },
    });
    expect(JSON.stringify(post)).not.toContain("secret");
    expect(await (await request(notePath)).json()).toEqual(original);
    replace({ ...note, created: "2026-03-01T00:00:00.000Z" });
    expect(await (await request(postPath)).json()).not.toHaveProperty(
      "entity.sourceNoteId",
    );
  });
  test("keeps a draft from other brains where its note is", async () => {
    const { request, replace } = await fixture();
    replace({ ...note, fromBrains: ["third.example"] });
    expect((await request("entities", create)).status).toBe(201);
    expect(await (await request(postPath)).json()).toMatchObject({
      entity: { fromBrains: ["third.example"], canClearFromBrains: true },
    });
  });
  test("hides a linked note and refuses a fresh copy after losing access", async () => {
    const { request, replace } = await fixture("trusted");
    expect((await request("entities", create)).status).toBe(201);
    expect(await (await request(postPath)).json()).toHaveProperty(
      "entity.sourceNoteId",
      note.id,
    );
    replace({ ...note, visibility: "restricted" });
    const response = await request(postPath);
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain(note.id);
    expect(
      (await request("entities", { ...create, idPath: ["another"] })).status,
    ).toBe(409);
  });
  test("rejects an absent destination, a changed source and wider or implicit audiences, even for admins", async () => {
    const { request } = await fixture();
    for (const [patch, status] of [
      [{ idPath: undefined }, 400],
      [{ fromNote: { ...fromNote, contentHash: "stale" } }, 409],
      [{ fromNote: { ...fromNote, id: "missing" } }, 409],
      [{ fromNote: { ...fromNote, visibility: "public" } }, 409],
      [{ frontmatter: { title: "Friday" } }, 403],
      [{ frontmatter: { title: "Friday", visibility: "public" } }, 403],
    ] as const)
      expect((await request("entities", { ...create, ...patch })).status).toBe(
        status,
      );
    expect((await request(postPath)).status).toBe(404);
  });
  test("only offers and accepts the action with access to post publishing", async () => {
    const { request, revoke } = await fixture();
    expect(await (await request("types")).text()).toContain(
      "noteDraftAudiences",
    );
    revoke();
    expect(await (await request("types")).text()).not.toContain(
      "noteDraftAudiences",
    );
    expect((await request("entities", create)).status).toBe(403);
  });
  test("a failed source link is not a failed creation", async () => {
    const { request, failLink } = await fixture();
    failLink();
    expect(await (await request("entities", create)).json()).toMatchObject({
      entityId: "friday",
      sourceLinkFailed: true,
    });
    expect((await request(postPath)).status).toBe(200);
  });
  test("preserves a distinct heading, CRLF and long prose, refusing incomplete metadata", () => {
    const prose = "## Keep this\r\n" + "word ".repeat(1500) + "end";
    expect(
      noteWritingBody(
        "\uFEFF---\r\ntitle: Friday\r\n---\r\n# Friday\r\n\r\n" + prose,
        "Friday",
        "document",
      ),
    ).toBe(prose);
    expect(noteWritingBody("# Other\n\nText", "Friday", "document")).toBe(
      "# Other\n\nText",
    );
    expect(
      noteWritingBody(note.content + "\n\nAn update.", "Friday", "document"),
    ).toBe("Keep **four** afternoons free.\n\nAn update.");
    expect(
      noteWritingBody("---\nprivate: unfinished", "Friday", "document"),
    ).toBeUndefined();
  });
});
