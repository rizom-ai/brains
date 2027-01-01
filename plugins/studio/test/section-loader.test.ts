import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import {
  BaseEntityAdapter,
  parseMarkdownWithFrontmatter,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { assessmentGapsContract } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { StudioRequestAccess } from "../src/editor-contracts";
import {
  SECTION_PAGE,
  sectionPageSchema,
  type ComposedSection,
  type SectionPage,
} from "../src/section-contract";
import { loadStudioSection } from "../src/section-loader";
import type { StudioContext } from "../src/studio-context";
import { studioContextOn } from "./studio-plugins";

const NOW = Date.parse("2026-11-10T09:00:00.000Z");

const loose = z.object({ title: z.string().optional() });

class Adapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: `${entityType} fixture`,
      schema: baseEntitySchema,
      frontmatterSchema: loose,
      hasBody: true,
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  public fromMarkdown(content: string): Partial<BaseEntity> {
    const { metadata } = parseMarkdownWithFrontmatter(
      content,
      z.looseObject({}),
    );
    return { content, metadata };
  }
}

describe("a section's own page", () => {
  let dir: string;
  let service: EntityService;
  let context: StudioContext;
  let workspaces: StudioWorkspaceRegistry;
  let shell: ReturnType<typeof createMockShell>;
  let backend: ReturnType<typeof authServicePlugin>;
  let access: StudioRequestAccess;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-section-"));
    const logger = createSilentLogger();
    const registry = EntityRegistry.createFresh(logger);
    const register = (
      type: string,
      config: Parameters<EntityRegistry["registerEntityType"]>[3] = {},
    ): void =>
      registry.registerEntityType(
        type,
        baseEntitySchema,
        new Adapter(type),
        config,
      );
    register("note");
    register("post");
    register("image");
    register("book");
    register("chapter", { containedIn: "book" });
    register("prompt", { classification: "system" });
    register("swot", { classification: "system" });
    register("decision");
    register("insight");
    register("topic");
    register("action-item", {
      dates: [
        { field: "dueDate", label: "Due", statuses: ["open", "blocked"] },
      ],
    });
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
    shell = createMockShell({
      domain: "brain.test",
      entityService: service,
    });
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const { subject } = await auth.createAuthSession();
    const principal = (await auth.listUsers()).find(
      ({ userId }) => userId === subject,
    );
    if (!principal) throw new Error("Missing account");
    access = {
      principal,
      actor: { kind: "user", userId: subject },
      permissionLevel: "admin",
      visibilityScope: "restricted",
      isAnchor: true,
    };
    context = await studioContextOn(shell);
    workspaces = new StudioWorkspaceRegistry();
  });
  afterEach(async () => {
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });

  const add = (
    entityType: string,
    id: string,
    metadata: Record<string, unknown> = {},
    updated = "2026-11-01T00:00:00.000Z",
  ): Promise<unknown> =>
    service.createEntity({
      entity: {
        entityType,
        id,
        visibility: "shared",
        metadata: { title: id, ...metadata },
        content: `---\n${JSON.stringify({ title: id, ...metadata })}\n---\n\nText\n`,
        created: updated,
        updated,
      },
      options: { contentForm: "document" },
    });
  /** What the browser would accept, never more than the contract. */
  const load = async (id: ComposedSection, offset = 0): Promise<SectionPage> =>
    sectionPageSchema.parse(
      await loadStudioSection(
        {
          context,
          workspaces,
          entityDisplay: undefined,
          routePath: "/studio",
          now: () => NOW,
        },
        access,
        { id, offset },
      ),
    );
  const ids = (page: SectionPage, band: string): string[] =>
    page.bands.find(({ id }) => id === band)?.entries.map(({ id }) => id) ?? [];

  it("shows in Work what is due, soonest first, and says what is late", async () => {
    await add("action-item", "late", { status: "open", dueDate: "2026-11-02" });
    await add("action-item", "today", {
      status: "blocked",
      dueDate: "2026-11-10",
    });
    await add("action-item", "far", { status: "open", dueDate: "2027-02-01" });
    await add("action-item", "finished", {
      status: "done",
      dueDate: "2026-11-09",
    });
    await add("action-item", "undated", { status: "open" });
    await add("note", "a-note");

    const page = await load("work");
    expect(ids(page, "due")).toEqual(["late", "today"]);
    expect(page.bands[0]?.entries.map(({ due }) => due)).toEqual([
      { label: "Due", day: "2026-11-02", overdue: true },
      { label: "Due", day: "2026-11-10", overdue: false },
    ]);
    // Only what is tracked, whatever its state.
    expect(ids(page, "moved").sort()).toEqual([
      "far",
      "finished",
      "late",
      "today",
      "undated",
    ]);
  });

  it("lists the Library newest first across types, without what has its own page", async () => {
    await add("note", "old", {}, "2026-10-01T00:00:00.000Z");
    await add("post", "new", {}, "2026-11-05T00:00:00.000Z");
    await add("book", "middle", {}, "2026-10-20T00:00:00.000Z");
    await add("image", "picture");
    await add("chapter", "middle:one");
    await add("prompt", "instructions");
    expect(ids(await load("library"), "entries")).toEqual([
      "new",
      "middle",
      "old",
    ]);
  });

  it("pages through the Library without repeating or losing an entry", async () => {
    const names = Array.from(
      { length: SECTION_PAGE + 5 },
      (_, index) => `n${String(index).padStart(3, "0")}`,
    );
    // Many changed in one moment, as after an import.
    for (const name of names) await add("note", name);
    const first = await load("library");
    expect(first.next).toBe(SECTION_PAGE);
    const second = await load("library", SECTION_PAGE);
    expect(second.next).toBeNull();
    expect(
      [...ids(first, "entries"), ...ids(second, "entries")].sort(),
    ).toEqual(names);
  });

  it("shows in Publishing what may have gone out and what did not before what waits, then what went out", async () => {
    await add("post", "lost", { status: "unconfirmed" });
    await add("post", "waits", { status: "queued" });
    await add("post", "stuck", { status: "failed" });
    await add("post", "out", {
      status: "published",
      publishedAt: "2026-11-03T00:00:00.000Z",
    });
    await add("post", "draft", { status: "draft" });
    const page = await load("publish");
    expect(ids(page, "queued")).toEqual(["lost", "stuck", "waits"]);
    expect(page.bands[0]?.entries.map(({ failed }) => failed)).toEqual([
      undefined,
      true,
      undefined,
    ]);
    expect(ids(page, "published")).toEqual(["out"]);
    expect(page.bands[1]?.entries[0]?.at).toBe("2026-11-03T00:00:00.000Z");
  });

  it("says how a section's pages stand, and nothing for one that fails or refuses", async () => {
    const register = (
      id: string,
      provider: () => Promise<unknown>,
      open = true,
    ): void => {
      workspaces.register({
        id,
        pluginId: id,
        label: id,
        priority: 1,
        permission: "trusted",
        section: "publish",
        rendererName: "DeclarativeOperatorWorkspace",
        accessHandler: () => open,
        dataProvider: provider,
      });
    };
    let refused = 0;
    register("site", async () => ({
      view: { status: { label: "3 changes ahead", tone: "warn", detail: "x" } },
    }));
    register("quiet", async () => ({ view: {} }));
    register("broken", () => Promise.reject(new Error("private words")));
    register(
      "closed",
      async () => {
        refused += 1;
        return { view: { status: { label: "secret" } } };
      },
      false,
    );
    expect((await load("publish")).states).toEqual({
      site: { label: "3 changes ahead", tone: "warn" },
    });
    expect(refused).toBe(0);
    // Work tells of entries, so no page is asked for its state there.
    expect((await load("work")).states).toEqual({});
  });

  it("shows in Brain what it learned lately, without what no longer holds", async () => {
    await add(
      "decision",
      "old",
      { status: "active" },
      "2026-10-01T00:00:00.000Z",
    );
    await add("decision", "gone", { status: "superseded" });
    await add(
      "insight",
      "newest",
      { status: "active" },
      "2026-11-09T00:00:00.000Z",
    );
    await add("topic", "theme", {}, "2026-11-05T00:00:00.000Z");
    await add("note", "a-note");
    await add("prompt", "instructions");
    const page = await load("brain");
    expect(ids(page, "learned")).toEqual(["newest", "theme", "old"]);
    expect(page.bands[0]?.entries[0]?.at).toBe("2026-11-09T00:00:00.000Z");
    // Nothing assesses this brain, so it says nothing about gaps.
    expect(page.bands.map(({ id }) => id)).toEqual(["learned"]);
  });

  it("shows in Brain the gaps its latest assessment found", async () => {
    await add("swot", "swot");
    let gaps = [
      { title: "Little about funding", detail: "Two notes mention it." },
    ];
    const asked: unknown[] = [];
    shell
      .getMessageBus()
      .subscribe(assessmentGapsContract.name, async ({ payload }) => {
        asked.push(payload);
        return {
          success: true,
          data: { assessment: { entityType: "swot", id: "swot", gaps } },
        };
      });
    expect((await load("brain")).bands[1]).toEqual({
      id: "gaps",
      title: "Gaps it sees",
      empty: "It sees no gaps.",
      entries: [],
      lines: [
        {
          id: "gap-0",
          title: "Little about funding",
          detail: "Two notes mention it.",
          href: "/studio/entities/swot/swot",
        },
      ],
    });
    // Only what the person may read is asked for.
    expect(asked).toEqual([{ visibilityScope: "restricted" }]);
    gaps = [];
    expect((await load("brain")).bands[1]?.lines).toEqual([]);
  });

  it("gathers in Settings what needs the person, and what does not work", async () => {
    const register = (
      id: string,
      more: Partial<Parameters<StudioWorkspaceRegistry["register"]>[0]>,
    ): void => {
      workspaces.register({
        id,
        pluginId: id,
        label: id.toUpperCase(),
        priority: 1,
        permission: "trusted",
        section: "settings",
        rendererName: "DeclarativeOperatorWorkspace",
        accessHandler: () => true,
        dataProvider: async () => ({ view: {} }),
        ...more,
      });
    };
    const needs =
      (title: string) =>
      (): {
        id: string;
        title: string;
        detail: string;
        severity: "info";
        action: { label: string; query: Record<string, string> };
      }[] => [
        {
          id: "waiting",
          title,
          detail: "Not yet accepted.",
          severity: "info",
          action: { label: "Review", query: { tab: "invitations" } },
        },
      ];
    register("people", { attentionProvider: needs("1 invitation waiting") });
    register("inbox", { section: "home", attentionProvider: needs("Mail") });
    register("sync", {
      dataProvider: async () => ({
        view: {
          status: {
            label: "Needs attention",
            tone: "warn",
            detail: "The repository refused the key.",
          },
        },
      }),
    });
    // Without words of its own the first notice on the page says why.
    register("mail", {
      dataProvider: async () => ({
        view: {
          status: { label: "Needs attention", tone: "error" },
          blocks: [
            { type: "columns", id: "body" },
            { type: "notice", id: "calm", title: "Tip", tone: "neutral" },
            {
              type: "notice",
              id: "why",
              title: "Password refused",
              tone: "warn",
            },
          ],
        },
      }),
    });
    register("fine", {
      dataProvider: async () => ({
        view: { status: { label: "In order", tone: "good" } },
      }),
    });
    const page = await load("settings");
    expect(page.bands).toEqual([
      {
        id: "attention",
        title: "Needs attention",
        empty: "Nothing here needs attention.",
        entries: [],
        lines: [
          {
            id: "people:waiting",
            title: "1 invitation waiting",
            detail: "Not yet accepted.",
            href: "/studio/workspaces/people?tab=invitations",
            page: "people",
          },
          {
            id: "sync",
            title: "SYNC",
            detail: "The repository refused the key.",
            tone: "warn",
            href: "/studio/workspaces/sync",
            page: "sync",
          },
          {
            id: "mail",
            title: "MAIL",
            detail: "Password refused",
            tone: "error",
            href: "/studio/workspaces/mail",
            page: "mail",
          },
        ],
      },
    ]);
    expect(Object.keys(page.states).sort()).toEqual(["fine", "mail", "sync"]);
  });
});
