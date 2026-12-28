import { test, expect } from "bun:test";
import documentPackage from "@brains/document-plugin";
import notePackage from "@brains/note";
import socialMediaPackage from "@brains/social-media";
import {
  createEditorRoutes,
  studioContextOn,
  StudioWorkspaceRegistry,
} from "@brains/studio/test";
import { z } from "@brains/utils/zod";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";
import { declaredType } from "./helpers/declared-type";
import { PDF, pdfDataUrl } from "./helpers/binary-asset-fixture";

async function withCleanup(
  run: (
    store: DeclaredEntityStore,
    read: () => Promise<Response>,
    send: (body: unknown) => Promise<Response>,
    reviewer: { id: string; canEdit: boolean },
  ) => Promise<void>,
): Promise<void> {
  const store = await declaredEntityStore(
    documentPackage,
    "@brains/document-plugin",
    "document",
    { binaryStorage: "asset", projectionSourceRole: "excluded" },
    [],
    {},
    (registry) => {
      const note = declaredType(notePackage, "@brains/note", "note");
      registry.registerEntityType("note", note.schema, note.adapter);
      const post = declaredType(
        socialMediaPackage,
        "@brains/social-media",
        "social-media",
        "social-post",
      );
      registry.registerEntityType("social-post", post.schema, post.adapter, {
        publish: { publishStatuses: ["queued", "published", "failed"] },
      });
    },
  );
  try {
    const reviewer = { id: "admin", canEdit: true };
    const context = await studioContextOn(store.shell);
    const url = new URL("https://studio.test/studio/api/cleanup");
    const routes = createEditorRoutes({
      routePath: "/studio",
      getContext: () => ({
        ...context,
        permissions: {
          ...context.permissions,
          assertEntityActionAllowed: (type, action, options): void => {
            if (
              type === "social-post" &&
              action === "update" &&
              !reviewer.canEdit
            )
              throw new Error("Read only");
            context.permissions.assertEntityActionAllowed(
              type,
              action,
              options,
            );
          },
        },
      }),
      getEntityDisplay: () => undefined,
      workspaceRegistry: new StudioWorkspaceRegistry(),
      resolveAuthPrincipal: async () => ({
        userId: reviewer.id,
        personId: reviewer.id,
        displayName: "Admin",
        role: "admin",
        permissionLevel: "admin",
        status: "active",
        isAnchor: true,
      }),
    }).filter((r) => r.path === url.pathname);
    const read = routes.find((r) => r.method === "GET");
    const post = routes.find((r) => r.method === "POST");
    if (!read || !post) throw new Error("Missing cleanup routes");
    for (let i = 1; i <= 3; i++)
      await store.service.createEntity({
        entity: {
          id: `annual-report-v${i}`,
          entityType: "document",
          visibility: "shared",
          created: `2026-01-0${i}T00:00:00Z`,
          content: pdfDataUrl(PDF),
          metadata: {
            filename: `Report ${i}.pdf`,
            mimeType: "application/pdf",
            origin: "rendered",
            versionedRender: true,
            status: "draft",
            sourceEntityType: "deck",
            sourceEntityId: "launch",
            attachmentType: "carousel",
            dedupKey: `report-${i}`,
          },
        },
      });
    await run(
      store,
      async () => read.handler(new Request(url)),
      async (body) =>
        post.handler(
          new Request(url, {
            method: "POST",
            headers: { origin: url.origin, "content-type": "application/json" },
            body: JSON.stringify(body),
          }),
        ),
      reviewer,
    );
  } finally {
    await store.close();
  }
}

test("Studio Cleanup keeps a newly linked document, removes the other selection and preserves both the draft and the replacement", async () => {
  await withCleanup(async (store, read, send) => {
    const { copies } = z
      .object({ copies: z.array(z.object({ ticket: z.uuid() })) })
      .parse(await (await read()).json());
    expect(copies).toHaveLength(2);
    await store.service.createEntityFromMarkdown({
      input: {
        entityType: "note",
        id: "draft",
        visibility: "shared",
        markdown: "Keep [this edition](document/annual-report-v1).",
      },
    });
    const draft = await store.stored("note", "draft");
    const replacement = await store.stored("document", "annual-report-v3");
    const response = await send({
      action: "remove",
      confirmed: true,
      tickets: copies.map((row) => row.ticket),
    });
    expect(await response.json()).toMatchObject([
      { status: "removed" },
      { status: "kept", reason: "used" },
    ]);
    expect(await store.stored("document", "annual-report-v2")).toBeNull();
    expect(await store.stored("document", "annual-report-v1")).not.toBeNull();
    expect(await store.stored("document", "annual-report-v3")).toEqual(
      replacement,
    );
    expect(await store.stored("note", "draft")).toEqual(draft);
    expect(await (await read()).json()).toMatchObject({
      copies: [],
      protected: [{ uses: [{ entityType: "note", id: "draft" }] }],
    });
  });
});

async function social(
  store: DeclaredEntityStore,
  id: string,
  status: string,
  extra = "",
  ids = ["before", "annual-report-v1", "after"],
): Promise<void> {
  await store.service.createEntityFromMarkdown({
    input: {
      entityType: "social-post",
      id,
      visibility: "shared",
      markdown: `---\ntitle: ${id}\nplatform: linkedin\nstatus: ${status}\n${extra}note: preserved\ndocumentIds: ${JSON.stringify(ids)}\n---\nKeep annual-report-v1 in the text.\n`,
    },
  });
}

const usesSchema = z.object({
  newer: z.object({ id: z.string() }).optional(),
  moreTicket: z.uuid().optional(),
  uses: z.array(
    z.object({ id: z.string(), replaceTicket: z.uuid().optional() }),
  ),
});
const pageSchema = z.object({ protected: z.array(usesSchema) });
async function draftTicket(read: () => Promise<Response>): Promise<string> {
  const page = pageSchema.parse(await (await read()).json());
  const group = page.protected[0];
  expect(group?.newer?.id).toBe("annual-report-v3");
  const drafts = group?.uses.filter((use) => use.replaceTicket);
  expect(drafts?.map((use) => use.id)).toEqual(["draft"]);
  const ticket = drafts?.[0]?.replaceTicket;
  if (!ticket) throw new Error("Missing draft ticket");
  return ticket;
}

test("only a confirmed draft attachment changes, in place, without deleting files or rewriting other uses", async () => {
  await withCleanup(async (store, read, send) => {
    for (const status of ["draft", "published", "queued", "failed"])
      await social(store, status, status);
    await social(store, "sent", "draft", "platformPostId: external-id\n");
    const post = (id: string): ReturnType<DeclaredEntityStore["stored"]> =>
      store.stored("social-post", id);
    const others = (): Promise<unknown[]> =>
      Promise.all([
        post("published"),
        post("queued"),
        post("failed"),
        post("sent"),
        store.stored("document", "annual-report-v1"),
        store.stored("document", "annual-report-v3"),
      ]);
    const before = await others();
    const original = await post("draft");
    const ticket = await draftTicket(read);
    const action = { action: "replace-attachment", ticket, confirmed: true };
    expect((await send({ ...action, confirmed: false })).status).toBe(400);
    expect((await send({ ...action, id: "published" })).status).toBe(400);
    expect(
      (await send({ action: "remove", confirmed: true, tickets: [ticket] }))
        .status,
    ).toBe(409);
    expect(await post("draft")).toEqual(original);
    expect(await (await send(action)).json()).toEqual({ status: "updated" });
    expect((await send(action)).status).toBe(409);
    const updated = await post("draft");
    expect(updated?.content).toBe(
      original?.content.replace("- annual-report-v1", "- annual-report-v3"),
    );
    expect(JSON.parse(updated?.metadata ?? "null")).toMatchObject({
      status: "draft",
      documents: [
        { id: "before" },
        { id: "annual-report-v3" },
        { id: "after" },
      ],
    });
    expect(await others()).toEqual(before);
    expect(
      pageSchema.parse(await (await read()).json()).protected[0]?.newer,
    ).toBeUndefined();
  });
});

test("a mention, duplicate, already attached replacement or publication date gives no update action", async () => {
  await withCleanup(async (store, read) => {
    await social(store, "mention", "draft", "", ["other"]);
    await social(store, "duplicate", "draft", "", [
      "annual-report-v1",
      "annual-report-v1",
    ]);
    await social(store, "both", "draft", "", [
      "annual-report-v1",
      "annual-report-v3",
    ]);
    await social(
      store,
      "sent",
      "draft",
      'publishedAt: "2025-01-01T00:00:00Z"\n',
    );
    const group = pageSchema.parse(await (await read()).json()).protected[0];
    expect(group?.uses).toHaveLength(4);
    expect(group?.uses.some((use) => use.replaceTicket)).toBe(false);
    expect(group?.newer).toBeUndefined();
  });
});

test("continuations are private, read-only and offer a separate review for a draft beyond the first five uses", async () => {
  await withCleanup(async (store, read, send, reviewer) => {
    for (const id of ["a", "b", "c", "d", "e"]) {
      await store.service.createEntityFromMarkdown({
        input: {
          entityType: "note",
          id,
          visibility: "shared",
          markdown: "Keep annual-report-v1.",
        },
      });
    }
    // Same id, different type, on opposite sides of the page boundary.
    await social(store, "e", "draft");
    const original = await store.stored("social-post", "e");
    const first = pageSchema.parse(await (await read()).json()).protected[0];
    if (!first?.moreTicket) throw new Error("Missing continuation");
    expect(first.uses.map((use) => use.id)).toEqual(["a", "b", "c", "d", "e"]);
    expect(first.newer).toBeUndefined();
    const ticket = first.moreTicket;
    const more = { action: "more-uses", ticket };
    expect((await send({ ...more, id: "other" })).status).toBe(400);
    expect(
      (await send({ action: "remove", tickets: [ticket], confirmed: true }))
        .status,
    ).toBe(409);
    expect(
      (await send({ action: "replace-attachment", ticket, confirmed: true }))
        .status,
    ).toBe(409);
    reviewer.id = "other";
    expect((await send(more)).status).toBe(409);
    reviewer.id = "admin";
    const response = await send(more);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const last = usesSchema.parse(await response.json());
    expect(last.uses.map((use) => use.id)).toEqual(["e"]);
    expect(last.moreTicket).toBeUndefined();
    expect(last.newer?.id).toBe("annual-report-v3");
    const replace = last.uses[0]?.replaceTicket;
    if (!replace) throw new Error("Missing attachment review");
    expect((await send({ ...more, ticket: replace })).status).toBe(409);
    expect(await store.stored("social-post", "e")).toEqual(original);
    expect(
      await (
        await send({
          action: "replace-attachment",
          ticket: replace,
          confirmed: true,
        })
      ).json(),
    ).toEqual({ status: "updated" });
    expect((await store.stored("social-post", "e"))?.content).toContain(
      "- annual-report-v3",
    );
    expect(await store.stored("document", "annual-report-v1")).not.toBeNull();
    await store.service.deleteEntity({
      entityType: "document",
      id: "annual-report-v3",
    });
    expect((await send(more)).status).toBe(409);
  });
});

test("the reviewing admin must still be able to edit the draft", async () => {
  await withCleanup(async (store, read, send, reviewer) => {
    await social(store, "draft", "draft");
    const original = await store.stored("social-post", "draft");
    const action = {
      action: "replace-attachment",
      ticket: await draftTicket(read),
      confirmed: true,
    };
    reviewer.id = "another-admin";
    expect((await send(action)).status).toBe(409);
    reviewer.id = "admin";
    reviewer.canEdit = false;
    expect((await send(action)).status).toBe(409);
    expect(
      pageSchema.parse(await (await read()).json()).protected[0]?.uses,
    ).toEqual([{ id: "draft" }]);
    expect(await store.stored("social-post", "draft")).toEqual(original);
  });
});

test.each(["published", "edited", "replacement"])(
  "refuses an attachment swap after a concurrent change: %s",
  async (change) => {
    await withCleanup(async (store, read, send) => {
      await social(store, "draft", "draft");
      const ticket = await draftTicket(read);
      const post = await store.service.getEntityRaw({
        entityType: "social-post",
        id: "draft",
        visibilityScope: "shared",
      });
      if (!post) throw new Error("Missing draft");
      if (change === "replacement")
        await store.service.deleteEntity({
          entityType: "document",
          id: "annual-report-v3",
        });
      else
        await store.service.updateEntity({
          entity: {
            ...post,
            ...(change === "edited"
              ? { content: "Updated draft" }
              : { metadata: { ...post.metadata, status: "published" } }),
          },
        });
      const latest = await store.stored("social-post", "draft");
      expect(
        (await send({ action: "replace-attachment", ticket, confirmed: true }))
          .status,
      ).toBe(409);
      expect(await store.stored("social-post", "draft")).toEqual(latest);
    });
  },
);
