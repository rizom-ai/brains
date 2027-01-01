import { describe, expect, it } from "bun:test";
import { authServiceOf } from "@brains/auth-service";
import { type StudioPlugin } from "./studio-plugins";
import {
  entityIdPayloadSchema,
  createEditorTestShell,
  createSessionCookie,
  registerPlugin,
  findRoute,
} from "./editor-api-fixture";

function uploadRequest(
  options: {
    cookie?: string;
    file?: File;
    visibility?: string;
    writing?: { principal: string; id?: string; type?: string };
  } = {},
): Request {
  const form = new FormData();
  if (options.file) form.set("file", options.file);
  if (options.visibility) form.set("visibility", options.visibility);
  if (options.writing) {
    form.set("writingType", options.writing.type ?? "note");
    form.set("principal", options.writing.principal);
    if (options.writing.id) form.set("writingId", options.writing.id);
  }
  return new Request("https://yeehaa.io/studio/api/upload", {
    method: "POST",
    headers: options.cookie
      ? { Cookie: options.cookie, Origin: "https://yeehaa.io" }
      : {},
    body: form,
  });
}

describe("studio editor uploads", () => {
  const pngFile = (): File =>
    new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", {
      type: "image/png",
    });

  it("requires an auth session", async () => {
    const shell = createEditorTestShell();
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ file: pngFile() }));

    expect(response.status).toBe(401);
  });

  it("promotes an uploaded image through the registered upload-save handler", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const seen: Array<{ kind: string; id: string }> = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async (input) => {
        seen.push(input.upload);
        return {
          success: true,
          data: { entityId: "image-42", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie, file: pngFile() }));
    const payload = entityIdPayloadSchema.parse(await response.json());

    expect(response.status).toBe(201);
    expect(payload.entityId).toBe("image-42");
    // The handler received a runtime-upload reference, not raw bytes.
    expect(seen).toHaveLength(1);
    expect(seen[0]?.kind).toBe("upload");
    expect(seen[0]?.id.length).toBeGreaterThan(0);
  });

  it("says which entry an image is uploaded into, and nothing of one in the library or in the brain's own pages", async () => {
    const shell = createEditorTestShell();
    await createSessionCookie(shell);
    const admin = await authServiceOf(
      shell.getAuthRegistry(),
    ).createAuthSession();
    const seen: unknown[] = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async ({ targetEntityType, targetEntityId }) => {
        seen.push([targetEntityType, targetEntityId]);
        return {
          success: true,
          data: { entityId: "picture", status: "created" },
        };
      },
    });
    await shell.getEntityService().createEntity({
      entity: {
        entityType: "note",
        id: "tea",
        content: "Draft",
        metadata: {},
        visibility: "public",
      },
    });
    const plugin = await registerPlugin(shell);
    const upload = async (writing?: {
      id?: string;
      type?: string;
    }): Promise<number> =>
      (
        await findRoute(plugin, "/studio/api/upload", "POST").handler(
          uploadRequest({
            cookie: admin.cookie,
            file: pngFile(),
            visibility: "public",
            ...(writing && {
              writing: { principal: admin.subject, ...writing },
            }),
          }),
        )
      ).status;
    expect(await upload({ id: "tea" })).toBe(201);
    // A new entry has no id yet: the store learns it when it is saved.
    expect(await upload({})).toBe(201);
    expect(await upload()).toBe(201);
    expect(await upload({ type: "site-info" })).toBe(201);
    expect(seen).toEqual([
      ["note", "tea"],
      ["note", undefined],
      [undefined, undefined],
      [undefined, undefined],
    ]);
  });

  it("checks image uploads against the current account and saved entry before staging", async () => {
    const shell = createEditorTestShell();
    await createSessionCookie(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const admin = await auth.createAuthSession();
    const member = await auth.createUser({
      displayName: "Viewer",
      role: "trusted",
      status: "active",
    });
    const trusted = await auth.createAuthSession(member.userId);
    const seen: (string | undefined)[] = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async (input) => {
        seen.push(input.visibility);
        return {
          success: true,
          data: { entityId: "picture", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/upload", "POST");
    const upload = async (
      session: typeof admin,
      visibility: string,
      id?: string,
      principal = session.subject,
    ): Promise<number> =>
      (
        await route.handler(
          uploadRequest({
            cookie: session.cookie,
            file: pngFile(),
            visibility,
            writing: { principal, ...(id && { id }) },
          }),
        )
      ).status;
    await shell.getEntityService().createEntity({
      entity: {
        entityType: "note",
        id: "secret",
        content: "Draft",
        metadata: {},
        visibility: "restricted",
      },
    });
    expect(await upload(admin, "unknown")).toBe(400);
    expect(await upload(admin, "public", "secret", trusted.subject)).toBe(403);
    expect(await upload(admin, "public", "secret")).toBe(409);
    expect(await upload(admin, "shared", "secret")).toBe(409);
    expect(await upload(trusted, "shared", "secret")).toBe(404);
    expect(await upload(trusted, "restricted")).toBe(403);
    expect(await upload(admin, "restricted", "secret")).toBe(201);
    expect(await upload(admin, "restricted")).toBe(201);
    expect(await upload(trusted, "shared")).toBe(201);
    expect(await upload(admin, "public")).toBe(201);
    expect(seen).toEqual(["restricted", "restricted", "shared", "public"]);
  });

  it("checks the document audience before promotion and sets it on the initial write", async () => {
    const shell = createEditorTestShell();
    const admin = await createSessionCookie(shell);
    const auth = authServiceOf(shell.getAuthRegistry());
    const member = await auth.createUser({
      displayName: "Alice",
      role: "trusted",
      status: "active",
    });
    const trusted = (await auth.createAuthSession(member.userId)).cookie;
    const seen: (string | undefined)[] = [];
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      handler: async (input) => {
        seen.push(input.visibility);
        return {
          success: true,
          data: { entityId: "report", status: "created" },
        };
      },
    });
    const plugin = await registerPlugin(shell);
    const route = findRoute(plugin, "/studio/api/upload", "POST");
    const file = new File(["%PDF-1.4"], "report.pdf", {
      type: "application/pdf",
    });
    const upload = async (
      cookie: string,
      visibility: string,
    ): Promise<Response> =>
      route.handler(uploadRequest({ cookie, file, visibility }));
    expect((await upload(admin, "unknown")).status).toBe(400);
    expect((await upload(trusted, "restricted")).status).toBe(403);
    expect((await upload(admin, "restricted")).status).toBe(201);
    expect((await upload(trusted, "shared")).status).toBe(201);
    expect(seen).toEqual(["restricted", "shared"]);
  });

  it("answers a file its type refuses with 422 and the reason, keeping nothing", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/epub+zip"],
      // The file was read and is not what it claims to be.
      handler: async () => ({
        success: false,
        error: "The file is not a PDF or an EPUB",
      }),
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(
      uploadRequest({
        cookie,
        file: new File(["just text"], "fake.epub", {
          type: "application/epub+zip",
        }),
      }),
    );

    // The request is what is wrong, not the brain: a proxy passes it on.
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: "The file is not a PDF or an EPUB",
    });
  });

  it("answers 500, without the reason, when keeping the file fails", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: async () => {
        throw new Error("the disk is full at /var/secret/path");
      },
    });
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie, file: pngFile() }));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Upload promotion failed" });
  });

  it("rejects media types no handler claims", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(
      uploadRequest({
        cookie,
        file: new File(["%PDF-1.4"], "doc.pdf", { type: "application/pdf" }),
      }),
    );

    expect(response.status).toBe(415);
  });

  it("rejects uploads without a file", async () => {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const plugin = await registerPlugin(shell);

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(uploadRequest({ cookie }));

    expect(response.status).toBe(400);
  });
});

describe("studio upload limits", () => {
  const MB = 1024 * 1024;
  const fileOf = (bytes: number, type: string, name: string): File =>
    new File([new Uint8Array(bytes)], name, { type });

  async function limitShell(): Promise<{
    plugin: StudioPlugin;
    cookie: string;
    stored: string[];
  }> {
    const shell = createEditorTestShell();
    const cookie = await createSessionCookie(shell);
    const stored: string[] = [];
    const handler =
      (entityType: string) =>
      async (): Promise<{
        success: true;
        data: { entityId: string; status: "created" };
      }> => {
        stored.push(entityType);
        return { success: true, data: { entityId: "new", status: "created" } };
      };
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "image",
      mediaTypes: ["image/*"],
      handler: handler("image"),
    });
    shell.getEntityRegistry().registerUploadSaveHandler({
      entityType: "document",
      mediaTypes: ["application/pdf"],
      maxBytes: 25 * MB,
      handler: handler("document"),
    });
    return { plugin: await registerPlugin(shell), cookie, stored };
  }

  const upload = async (
    plugin: StudioPlugin,
    cookie: string,
    file: File,
  ): Promise<Response> =>
    findRoute(plugin, "/studio/api/upload", "POST").handler(
      uploadRequest({ cookie, file }),
    );

  it("takes a file up to its type's own limit", async () => {
    const { plugin, cookie, stored } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(12 * MB, "application/pdf", "report.pdf"),
    );

    expect(response.status).toBe(201);
    expect(stored).toEqual(["document"]);
  });

  it("asks the host for room for files and whole entries, and nothing else", async () => {
    const { plugin } = await limitShell();

    expect(
      plugin
        .getWebRoutes()
        .flatMap(({ method, path, maxBodyBytes }) =>
          maxBodyBytes ? [[method, path, maxBodyBytes]] : [],
        ),
    ).toEqual([
      ["POST", "/studio/api/room-files", 24 * MB + 64 * 1024],
      ["POST", "/studio/api/form-trial", 32 * MB],
      ["POST", "/studio/api/form-file", 32 * MB],
      ["PUT", "/studio/api/entities", 32 * MB],
      ["PUT", "/studio/api/translations", 32 * MB],
      ["POST", "/studio/api/entities", 32 * MB],
      ["POST", "/studio/api/upload", 25 * MB + 64 * 1024],
    ]);
  });

  it("refuses a file over its type's limit with 413 and the limit", async () => {
    const { plugin, cookie, stored } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(12 * MB, "image/png", "photo.png"),
    );

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: "This file is too large: the limit is 10 MB.",
    });
    expect(stored).toEqual([]);
  });

  it("refuses a request over the largest limit before reading it", async () => {
    const { plugin, cookie, stored } = await limitShell();
    const request = uploadRequest({
      cookie,
      file: fileOf(1, "application/pdf", "report.pdf"),
    });
    request.headers.set("Content-Length", String(40 * MB));

    const response = await findRoute(
      plugin,
      "/studio/api/upload",
      "POST",
    ).handler(request);

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: "This file is too large: the limit is 25 MB.",
    });
    expect(stored).toEqual([]);
  });

  it("says what is accepted when no type takes the file", async () => {
    const { plugin, cookie } = await limitShell();

    const response = await upload(
      plugin,
      cookie,
      fileOf(8, "application/zip", "bundle.zip"),
    );

    expect(response.status).toBe(415);
  });
});
