import { test, expect } from "bun:test";
import documentPackage from "@brains/document-plugin";
import notePackage from "@brains/note";
import {
  createEditorRoutes,
  studioContextOn,
  StudioWorkspaceRegistry,
} from "@brains/studio/test";
import { z } from "@brains/utils/zod";
import { declaredEntityStore } from "./helpers/declared-entity-store";
import { declaredType } from "./helpers/declared-type";
import { PDF, pdfDataUrl } from "./helpers/binary-asset-fixture";

test("Studio Cleanup keeps a newly linked document, removes the other selection and preserves both the draft and the replacement", async () => {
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
    },
  );
  try {
    const context = await studioContextOn(store.shell);
    const url = new URL("https://studio.test/studio/api/cleanup");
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
    }).filter((r) => r.path === url.pathname);
    const read = routes.find((r) => r.method === "GET");
    const remove = routes.find((r) => r.method === "POST");
    if (!read || !remove) throw new Error("Missing cleanup routes");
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
    const { copies } = z
      .object({ copies: z.array(z.object({ ticket: z.uuid() })) })
      .parse(await (await read.handler(new Request(url))).json());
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
    const response = await remove.handler(
      new Request(url, {
        method: "POST",
        headers: { origin: url.origin, "content-type": "application/json" },
        body: JSON.stringify({
          action: "remove",
          confirmed: true,
          tickets: copies.map((row) => row.ticket),
        }),
      }),
    );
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
    expect(await (await read.handler(new Request(url))).json()).toMatchObject({
      copies: [],
      protected: [{ uses: [{ entityType: "note", id: "draft" }] }],
    });
  } finally {
    await store.close();
  }
});
