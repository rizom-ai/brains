import { describe, expect, it } from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import type {
  BaseEntity,
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createStudioCleanupWorkspace } from "../src/cleanup-workspace";
import { studioContextOn } from "./studio-plugins";

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "fixture",
  actor: { kind: "user", userId: "fixture" },
  userPermissionLevel: "admin",
  visibilityScope: "shared",
  isAnchor: false,
};

async function workspaceFor(
  entries: BaseEntity[],
): Promise<StudioWorkspaceRegistration> {
  const context = await studioContextOn(createMockShell());
  return createStudioCleanupWorkspace({
    ...context,
    entityService: {
      ...context.entityService,
      getEntityTypes: () => [
        ...new Set(entries.map((entry) => entry.entityType)),
      ],
      listEntities: async ({ entityType, options }) => {
        expect(options?.filter?.visibilityScope).toBe(admin.visibilityScope);
        expect(options?.sortFields).toEqual([
          { field: "created", direction: "desc" },
        ]);
        const filter = options?.filter?.metadata ?? {};
        return entries
          .filter(
            (entry) =>
              entry.entityType === entityType &&
              entry.visibility !== "restricted" &&
              Object.entries(filter).every(
                ([key, value]) => value === entry.metadata[key],
              ),
          )
          .sort((a, b) => b.created.localeCompare(a.created));
      },
    },
    shapes: { ...context.shapes, displayTitle: (entry) => entry.id },
  });
}

function render(
  id: string,
  day: number,
  metadata: Record<string, unknown> = {},
): BaseEntity {
  return createTestEntity("document", {
    id,
    created: `2026-01-0${day}T00:00:00Z`,
    content: "asset:pdf",
    metadata: {
      filename: `${id}.pdf`,
      mimeType: "application/pdf",
      status: "draft",
      sourceEntityType: "deck",
      sourceEntityId: "launch",
      attachmentType: "carousel",
      ...metadata,
    },
  });
}

describe("Brain → Cleanup", () => {
  it("is read-only, admin-only and empty without relevant types", async () => {
    const workspace = await workspaceFor([]);
    expect(workspace.section).toBe("brain");
    expect(workspace.actionHandler).toBeUndefined();
    expect(await workspace.accessHandler(admin)).toBe(true);
    expect(
      await workspace.accessHandler({
        ...admin,
        userPermissionLevel: "trusted",
      }),
    ).toBe(false);
    expect(await workspace.dataProvider(admin)).toMatchObject({
      view: { blocks: [{ type: "query" }, { type: "list", items: [] }] },
    });
  });

  it("only pairs strictly earlier completed renders of the same source and attachment in scope", async () => {
    const workspace = await workspaceFor([
      { ...render("first", 1), updated: "2026-02-01T00:00:00Z" },
      render("other-format", 1, { attachmentType: "print" }),
      render("other-source", 1, { sourceEntityId: "other" }),
      render("other-type", 1, { sourceEntityType: "post" }),
      render("second", 2),
      render("latest", 3, { origin: "rendered" }),
      render("tied", 3),
      render("uploaded", 4, { origin: "uploaded" }),
      render("pending", 5, { status: "pending" }),
      render("failed-with-bytes", 6, { status: "failed" }),
      { ...render("empty", 7), content: "" },
      { ...render("hidden", 8), visibility: "restricted" },
    ]);
    const links = [
      {
        label: "Newer render",
        target: { kind: "entity", entityType: "document", id: "latest" },
      },
    ];
    expect(await workspace.dataProvider(admin)).toMatchObject({
      view: {
        blocks: [
          { type: "query" },
          {
            items: [
              { link: { id: "second" }, links },
              { link: { id: "first" }, links },
            ],
          },
        ],
      },
    });
  });

  it("separates empty failed stubs from failed publications and edited records", async () => {
    const failed = (type: string, content: string): BaseEntity =>
      createTestEntity(type, {
        id: type,
        content,
        metadata: {
          title: "Intro",
          status: "failed",
          error: "private diagnostic",
        },
        created: "2026-01-01T00:00:00Z",
      });
    const workspace = await workspaceFor([
      failed("post", "An article the publisher could not deliver."),
      failed("note", "A later edit"),
      failed("newsletter", "---\nstatus: failed\n---\n"),
      failed("deck", "# Intro\n\n---\n"),
      failed("image", ""),
      failed("other", ""),
      { ...render("failed-file", 2, { status: "failed" }), content: "" },
      createTestEntity("insight", { metadata: { status: "active" } }),
      createTestEntity("decision", {
        id: "old",
        metadata: { status: "superseded" },
      }),
    ]);
    const data = await workspace.dataProvider(admin, { reason: "failed" });
    expect(data).toMatchObject({
      view: {
        blocks: [
          { type: "query" },
          {
            items: [
              { title: "failed-file" },
              { title: "newsletter" },
              { title: "deck" },
              { title: "image" },
            ],
          },
        ],
      },
    });
    expect(JSON.stringify(data)).not.toContain("private diagnostic");
    expect(
      await workspace.dataProvider(admin, { reason: "superseded" }),
    ).toMatchObject({
      view: {
        blocks: [
          { type: "query" },
          { items: [{ link: { entityType: "decision", id: "old" } }] },
        ],
      },
    });
  });

  it("lists historical notes and documents independently of processing status", async () => {
    const workspace = await workspaceFor([
      createTestEntity("note", { id: "old", metadata: { superseded: true } }),
      createTestEntity("note", { id: "current" }),
      render("previous", 1, { superseded: true }),
    ]);
    expect(
      await workspace.dataProvider(admin, { reason: "superseded" }),
    ).toMatchObject({
      view: {
        blocks: [
          { type: "query" },
          {
            items: expect.arrayContaining([
              expect.objectContaining({ title: "old" }),
              expect.objectContaining({ title: "previous" }),
            ]),
          },
        ],
      },
    });
  });

  it("pages the combined list without losing records beyond the first page", async () => {
    const entries = Array.from({ length: 51 }, (_, i) =>
      createTestEntity("insight", {
        id: `idea-${i}`,
        created: "2026-01-01T00:00:00Z",
        metadata: { status: "superseded" },
      }),
    );
    const workspace = await workspaceFor(entries);
    expect(await workspace.dataProvider(admin, { offset: "50" })).toMatchObject(
      {
        view: {
          blocks: [
            { pagination: { offset: 50, limit: 50, total: 51 } },
            { items: [{ title: "idea-50" }] },
          ],
        },
      },
    );
  });
});
