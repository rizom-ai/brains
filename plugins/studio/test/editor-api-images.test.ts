import { createTempDataDir, type MockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { BaseEntity, WebRouteDefinition } from "@brains/plugins";
import { baseEntitySchema } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { type StudioPlugin } from "./studio-plugins";
import {
  TestAdapter,
  createEditorTestShell,
  createSessionCookie,
  registerPlugin,
  findRoute,
  apiRequest,
  expectLaterSaveRefused,
} from "./editor-api-fixture";

describe("studio image previews", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );

  async function previewShell(
    content: (shell: MockShell) => Promise<string>,
    metadata: Record<string, unknown> = {},
  ): Promise<{ route: WebRouteDefinition; cookie: string }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    await shell.getEntityService().createEntity({
      entity: {
        id: "cover",
        entityType: "image",
        content: await content(shell),
        metadata,
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    return {
      route: findRoute(plugin, "/studio/api/images"),
      cookie: await createSessionCookie(shell),
    };
  }

  it("streams an asset-backed image with its media type", async () => {
    const { route, cookie } = await previewShell(
      async (shell) => (await shell.getEntityService().stageAsset(png)).ref,
      { mediaType: "image/png", sizeBytes: png.byteLength },
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it("lists the brain's images, newest first, with their titles and alt text", async () => {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const store = async (
      id: string,
      updated: string,
      metadata: Record<string, unknown>,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "image",
          content: (await shell.getEntityService().stageAsset(png)).ref,
          metadata: { mediaType: "image/png", ...metadata },
          visibility: id === "ledger" ? "shared" : "public",
          created: updated,
          updated,
        },
      });
    };
    await store("sensor-wall", "2026-07-01T00:00:00.000Z", {
      title: "Sensor wall",
      alt: "Rows of sensors on a brick wall",
      altSource: "owner",
    });
    await store("ledger", "2026-07-03T00:00:00.000Z", { title: "Ledger" });
    const plugin = await registerPlugin(shell);
    const cookie = await createSessionCookie(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/image-library",
    ).handler(apiRequest("/studio/api/image-library?limit=10", { cookie }));
    const publicPicker = await findRoute(
      plugin,
      "/studio/api/image-library",
    ).handler(
      apiRequest("/studio/api/image-library?limit=10&scope=public", { cookie }),
    );
    expect(await publicPicker.json()).toMatchObject({
      total: 1,
      images: [{ id: "sensor-wall" }],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      total: 2,
      images: [
        {
          id: "ledger",
          title: "Ledger",
          alt: "",
          altSource: "fallback",
          updated: "2026-07-03T00:00:00.000Z",
        },
        {
          id: "sensor-wall",
          title: "Sensor wall",
          alt: "Rows of sensors on a brick wall",
          altSource: "owner",
          updated: "2026-07-01T00:00:00.000Z",
        },
      ],
    });
  });

  it("serves a row's thumbnail small, never the full image", async () => {
    const wide = Buffer.from(
      await new Bun.Image(png).resize(400, 200).png().bytes(),
    );
    const { route, cookie } = await previewShell(
      async (shell) => (await shell.getEntityService().stageAsset(wide)).ref,
      { mediaType: "image/png", sizeBytes: wide.byteLength },
    );

    const thumbnail = await route.handler(
      apiRequest("/studio/api/images?id=cover&width=160", { cookie }),
    );
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers.get("Content-Type")).toBe("image/webp");
    expect(thumbnail.headers.get("Cache-Control")).toBe("no-store");
    const bytes = new Uint8Array(await thumbnail.arrayBuffer());
    expect(await new Bun.Image(bytes).metadata()).toMatchObject({
      width: 160,
      height: 80,
    });
    // Only the thumbnail size is served; any other width is refused.
    const other = await route.handler(
      apiRequest("/studio/api/images?id=cover&width=1200", { cookie }),
    );
    expect(other.status).toBe(400);
  });

  it("serves a legacy inline image as bytes", async () => {
    const { route, cookie } = await previewShell(
      async () => `data:image/png;base64,${png.toString("base64")}`,
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(png);
  });

  it("serves a restricted image's bytes to no lesser session, even through a public twin", async () => {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const asset = await shell.getEntityService().stageAsset(png);
    for (const [id, visibility] of [
      ["private-cover", "restricted"],
      ["public-twin", "public"],
    ] as const) {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType: "image",
          content: asset.ref,
          metadata: { mediaType: "image/png", sizeBytes: png.byteLength },
          visibility,
          created: "2026-07-01T00:00:00.000Z",
          updated: "2026-07-01T00:00:00.000Z",
        },
      });
    }
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/images");
    const authPlugin = authServicePlugin({
      storageDir: await createTempDataDir("brains-studio-preview-scope-"),
    });
    await authPlugin.register(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const sessions = await Promise.all(
      (["trusted", "public"] as const).map(async (role) => {
        const user = await auth.createUser({
          displayName: role,
          role,
          status: "active",
        });
        return (await auth.createAuthSession(user.userId)).cookie;
      }),
    );

    // The trusted session is admitted: it previews the public twin.
    const [trustedCookie] = sessions;
    const twin = await route.handler(
      apiRequest("/studio/api/images?id=public-twin", {
        cookie: trustedCookie ?? "",
      }),
    );
    expect(twin.status).toBe(200);

    for (const cookie of sessions) {
      const hidden = await route.handler(
        apiRequest("/studio/api/images?id=private-cover", { cookie }),
      );
      expect(hidden.status).not.toBe(200);
      const byRef = await route.handler(
        apiRequest(`/studio/api/images?id=${encodeURIComponent(asset.ref)}`, {
          cookie,
        }),
      );
      expect(byRef.status).not.toBe(200);
    }
  });

  it("refuses content that is not an image", async () => {
    const { route, cookie } = await previewShell(
      async () => "javascript:alert(1)",
    );

    const response = await route.handler(
      apiRequest("/studio/api/images?id=cover", { cookie }),
    );

    expect(response.status).toBe(404);
  });
});

describe("studio image details", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );

  async function detailsShell(): Promise<{
    shell: MockShell;
    plugin: StudioPlugin;
    cookie: string;
    ref: string;
  }> {
    const shell = createEditorTestShell();
    shell.getEntityRegistry().registerEntityType(
      "image",
      baseEntitySchema,
      new TestAdapter({
        entityType: "image",
        frontmatterSchema: z.object({}),
        hasBody: false,
      }),
    );
    const { ref } = await shell.getEntityService().stageAsset(png);
    await shell.getEntityService().createEntity({
      entity: {
        id: "harbor",
        entityType: "image",
        content: ref,
        metadata: {
          title: "Harbor",
          alt: "Fishing boats moored at dawn",
          altSource: "generated",
          mediaType: "image/png",
          sizeBytes: png.byteLength,
        },
        visibility: "public",
        created: "2026-07-01T00:00:00.000Z",
        updated: "2026-07-01T00:00:00.000Z",
      },
    });
    const plugin = await registerPlugin(shell);
    return { shell, plugin, cookie: await createSessionCookie(shell), ref };
  }

  it("reads an image's title and alt text, and who wrote it", async () => {
    const { plugin, cookie } = await detailsShell();

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
    ).handler(apiRequest("/studio/api/image-details?id=harbor", { cookie }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      id: "harbor",
      title: "Harbor",
      alt: "Fishing boats moored at dawn",
      altSource: "generated",
    });
  });

  it("names the entries an image is used in: as a cover or in a body", async () => {
    const { shell, plugin, cookie } = await detailsShell();
    const store = async (
      entityType: string,
      id: string,
      content: string,
    ): Promise<void> => {
      await shell.getEntityService().createEntity({
        entity: {
          id,
          entityType,
          content,
          metadata: {},
          visibility: "public",
          created: "2026-07-02T00:00:00.000Z",
          updated: "2026-07-02T00:00:00.000Z",
        },
      });
    };
    await store(
      "post",
      "harbor-essay",
      "---\ntitle: Harbor essay\ncoverImageId: harbor\n---\nAt dawn.",
    );
    await store(
      "note",
      "dawn-notes",
      "---\ntitle: Dawn notes\n---\n![Boats](entity://image/harbor)",
    );
    // Mentioning the word is not using the image.
    await store(
      "note",
      "harbor-word",
      "---\ntitle: Harbor word\n---\nThe harbor was quiet.",
    );

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
    ).handler(apiRequest("/studio/api/image-details?id=harbor", { cookie }));
    const { usedIn } = z
      .object({
        usedIn: z.array(
          z.object({ entityType: z.string(), id: z.string() }).loose(),
        ),
      })
      .parse(await response.json());

    expect(
      usedIn.map((entry) => `${entry.entityType}/${entry.id}`).sort(),
    ).toEqual(["note/dawn-notes", "post/harbor-essay"]);
  });

  it("saves a title and alt text as the owner's, keeping the bytes", async () => {
    const { shell, plugin, cookie, ref } = await detailsShell();
    const read = await findRoute(plugin, "/studio/api/image-details").handler(
      apiRequest("/studio/api/image-details?id=harbor", { cookie }),
    );
    const { version } = z
      .object({ version: z.string() })
      .parse(await read.json());

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Our harbor",
          alt: "Our harbor, the morning we left",
          baseVersion: version,
        },
      }),
    );

    expect(response.status).toBe(200);
    const stored = await shell.getEntityService().getEntityRaw({
      entityType: "image",
      id: "harbor",
      visibilityScope: "restricted",
      source: true,
    });
    expect(stored?.content).toBe(ref);
    expect(stored?.metadata).toMatchObject({
      title: "Our harbor",
      alt: "Our harbor, the morning we left",
      altSource: "owner",
      mediaType: "image/png",
    });
  });

  it.each(["generated", undefined])(
    "leaves who wrote the alt text (%s) as it is when only the title changes",
    async (altSource) => {
      const { shell, plugin, cookie } = await detailsShell();
      const harbor = (): Promise<BaseEntity | null> =>
        shell.getEntityService().getEntityRaw({
          entityType: "image",
          id: "harbor",
          visibilityScope: "restricted",
          source: true,
        });
      const image = await harbor();
      if (!image) throw new Error("No image");
      const { altSource: _written, ...metadata } = image.metadata;
      await shell.getEntityService().updateEntity({
        entity: {
          ...image,
          metadata: { ...metadata, ...(altSource && { altSource }) },
        },
      });

      const response = await findRoute(
        plugin,
        "/studio/api/image-details",
        "PUT",
      ).handler(
        apiRequest("/studio/api/image-details", {
          cookie,
          method: "PUT",
          body: {
            id: "harbor",
            title: "Our harbor",
            alt: "Fishing boats moored at dawn",
          },
        }),
      );

      expect(response.status).toBe(200);
      const stored = await harbor();
      expect(stored?.metadata["title"]).toBe("Our harbor");
      expect(stored?.metadata["altSource"]).toBe(altSource);
    },
  );

  it("refuses the later of two saves of the same title and alt text", async () => {
    await expectLaterSaveRefused(await detailsShell(), {
      type: "image",
      id: "harbor",
      text: "alt",
    });
  });

  it("refuses a save made against an older version of the image", async () => {
    const { plugin, cookie } = await detailsShell();

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Harbor",
          alt: "Boats",
          baseVersion: "stale",
        },
      }),
    );

    expect(response.status).toBe(409);
  });

  it("reports a save that another writer overtook before the write", async () => {
    const { shell, plugin, cookie } = await detailsShell();
    const service = shell.getEntityService();
    const read = (): ReturnType<typeof service.getEntityRaw> =>
      service.getEntityRaw({
        entityType: "image",
        id: "harbor",
        visibilityScope: "restricted",
        source: true,
      });
    const opened = await read();
    if (!opened) throw new Error("The image is missing");
    const { version } = z
      .object({ version: z.string() })
      .parse(
        await (
          await findRoute(plugin, "/studio/api/image-details").handler(
            apiRequest("/studio/api/image-details?id=harbor", { cookie }),
          )
        ).json(),
      );
    const update = service.updateEntity.bind(service);
    // Someone retitles the image between this save's check and its write.
    service.updateEntity = async (
      request,
    ): ReturnType<typeof service.updateEntity> => {
      await update({
        entity: {
          ...opened,
          metadata: { ...opened.metadata, title: "Theirs" },
        },
        options: { contentForm: "document" },
      });
      return update(request);
    };

    const response = await findRoute(
      plugin,
      "/studio/api/image-details",
      "PUT",
    ).handler(
      apiRequest("/studio/api/image-details", {
        cookie,
        method: "PUT",
        body: {
          id: "harbor",
          title: "Harbor",
          alt: "Boats",
          baseVersion: version,
        },
      }),
    );

    const current = await read();
    if (!current) throw new Error("The image is missing");
    expect(response.status).toBe(409);
    expect(current.metadata).toMatchObject({ title: "Theirs" });
    expect(await response.json()).toEqual({
      error:
        "This image changed since it was opened. Reload to review before saving again.",
      currentContentHash: current.contentHash,
    });
  });
});
