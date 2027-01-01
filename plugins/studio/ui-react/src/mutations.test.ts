import { describe, expect, it } from "bun:test";
import type { FetchLike } from "@brains/utils/fetch-like";
import { ApiError, StudioApi } from "./api";
import { writingImage } from "./writing-images";
import {
  removeEntity,
  runDeclarativeWorkspaceAction,
  saveEntity,
  uploadImage,
} from "./mutations";

// The functions under test are handed a client built on delegatingFetch,
// which reads the per-test handler at call time, so the global fetch is never
// touched and there is nothing to restore.
type StubHandler = (url: string, options: RequestInit) => Promise<Response>;
let fetchFn: FetchLike = () =>
  Promise.reject(new Error("fetch called without a stub"));
const delegatingFetch: FetchLike = (input, init) => fetchFn(input, init);
const studioApi = new StudioApi({
  basePath: "/studio",
  fetch: delegatingFetch,
});

function stubFetch(handler: StubHandler): void {
  fetchFn = (input, init): Promise<Response> =>
    handler(String(input), init ?? {});
}

describe("declarative Studio workspace mutation", () => {
  it("posts the normalized action id and JSON input", async () => {
    let payload: unknown;
    stubFetch(async (_url, options) => {
      payload = JSON.parse(String(options.body));
      return Response.json({ result: { refreshed: "saved-1" } });
    });

    const result = await runDeclarativeWorkspaceAction(studioApi, {
      workspaceId: "@fixture/reading-operator:reading-operator:library",
      action: {
        actionId: "refresh",
        label: "Refresh",
        input: { id: "saved-1" },
      },
    });

    expect(payload).toEqual({
      id: "@fixture/reading-operator:reading-operator:library",
      action: { actionId: "refresh", input: { id: "saved-1" } },
    });
    expect(result).toEqual({ refreshed: "saved-1" });
  });

  it("carries host-owned prepared confirmation phases", async () => {
    const payloads: unknown[] = [];
    stubFetch(async (_url, options) => {
      payloads.push(JSON.parse(String(options.body)));
      return Response.json({ result: { success: true } });
    });
    const action = {
      actionId: "publish",
      label: "Publish",
      input: { entityType: "post", entityId: "post-1" },
    };

    await runDeclarativeWorkspaceAction(studioApi, {
      workspaceId: "content-pipeline:publishing",
      action: { ...action, invocation: { mode: "prepare" } },
    });
    await runDeclarativeWorkspaceAction(studioApi, {
      workspaceId: "content-pipeline:publishing",
      action: {
        ...action,
        invocation: { mode: "execute", token: "confirmation-token" },
      },
    });

    expect(payloads).toEqual([
      {
        id: "content-pipeline:publishing",
        action: {
          actionId: "publish",
          input: { entityType: "post", entityId: "post-1" },
          mode: "prepare",
        },
      },
      {
        id: "content-pipeline:publishing",
        action: {
          actionId: "publish",
          input: { entityType: "post", entityId: "post-1" },
          mode: "execute",
          confirmationToken: "confirmation-token",
        },
      },
    ]);
  });
});

describe("Studio upload mutation", () => {
  it("binds new images to the narrower audience, refusing group-only creation before transport", async () => {
    const saved = {
      entityType: "note",
      id: "n",
      body: "",
      frontmatter: { visibility: "shared" },
      contentHash: "a",
      created: "",
      updated: "",
    };
    const audiences: string[] = [];
    stubFetch(async (_url, options) => {
      if (!(options.body instanceof FormData))
        throw new Error("Missing multipart form");
      audiences.push(String(options.body.get("visibility")));
      expect(options.body.get("writingType")).toBe("note");
      expect(options.body.get("writingId")).toBe("n");
      return Response.json({ entityId: "image" });
    });
    const file = new File(["pixels"], "a.png", { type: "image/png" });
    for (const visibility of ["public", "restricted"])
      await uploadImage(
        studioApi,
        file,
        writingImage("note", saved, { visibility }),
      );
    expect(
      writingImage("note", undefined, { visibility: "public" }).visibility,
    ).toBe("public");
    expect(writingImage("note", undefined, {}).visibility).toBe("restricted");
    await expect(
      uploadImage(
        studioApi,
        file,
        writingImage("note", undefined, {
          visibility: "shared",
          forGroup: "Board",
        }),
      ),
    ).rejects.toThrow("limited to this group");
    expect(audiences).toEqual(["shared", "restricted"]);
  });

  it("posts the selected file once as multipart form data", async () => {
    let requests = 0;
    let method: string | undefined;
    let body: BodyInit | null | undefined;
    stubFetch(async (_url, options) => {
      requests += 1;
      method = options.method;
      body = options.body;
      return Response.json({ entityId: "image-cover", jobId: "job-upload" });
    });
    const file = new File(["pixels"], "cover.png", { type: "image/png" });

    const result = await uploadImage(studioApi, file);

    if (!(body instanceof FormData)) throw new Error("Expected FormData body");
    const uploaded = body.get("file");
    if (!(uploaded instanceof File)) throw new Error("Expected uploaded file");
    expect(method).toBe("POST");
    expect(uploaded.name).toBe("cover.png");
    expect(uploaded.type).toBe("image/png");
    expect(await uploaded.text()).toBe("pixels");
    expect(result).toEqual({ entityId: "image-cover", jobId: "job-upload" });
    expect(requests).toBe(1);
  });
});

describe("Studio delete mutation", () => {
  it("deletes the identified entity exactly once", async () => {
    let requestedUrl = "";
    let method: string | undefined;
    let payload: unknown;
    stubFetch(async (url, options) => {
      requestedUrl = url;
      method = options.method;
      payload = JSON.parse(String(options.body));
      return Response.json({ deleted: true });
    });

    const result = await removeEntity(studioApi, {
      entityType: "field note",
      id: "day/one",
      baseContentHash: "hash-day-one",
    });

    expect(requestedUrl).toBe(
      "/studio/api/entities?type=field%20note&id=day%2Fone",
    );
    expect(method).toBe("DELETE");
    expect(payload).toEqual({
      confirmed: true,
      baseContentHash: "hash-day-one",
    });
    expect(result).toEqual({ deleted: true });
  });
});

describe("Studio save mutation", () => {
  it("preserves the pinned content-hash precondition on updates", async () => {
    let method: string | undefined;
    let payload: unknown;
    stubFetch(async (_url, options) => {
      method = options.method;
      payload = JSON.parse(String(options.body));
      return Response.json({
        entityId: "field-notes",
        jobId: "job-1",
        skipped: true,
      });
    });

    const result = await saveEntity(studioApi, {
      kind: "update",
      entityType: "post",
      id: "field-notes",
      frontmatter: { title: "Notes from the rhizome" },
      body: "Unchanged body",
      baseContentHash: "hash-when-opened",
    });

    expect(method).toBe("PUT");
    expect(payload).toEqual({
      entityType: "post",
      id: "field-notes",
      frontmatter: { title: "Notes from the rhizome" },
      body: "Unchanged body",
      baseContentHash: "hash-when-opened",
    });
    expect(result.skipped).toBe(true);
  });

  it("creates through the same mutation without an invented precondition", async () => {
    let method: string | undefined;
    let payload: unknown;
    stubFetch(async (_url, options) => {
      method = options.method;
      payload = JSON.parse(String(options.body));
      return Response.json({ entityId: "new-note", jobId: "job-2" });
    });

    await saveEntity(studioApi, {
      kind: "create",
      entityType: "post",
      frontmatter: { title: "New note" },
    });

    expect(method).toBe("POST");
    expect(payload).toEqual({
      entityType: "post",
      frontmatter: { title: "New note" },
    });
  });
});

describe("saving a draft the brain refused before", () => {
  const input = {
    kind: "update",
    entityType: "note",
    id: "harbor",
    frontmatter: {},
    body: "The newest text",
    baseContentHash: "hash-2",
    refusedSaves: ["first", "second"],
  } as const;
  const save = (
    settle: (conflictId: string) => Response,
    stored = Response.json({ entityId: "harbor", jobId: "1", skipped: false }),
  ): { requests: string[]; result: ReturnType<typeof saveEntity> } => {
    const requests: string[] = [];
    stubFetch(async (url, options) => {
      const { conflictId, action } = JSON.parse(String(options.body));
      requests.push([url, conflictId, action].filter(Boolean).join(" "));
      return url.endsWith("/conflicts") ? settle(conflictId) : stored;
    });
    return {
      requests,
      result: saveEntity(studioApi, {
        ...input,
        refusedSaves: [...input.refusedSaves],
      }),
    };
  };

  it("drops its older texts from the Inbox once the newest is stored", async () => {
    const { requests, result } = save(() => Response.json({ resolved: true }));
    expect(await result).toEqual({
      entityId: "harbor",
      jobId: "1",
      skipped: false,
    });
    expect(requests).toEqual([
      "/studio/api/entities",
      "/studio/api/conflicts first keep-current",
      "/studio/api/conflicts second keep-current",
    ]);
  });

  it("keeps them while the newest is not stored", async () => {
    const { requests, result } = save(
      () => Response.json({ resolved: true }),
      Response.json({ error: "Changed again" }, { status: 409 }),
    );
    const refused = await result.then(
      () => null,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(ApiError);
    expect(requests).toEqual(["/studio/api/entities"]);
  });

  it("says when one is left, not when someone settled it first", async () => {
    const gone = save(() =>
      Response.json({ error: "No longer exists" }, { status: 409 }),
    );
    expect((await gone.result).refusedSavesLeft).toBeUndefined();
    const failed = save((conflictId) =>
      conflictId === "first"
        ? Response.json({ error: "Unavailable" }, { status: 503 })
        : Response.json({ resolved: true }),
    );
    expect((await failed.result).refusedSavesLeft).toBe(true);
  });
});

describe("saving an entry with its language versions", () => {
  it("writes each changed version after the entry, and names the ones refused", async () => {
    const requests: Array<[string, string, unknown]> = [];
    stubFetch(async (url, options) => {
      const body = JSON.parse(String(options.body));
      requests.push([String(options.method), url, body]);
      if (url.endsWith("/translations") && body.language === "fr")
        return Response.json(
          {
            error: "Invalid translation",
            issues: [{ path: ["title"], message: "A translation is a text." }],
          },
          { status: 400 },
        );
      return Response.json(
        url.endsWith("/translations")
          ? { entityId: `quiz:brand-test:${body.language}` }
          : { entityId: "brand-test", jobId: "", skipped: true },
      );
    });

    const result = await saveEntity(studioApi, {
      kind: "update",
      entityType: "quiz",
      id: "brand-test",
      frontmatter: { title: "Brand test" },
      baseContentHash: "hash-1",
      versions: [
        {
          language: "zh-TW",
          texts: { title: "品牌測驗" },
          baseContentHash: "zh-1",
        },
        { language: "fr", texts: { title: "Test" }, baseContentHash: null },
      ],
    });

    expect(requests.map(([method, url]) => `${method} ${url}`)).toEqual([
      "PUT /studio/api/entities",
      "PUT /studio/api/translations",
      "PUT /studio/api/translations",
    ]);
    expect(requests[1]?.[2]).toEqual({
      entityType: "quiz",
      id: "brand-test",
      language: "zh-TW",
      texts: { title: "品牌測驗" },
      baseContentHash: "zh-1",
    });
    expect(result.versionsWritten).toBe(1);
    expect(result.versionErrors).toEqual([
      { language: "fr", message: "title: A translation is a text." },
    ]);
  });

  it("writes only the versions when the entry is unchanged", async () => {
    const urls: string[] = [];
    stubFetch(async (url) => {
      urls.push(url);
      return Response.json({ entityId: "quiz:brand-test:fr" });
    });
    const result = await saveEntity(studioApi, {
      kind: "update",
      entityType: "quiz",
      id: "brand-test",
      frontmatter: { title: "Brand test" },
      baseContentHash: "hash-1",
      versions: [
        { language: "fr", texts: { title: "Test" }, baseContentHash: null },
      ],
      entryUnchanged: true,
    });
    expect(urls).toEqual(["/studio/api/translations"]);
    expect(result).toMatchObject({ skipped: true, versionsWritten: 1 });
  });

  it("writes no version when the entry is refused", async () => {
    const urls: string[] = [];
    stubFetch(async (url) => {
      urls.push(url);
      return Response.json({ error: "Invalid frontmatter" }, { status: 400 });
    });
    const refused = await saveEntity(studioApi, {
      kind: "update",
      entityType: "quiz",
      id: "brand-test",
      frontmatter: {},
      baseContentHash: "hash-1",
      versions: [
        { language: "fr", texts: { title: "Test" }, baseContentHash: null },
      ],
    }).then(
      () => null,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(ApiError);
    expect(urls).toEqual(["/studio/api/entities"]);
  });
});
