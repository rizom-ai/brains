import { describe, expect, it } from "bun:test";
import { generateFromSourcesContract } from "@brains/contracts";
import { createTestEntity } from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { cleanupPageSchema, type CleanupPage } from "../src/cleanup-contract";
import { cleanupRoutes } from "../src/cleanup-routes";
import { studioRouteGuards } from "../src/editor-route-guard";
import type { StudioContext } from "../src/studio-context";
import type { StudioRequestAccess } from "../src/editor-contracts";
import { studioContextOn } from "./studio-plugins";

function render(
  id: string,
  day: number,
  metadata: Record<string, unknown> = {},
): BaseEntity {
  return createTestEntity("document", {
    id,
    visibility: "shared",
    created: `2026-01-0${day}T00:00:00Z`,
    content: "data:application/pdf;base64,JVBERi0=",
    metadata: {
      filename: `${id}.pdf`,
      mimeType: "application/pdf",
      origin: "rendered",
      versionedRender: true,
      status: "draft",
      sourceEntityType: "deck",
      sourceEntityId: "launch",
      attachmentType: "carousel",
      dedupKey: `key-${id}`,
      ...metadata,
    },
  });
}
interface State {
  used: boolean;
  deny: boolean;
  unavailable: boolean;
  omitted?: boolean;
  newRevision: string;
  entries: BaseEntity[];
  deletes: Parameters<StudioContext["entityService"]["deleteEntity"]>[0][];
}
async function setup(): Promise<{
  state: State;
  page: (offset?: number) => Promise<CleanupPage>;
  read: (offset?: number) => Promise<Response>;
  submit: (tickets: string[], confirmed?: boolean) => Promise<Response>;
  access: StudioRequestAccess;
  send: (body: unknown) => Promise<Response>;
  asked: unknown[];
}> {
  const shell = createMockShell();
  const asked: unknown[] = [];
  shell
    .getMessageBus()
    .subscribe(generateFromSourcesContract.name, async (message) => {
      asked.push(message.payload);
      return {
        success: true,
        data:
          asked.length === 1
            ? {
                status: "confirm",
                summary: "Refine again?",
                preview: "Keeps the notes",
                approval: { token: "private" },
              }
            : { status: "queued", entityId: "failed" },
      };
    });
  const base = await studioContextOn(shell);
  const access: StudioRequestAccess = {
    permissionLevel: "admin",
    visibilityScope: "shared",
    actor: { kind: "user", userId: "one" },
    isAnchor: false,
    principal: {
      userId: "one",
      personId: "one",
      displayName: "Admin",
      permissionLevel: "admin",
      role: "admin",
      status: "active",
      isAnchor: false,
    },
  };
  const state: State = {
    used: false,
    deny: false,
    unavailable: false,
    newRevision: "new",
    entries: [render("latest", 3), render("second", 2), render("first", 1)],
    deletes: [],
  };
  const visible = (entityType: string): BaseEntity[] =>
    state.entries.filter(
      (e) =>
        e.entityType === entityType &&
        e.visibility !== "restricted" &&
        (entityType === "document" || e.metadata["status"] === "failed"),
    );
  const jobs = shell.getJobQueueService();
  const jobId = await jobs.enqueue({
    type: "refined-note:generation",
    data: {
      entityId: "failed",
      authority: { actor: { kind: "user", userId: "one" }, principalId: "one" },
      source: { entityType: "note", ids: ["failed", "another"] },
      input: {
        sourceEntityType: "note",
        sourceEntityId: "failed",
        sourceEntityIds: ["failed", "another"],
        prompt: "Use a short title",
      },
    },
  });
  const job = await jobs.getStatus(jobId);
  if (!job) throw new Error("missing fixture job");
  const context: StudioContext = {
    ...base,
    recentRefinements: async () => [
      {
        ...job,
        createdAt: 1000,
        status: "failed",
        metadata: {
          ...job.metadata,
          requestedByActor: { kind: "user", userId: "one" },
          requestedByInterface: "studio",
        },
      },
    ],
    permissions: {
      ...base.permissions,
      assertEntityActionAllowed: () => {
        if (state.deny) throw new Error("denied");
      },
    },
    reviewArtifact: async ({ id, replacementId, visibilityScope }) => {
      expect(visibilityScope).toBe("shared");
      if (state.unavailable) throw new Error("private details");
      const entity = state.entries.find((e) => e.id === id);
      if (!entity) return null;
      if (id === "failed")
        return {
          kind: "failed",
          entity,
          proof: "private proof",
          failedAt: 1234,
          revision: "old",
        };
      const newer = state.entries.find((e) => e.id === replacementId);
      if (!newer) return null;
      const pair = {
        entity,
        revision: "old",
        replacement: { entity: newer, revision: state.newRevision },
      };
      return state.used && id === "first"
        ? { ...pair, kind: "used", uses: [{ entityType: "note", id: "draft" }] }
        : { ...pair, kind: "unused" };
    },
    shapes: {
      ...base.shapes,
      metadataFromFrontmatter: () => false,
      displayTitle: (e) => e.id,
    },
    entityService: {
      ...base.entityService,
      getEntityTypes: () => ["document", "note", "refined-note"],
      getEntityTypeConfig: (type) =>
        type === "refined-note" ? { supersedesSources: ["note"] } : {},
      countEntities: async ({ entityType }) =>
        visible(entityType).length + (state.omitted ? 1 : 0),
      listEntities: async ({ entityType, options }) =>
        visible(entityType).slice(
          options?.offset,
          (options?.offset ?? 0) + (options?.limit ?? state.entries.length),
        ),
      getEntityRaw: async ({ id }) =>
        ["draft", "failed", "another"].includes(id)
          ? createTestEntity("note", { id })
          : null,
      deleteEntity: async (request) => {
        state.deletes.push(request);
        return true;
      },
    },
  };
  const { api } = studioRouteGuards(
    async () => ({ ...access }),
    (s) => s,
  );
  const [get, post] = cleanupRoutes({
    api,
    getContext: () => context,
    recordAuditEvent: undefined,
  });
  if (!get || !post) throw new Error("missing cleanup routes");
  const url = "https://studio.example/cleanup";
  const read = async (offset = 0): Promise<Response> =>
    get.handler(new Request(`${url}?offset=${offset}`));
  const page = async (offset = 0): Promise<CleanupPage> =>
    cleanupPageSchema.parse(await (await read(offset)).json());
  const send = async (body: unknown): Promise<Response> =>
    post.handler(
      new Request(url, {
        method: "POST",
        headers: {
          origin: "https://studio.example",
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      }),
    );
  const submit = (tickets: string[], confirmed = true): Promise<Response> =>
    send({ action: "remove", tickets, confirmed });
  return { state, page, read, submit, access, send, asked };
}

describe("Brain → Cleanup", () => {
  it("compares only earlier completed versions of the same source, format and visibility", async () => {
    const { state, page } = await setup();
    state.entries.unshift(
      render("pending", 5, { status: "pending" }),
      render("uploaded", 4, { origin: "uploaded" }),
      { ...render("hidden", 4), visibility: "restricted" },
    );
    state.entries.push(
      render("same-day", 3),
      render("described", 1, { descriptionSource: "owner" }),
      render("fixed", 1, { versionedRender: false }),
      render("other", 1, { sourceEntityId: "other" }),
      render("another", 1, { attachmentType: "printable" }),
      render("history", 1, { superseded: true }),
      render("unknown", 1, { versionedRender: undefined }),
      { ...render("public", 1), visibility: "public" },
    );
    const data = await page();
    expect(data.copies.map((c) => [c.older.id, c.newer.id])).toEqual([
      ["second", "latest"],
      ["first", "latest"],
    ]);
    expect(state.deletes).toEqual([]);
  });
  it("re-asks as the original person, keeps the approval private and queues one confirmed Refine retry", async () => {
    const { state, asked, page, send, access } = await setup();
    state.entries = [
      createTestEntity("refined-note", {
        id: "failed",
        content: "",
        created: new Date(500).toISOString(),
        metadata: { status: "failed" },
      }),
    ];
    access.actor.userId = "other";
    expect((await page()).attempts[0]?.retryable).toBeUndefined();
    access.actor.userId = "one";
    const attempt = (await page()).attempts[0];
    if (!attempt?.retryable) throw new Error("expected a retry");
    const ticket = attempt.ticket;
    expect(
      (await send({ action: "retry", confirmed: true, ticket })).status,
    ).toBe(409);
    expect(
      await (await send({ action: "review-retry", ticket })).json(),
    ).toEqual({ summary: "Refine again?", preview: "Keeps the notes" });
    expect(asked).toHaveLength(1);
    expect(
      await (await send({ action: "retry", confirmed: true, ticket })).json(),
    ).toEqual({ status: "queued" });
    expect(asked[1]).toMatchObject({
      source: { entityIds: ["failed", "another"] },
      prompt: "Use a short title",
      approval: { token: "private" },
      reviewedFailure: { id: "failed", proof: "private proof" },
      actor: { kind: "user", userId: "one" },
    });
    expect(
      (await send({ action: "retry", confirmed: true, ticket })).status,
    ).toBe(409);
    expect(state.deletes).toEqual([]);
  });
  it("permits early removal only with a verified failure and explicit confirmation", async () => {
    const { state, page, submit } = await setup();
    state.entries = ["failed", "unknown"].map((id) =>
      createTestEntity("note", {
        id,
        content: "",
        metadata: { status: "failed", error: "private diagnostic" },
      }),
    );
    const data = await page();
    expect(data.attempts).toHaveLength(1);
    expect(JSON.stringify(data)).not.toContain("private");
    const id = data.attempts[0]?.ticket;
    if (!id) throw new Error("missing ticket");
    expect((await submit([id], false)).status).toBe(400);
    expect((await submit([id, id])).status).toBe(400);
    expect((await submit([crypto.randomUUID()])).status).toBe(409);
    expect(state.deletes).toHaveLength(0);
    expect(await (await submit([id])).json()).toEqual([
      { ticket: id, status: "removed" },
    ]);
    expect(state.deletes[0]).toMatchObject({
      entityType: "note",
      id: "failed",
      options: {
        reviewedStub: "private proof",
        eventContext: { interfaceType: "studio" },
      },
    });
    expect((await submit([id])).status).toBe(409);
  });
  it("keeps a newly used file, reports partial results and never rewrites a draft", async () => {
    const { state, page, submit } = await setup();
    const ids = (await page()).copies.map((c) => c.ticket);
    state.used = true;
    expect(await (await submit(ids)).json()).toEqual([
      { ticket: ids[0], status: "removed" },
      { ticket: ids[1], status: "kept", reason: "used" },
    ]);
    expect(state.deletes).toHaveLength(1);
    expect(state.deletes[0]).toMatchObject({
      id: "second",
      options: {
        retireIfUnused: {
          expectedRevision: "old",
          replacementRevision: "new",
          replacementId: "latest",
        },
      },
    });
    expect((await page()).protected).toMatchObject([
      { file: { id: "first" }, uses: [{ title: "draft" }] },
    ]);
  });
  it("binds tickets to their reader, both versions and current delete authority", async () => {
    const { state, page, submit, access } = await setup();
    const ids = (await page()).copies.map((c) => c.ticket);
    access.principal.userId = "two";
    expect((await submit(ids)).status).toBe(409);
    access.principal.userId = "one";
    state.newRevision = "changed";
    expect(await (await submit(ids.slice(0, 1))).json()).toMatchObject([
      { status: "kept", reason: "changed" },
    ]);
    state.newRevision = "new";
    state.deny = true;
    expect(await (await submit(ids.slice(1))).json()).toMatchObject([
      { status: "kept", reason: "permission" },
    ]);
    expect(state.deletes).toEqual([]);
  });
  it("does not misreport incomplete checks as a clean brain or a successful removal", async () => {
    const { state, read, page, submit } = await setup();
    const ids = (await page()).copies.map((c) => c.ticket);
    state.omitted = true;
    expect((await read()).status).toBe(503);
    state.omitted = false;
    state.unavailable = true;
    expect((await read()).status).toBe(503);
    expect(await (await submit(ids)).json()).toMatchObject([
      { status: "unknown" },
      { status: "unknown" },
    ]);
    expect(state.deletes).toEqual([]);
  });
  it("limits a selection to the page and omits unverified rows from counts", async () => {
    const { state, page } = await setup();
    state.entries = [
      render("latest", 3),
      ...Array.from({ length: 51 }, (_, i) => render(`v${i}`, 1)),
    ];
    const first = await page();
    expect(first.more).toBe(true);
    expect(first.copies).toHaveLength(50);
    expect((await page(50)).copies).toHaveLength(1);
  });
});
