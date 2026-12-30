import {
  afterEach,
  describe,
  expect,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
import type { CreateExecutionContext } from "@brains/plugins";
import linkPackage from "@brains/link";
import { createMockProgressReporter } from "@brains/test-utils";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * The declared links on the brain's own entity store: every link stored as
 * the link adapter wrote it, its source flat (sourceRef, sourceLabel) as the
 * next stored form has it, byte for byte (a hand-written file in its own
 * order), whether imported, updated, captured from a request or by its
 * capture job, and the capture queued as the link plugin class queued it.
 */

const stores: DeclaredEntityStore[] = [];
const restores: Array<() => void> = [];
afterEach(async () => {
  for (const restore of restores.splice(0)) restore();
  for (const store of stores.splice(0)) await store.close();
});

let reply: unknown;
let page: { status: number; body: string };

async function store(): Promise<DeclaredEntityStore> {
  const opened = await declaredEntityStore(
    linkPackage,
    "@brains/link",
    "link",
    {
      projectionSourceRole: "supporting",
      retiredFields: ["domain"],
    },
  );
  opened.shell.generateContent = async (): Promise<unknown> => reply;
  reply = {
    success: true,
    error: "",
    title: "Example Page",
    description: "An example.",
    summary: "It explains examples.",
  };
  page = {
    status: 200,
    body: "# Example\n\nSome page text that is long enough.\n\nMore.",
  };
  const fetched = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (): Promise<Response> =>
        new Response(page.body, { status: page.status }),
      { preconnect: globalThis.fetch.preconnect },
    ),
  );
  restores.push(() => fetched.mockRestore());
  stores.push(opened);
  return opened;
}

/** A stored document with its capture time, which the run sets, masked. */
async function stored(
  opened: DeclaredEntityStore,
  id: string,
): Promise<string | undefined> {
  return (await opened.stored("link", id))?.content.replace(
    /capturedAt: '[^']+'/u,
    "capturedAt: <now>",
  );
}

async function imported(
  opened: DeclaredEntityStore,
  id: string,
  markdown: string,
): Promise<string | undefined> {
  await opened.service.createEntityFromMarkdown({
    input: { entityType: "link", id, markdown },
  });
  return (await opened.stored("link", id))?.content;
}

const reordered =
  "---\ntitle: Reordered\nurl: https://example.com/b\nnote: kept\nstatus: published\ncapturedAt: 2025-01-01T00:00:00.000Z\nsource:\n  label: CLI\n  ref: cli:local\ndomain: example.com\n---\n\nSummary\n";

const matrix = {
  interfaceType: "matrix",
  actor: { kind: "user", userId: "u1" },
  userPermissionLevel: "admin",
  channelId: "!room:server",
  channelName: "#eng",
} satisfies CreateExecutionContext;

describe("the declared links on the entity store", () => {
  // Each expected document is what the link adapter stored for it, its
  // source flat.
  test.each([
    [
      "a link in the adapter's order",
      "---\nstatus: draft\ntitle: Example\nurl: https://example.com/a\ndescription: An example.\ncapturedAt: 2025-01-01T00:00:00.000Z\nsource:\n  ref: cli:local\n  label: CLI\n---\nSummary text\n",
      "---\nstatus: draft\ntitle: Example\nurl: 'https://example.com/a'\ndescription: An example.\ncapturedAt: '2025-01-01T00:00:00.000Z'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nSummary text\n",
    ],
    [
      "a hand-written link in its own order",
      reordered,
      "---\ntitle: Reordered\nurl: 'https://example.com/b'\nnote: kept\nstatus: published\ncapturedAt: '2025-01-01T00:00:00.000Z'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nSummary\n",
    ],
    [
      "a pending link without a description or summary",
      "---\nstatus: pending\ntitle: example.com\nurl: https://example.com/c\ncapturedAt: 2025-01-01T00:00:00.000Z\nsource:\n  ref: mcp:local\n  label: MCP\n---\n",
      "---\nstatus: pending\ntitle: example.com\nurl: 'https://example.com/c'\ncapturedAt: '2025-01-01T00:00:00.000Z'\nsourceRef: 'mcp:local'\nsourceLabel: MCP\n---\n\n",
    ],
  ])(
    "stores %s as the link adapter wrote it, its source flat",
    async (_, markdown, content) => {
      const opened = await store();
      expect(await imported(opened, "link-1", markdown)).toBe(content);
    },
  );

  test("keeps a hand-written link's order through an update of its summary", async () => {
    const opened = await store();
    await imported(opened, "reordered", reordered);
    const read = await opened.service.getEntity({
      entityType: "link",
      id: "reordered",
    });
    if (!read) throw new Error("Missing link");
    await opened.service.updateEntity({
      entity: {
        ...read,
        content: read.content.replace("Summary", "Changed summary"),
      },
    });
    expect((await opened.stored("link", "reordered"))?.content).toBe(
      "---\ntitle: Reordered\nurl: 'https://example.com/b'\nnote: kept\nstatus: published\ncapturedAt: '2025-01-01T00:00:00.000Z'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nChanged summary\n",
    );
  });
});

describe("a link captured from a request on the entity store", () => {
  async function intercept(
    opened: DeclaredEntityStore,
    input: Record<string, unknown>,
    caller: CreateExecutionContext = matrix,
  ): Promise<unknown> {
    const interceptor = opened.shell
      .getEntityRegistry()
      .getCreateInterceptor("link");
    if (!interceptor) throw new Error("No link create interceptor");
    return interceptor({ entityType: "link", ...input }, caller);
  }

  test("writes the class's pending link and queues the capture as it did", async () => {
    const opened = await store();
    expect(
      await intercept(opened, { url: "https://example.com/page" }),
    ).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: "example-com-3641c5",
          status: "generating",
          jobId: expect.any(String),
        },
      },
    });
    expect(await stored(opened, "example-com-3641c5")).toBe(
      "---\nstatus: pending\ntitle: example.com\nurl: 'https://example.com/page'\ndescription: ''\ncapturedAt: <now>\nsourceRef: 'matrix:!room:server'\nsourceLabel: '#eng'\n---\n\n",
    );
    const [job] = await opened.shell
      .getJobQueueService()
      .getRecentJobs(undefined, 10);
    expect(job?.type).toBe("link:capture");
    expect(JSON.parse(job?.data ?? "{}")).toEqual({
      entityId: "example-com-3641c5",
      url: "https://example.com/page",
      metadata: {
        interfaceId: "matrix",
        userId: "u1",
        channelId: "!room:server",
        channelName: "#eng",
        timestamp: expect.any(String),
      },
    });
    expect(job?.source).toBe("link");
    expect(job?.metadata).toMatchObject({
      operationType: "data_processing",
      pluginId: "link",
      interfaceType: "matrix",
      requestedByActor: { kind: "user", userId: "u1" },
      requestedByUserId: "u1",
      channelId: "!room:server",
    });
  });

  test("answers a link that exists at another visibility as the class did", async () => {
    const opened = await store();
    await intercept(opened, { url: "https://example.com/page" });
    expect(
      await intercept(opened, {
        url: "https://example.com/page",
        visibility: "restricted",
      }),
    ).toEqual({
      kind: "handled",
      result: {
        success: false,
        error:
          'Existing link visibility "public" does not match requested visibility "restricted".',
      },
    });
  });

  test("saves a full link document as written, and captures one whose id is taken", async () => {
    const opened = await store();
    const document =
      "---\ntitle: Direct\nurl: https://example.com/direct\nstatus: draft\ncapturedAt: 2025-02-02T00:00:00.000Z\nsource:\n  ref: cli:local\n  label: CLI\n---\nDirect summary";
    const cli: CreateExecutionContext = {
      interfaceType: "cli",
      actor: { kind: "user", userId: "u2" },
      userPermissionLevel: "admin",
    };
    expect(
      await intercept(
        opened,
        { content: document, contentForm: "document" },
        cli,
      ),
    ).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: { entityId: "httpsexamplecomdirect", status: "created" },
      },
    });
    expect(await opened.stored("link", "httpsexamplecomdirect")).toMatchObject({
      content:
        "---\ntitle: Direct\nurl: 'https://example.com/direct'\nstatus: draft\ncapturedAt: '2025-02-02T00:00:00.000Z'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nDirect summary\n",
    });
    expect(
      await intercept(
        opened,
        {
          content: document.replace("Direct summary", "Again"),
          contentForm: "document",
        },
        cli,
      ),
    ).toMatchObject({
      result: {
        success: true,
        data: { entityId: "example-com-f25a25", status: "generating" },
      },
    });
  });

  test("stores a full link document that validates byte for byte as written", async () => {
    const opened = await store();
    const document =
      "---\nstatus: published\ntitle: As Written\nurl: 'https://example.com/as-written'\ndescription: Kept.\ncapturedAt: '2025-02-02T00:00:00.000Z'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nWritten summary\n";
    const cli: CreateExecutionContext = {
      interfaceType: "cli",
      actor: { kind: "user", userId: "u2" },
      userPermissionLevel: "admin",
    };
    expect(
      await intercept(
        opened,
        { content: document, contentForm: "document" },
        cli,
      ),
    ).toEqual({
      kind: "handled",
      result: {
        success: true,
        data: { entityId: "httpsexamplecomas-written", status: "created" },
      },
    });
    expect(
      (await opened.stored("link", "httpsexamplecomas-written"))?.content,
    ).toBe(document);
  });

  test("captures the URL of a full link document that does not validate, as the class did", async () => {
    const opened = await store();
    const cli: CreateExecutionContext = {
      interfaceType: "cli",
      actor: { kind: "user", userId: "u2" },
      userPermissionLevel: "admin",
    };
    const answer = await intercept(
      opened,
      {
        contentForm: "document",
        content:
          "---\ntitle: Invalid\nurl: https://example.com/invalid\nstatus: archived\n---\nNot a link's status",
      },
      cli,
    );
    expect(answer).toMatchObject({
      kind: "handled",
      result: {
        success: true,
        data: {
          entityId: expect.stringMatching(/^example-com-/u),
          status: "generating",
        },
      },
    });
    const ids = (await opened.service.listEntities({ entityType: "link" })).map(
      ({ id }) => id,
    );
    expect(ids).not.toContain("httpsexamplecominvalid");
    const [captured] = ids;
    expect(await stored(opened, captured ?? "")).toBe(
      "---\nstatus: pending\ntitle: example.com\nurl: 'https://example.com/invalid'\ndescription: ''\ncapturedAt: <now>\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\n\n",
    );
    const queued = await opened.shell
      .getJobQueueService()
      .getRecentJobs(undefined, 10);
    expect(queued.map((job) => job.type)).toEqual(["link:capture"]);
  });
});

describe("the declared link capture on the entity store", () => {
  async function capture(
    opened: DeclaredEntityStore,
    type: "link:capture" | "link:generation",
    data: unknown,
  ): Promise<unknown> {
    const handler = opened.shell.getJobQueueService().getHandler(type);
    if (!handler) throw new Error(`No ${type}`);
    return handler.process(
      handler.validateAndParse(data),
      "job-under-test",
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }

  test("fills the pending link as a draft, and answers it as captured after", async () => {
    const opened = await store();
    const interceptor = opened.shell
      .getEntityRegistry()
      .getCreateInterceptor("link");
    await interceptor?.(
      { entityType: "link", url: "https://example.com/page" },
      matrix,
    );
    const data = {
      url: "https://example.com/page",
      metadata: {
        interfaceId: "matrix",
        userId: "u1",
        channelId: "!room:server",
        channelName: "#eng",
        timestamp: "2025-01-01T00:00:00.000Z",
      },
    };
    const captured = {
      success: true,
      entityId: "example-com-3641c5",
      title: "Example Page",
      url: "https://example.com/page",
      status: "draft",
    };
    expect(await capture(opened, "link:capture", data)).toEqual(captured);
    expect(await stored(opened, "example-com-3641c5")).toBe(
      "---\nstatus: draft\ntitle: Example Page\nurl: 'https://example.com/page'\ndescription: An example.\ncapturedAt: <now>\nsourceRef: 'matrix:!room:server'\nsourceLabel: '#eng'\n---\nIt explains examples.\n",
    );
    expect(
      await capture(opened, "link:capture", {
        url: "https://example.com/page",
      }),
    ).toEqual(captured);
  });

  /** Another writer changes the pending link while its page is fetched. */
  function duringFetch(change: () => Promise<unknown>): void {
    const fetched = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        async (): Promise<Response> => {
          await change();
          return new Response(page.body, { status: page.status });
        },
        { preconnect: globalThis.fetch.preconnect },
      ),
    );
    restores.push(() => fetched.mockRestore());
  }

  async function request(opened: DeclaredEntityStore): Promise<void> {
    await opened.shell.getEntityRegistry().getCreateInterceptor("link")?.(
      { entityType: "link", url: "https://example.com/page" },
      matrix,
    );
  }

  const url = "https://example.com/page";
  const id = "example-com-3641c5";

  test.each(["it is captured", "its page is gone"])(
    "leaves a link published during the fetch as its owner has it, when %s",
    async (how) => {
      const opened = await store();
      if (how === "its page is gone") page = { status: 404, body: "" };
      await request(opened);
      duringFetch(async () => {
        const read = await opened.service.getEntity({ entityType: "link", id });
        if (!read) throw new Error("Missing link");
        await opened.service.updateEntity({
          entity: {
            ...read,
            content: "My own summary",
            metadata: {
              ...read.metadata,
              status: "published",
              title: "My title",
            },
          },
        });
      });

      expect(await capture(opened, "link:capture", { url })).toEqual({
        success: true,
        entityId: id,
        title: "My title",
        url,
        status: "published",
      });
      const kept = (await opened.stored("link", id))?.content;
      expect(kept).toContain("status: published");
      expect(kept).toContain("My own summary");
    },
  );

  test("does not bring back a link deleted during the fetch", async () => {
    const opened = await store();
    await request(opened);
    duringFetch(() => opened.service.deleteEntity({ entityType: "link", id }));
    expect(await capture(opened, "link:capture", { url })).toMatchObject({
      success: false,
    });
    expect(await opened.stored("link", id)).toBeFalsy();
  });

  test("marks the link failed when the capture breaks off, and captures it when asked again", async () => {
    const opened = await store();
    await request(opened);
    opened.shell.generateContent = async (): Promise<unknown> => {
      throw new Error("The model is out of reach");
    };
    expect(await capture(opened, "link:capture", { url })).toMatchObject({
      success: false,
      error: "The model is out of reach",
    });
    const failed = await opened.service.getEntity({ entityType: "link", id });
    expect(failed?.metadata).toMatchObject({
      status: "failed",
      description: "",
      processingError: "The model is out of reach",
    });
    expect(failed?.content).toBe("");

    const seen: unknown[] = [];
    opened.shell.generateContent = async (): Promise<unknown> => {
      const running = await opened.service.getEntity({
        entityType: "link",
        id,
      });
      seen.push(running?.metadata["status"]);
      return reply;
    };
    expect(await capture(opened, "link:capture", { url })).toMatchObject({
      status: "draft",
    });
    expect(seen).toEqual(["pending"]);
  });

  const hour = 60 * 60 * 1000;
  const clean = (opened: DeclaredEntityStore): Promise<number> =>
    opened.service.expireGenerationStubs(async () => false);

  /** Asked for so long ago that its job should be there, and is not. */
  async function forgotten(opened: DeclaredEntityStore): Promise<void> {
    await request(opened);
    await opened.setCreated("link", id, Date.now() - 2 * hour);
    await clean(opened);
  }

  test("keeps the address of a link whose capture never came, says so, and captures it when asked again", async () => {
    const opened = await store();
    await forgotten(opened);
    expect(
      (await opened.service.getEntity({ entityType: "link", id }))?.metadata,
    ).toMatchObject({
      status: "failed",
      url,
      processingError: expect.stringContaining("never started"),
    });

    setSystemTime(Date.now() + 60 * 24 * hour);
    restores.push(() => setSystemTime());
    expect(await clean(opened)).toBe(0);
    expect((await opened.stored("link", id))?.content).toContain(url);

    await request(opened);
    expect(await capture(opened, "link:capture", { url })).toMatchObject({
      status: "draft",
    });
    const captured = (await opened.stored("link", id))?.content;
    expect(captured).toContain("It explains examples.");
    expect(captured).not.toContain("processingError");
  });

  test("keeps the address of a link the queue refused to capture", async () => {
    const opened = await store();
    const queue = spyOn(
      opened.shell.getJobQueueService(),
      "enqueue",
    ).mockRejectedValue(new Error("The queue is full"));
    restores.push(() => queue.mockRestore());
    await expect(request(opened)).rejects.toThrow("The queue is full");
    expect(
      (await opened.service.getEntity({ entityType: "link", id }))?.metadata,
    ).toMatchObject({
      status: "failed",
      url,
      processingError: "The queue is full",
    });
  });

  test.each(["still waits", "failed"])(
    "makes a link that %s its writer's draft once they write in it",
    async (state) => {
      const opened = await store();
      if (state === "failed") await forgotten(opened);
      else await request(opened);
      const read = await opened.service.getEntity({ entityType: "link", id });
      if (!read) throw new Error("Missing link");

      await opened.service.updateEntity({
        entity: { ...read, content: "My own summary" },
      });

      const written = await opened.service.getEntity({
        entityType: "link",
        id,
      });
      expect(written).toMatchObject({
        content: "My own summary",
        metadata: { status: "draft", url },
      });
      expect(written?.metadata).not.toHaveProperty("processingError");
      expect(await capture(opened, "link:capture", { url })).toMatchObject({
        status: "draft",
      });
      expect((await opened.stored("link", id))?.content).toContain(
        "My own summary",
      );
    },
  );

  /** How a capture can end without a link to keep. */
  const failures: Record<string, (opened: DeclaredEntityStore) => void> = {
    "whose page is gone": () => {
      page = { status: 404, body: "" };
    },
    "whose capture broke off": (opened) => {
      opened.shell.generateContent = async (): Promise<unknown> => {
        throw new Error("The model is out of reach");
      };
    },
    "whose page said too little": () => {
      reply = {
        success: false,
        error: "The page is a login form.",
        title: "",
        description: "",
        summary: "",
      };
    },
  };

  test.each(Object.keys(failures))(
    "keeps the text somebody wrote in a link %s, also when it is asked for again",
    async (how) => {
      const opened = await store();
      const answer = reply;
      const { generateContent } = opened.shell;
      await request(opened);
      failures[how]?.(opened);
      await capture(opened, "link:capture", { url });
      const failed = await opened.service.getEntity({ entityType: "link", id });
      if (!failed) throw new Error("Missing link");
      expect(failed).toMatchObject({
        content: "",
        metadata: {
          status: "failed",
          url,
          processingError: expect.stringMatching(/\S/u),
        },
      });

      await opened.service.updateEntity({
        entity: { ...failed, content: "My own summary" },
      });
      page = { status: 200, body: "# Example\n\nSome page text, back again." };
      reply = answer;
      opened.shell.generateContent = generateContent;
      expect(await capture(opened, "link:capture", { url })).toMatchObject({
        success: true,
        status: "draft",
      });

      const kept = await opened.service.getEntity({ entityType: "link", id });
      expect(kept).toMatchObject({
        content: "My own summary",
        metadata: { status: "draft", url },
      });
      expect(kept?.metadata).not.toHaveProperty("processingError");
    },
  );

  test("keeps the title somebody gave a link when its page is still gone", async () => {
    const opened = await store();
    page = { status: 404, body: "" };
    await request(opened);
    await capture(opened, "link:capture", { url });
    const failed = await opened.service.getEntity({ entityType: "link", id });
    if (!failed) throw new Error("Missing link");
    await opened.service.updateEntity({
      entity: {
        ...failed,
        metadata: { ...failed.metadata, title: "My title" },
      },
    });

    expect(await capture(opened, "link:capture", { url })).toMatchObject({
      status: "failed",
      title: "My title",
    });
  });

  describe("a link that holds the line the brain once wrote in it", () => {
    const line = "Could not capture link: Page not found";
    const waiting = `Pending link capture for ${url}.`;

    /** As it was stored, with this under its header. */
    async function old(
      status: "pending" | "failed",
      description: string,
      body: string,
    ): Promise<DeclaredEntityStore> {
      const opened = await store();
      await request(opened);
      const capturedAt = "2026-01-01T00:00:00.000Z";
      await opened.rewrite(
        "link",
        id,
        `---\nstatus: ${status}\ntitle: example.com\nurl: '${url}'\ndescription: '${description}'\ncapturedAt: '${capturedAt}'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\n${body}\n`,
        JSON.stringify({
          status,
          title: "example.com",
          url,
          description,
          capturedAt,
          source: { ref: "cli:local", label: "CLI" },
        }),
      );
      return opened;
    }

    test.each([
      ["failed", line, line],
      ["pending", "Link capture is in progress.", waiting],
    ] as const)("captures it when it is %s", async (status, about, body) => {
      const opened = await old(status, about, body);
      expect(await capture(opened, "link:capture", { url })).toMatchObject({
        status: "draft",
      });
      expect((await opened.stored("link", id))?.content).toContain(
        "description: An example.\n",
      );
      expect((await opened.stored("link", id))?.content).toEndWith(
        "\n---\nIt explains examples.\n",
      );
    });

    test.each([
      ["failed", line],
      ["pending", "Link capture is in progress."],
    ] as const)(
      "keeps what somebody wrote in its place when it is %s",
      async (status, about) => {
        const opened = await old(status, about, "My own summary");
        expect(await capture(opened, "link:capture", { url })).toEqual({
          success: true,
          entityId: id,
          title: "example.com",
          url,
          status: "draft",
        });
        const kept = await opened.service.getEntity({ entityType: "link", id });
        expect(kept).toMatchObject({
          content: "My own summary",
          metadata: { status: "draft", description: "" },
        });
      },
    );

    test("leaves no old line behind when its page is still gone", async () => {
      const opened = await old("failed", line, line);
      page = { status: 404, body: "" };
      await capture(opened, "link:capture", { url });
      expect(
        await opened.service.getEntity({ entityType: "link", id }),
      ).toMatchObject({
        content: "",
        metadata: {
          status: "failed",
          description: "",
          processingError: `Page not found: ${url}`,
        },
      });
    });
  });

  test("marks an incomplete extraction failed with what it found", async () => {
    const opened = await store();
    reply = {
      success: true,
      error: "",
      title: "",
      description: "",
      summary: "",
    };
    expect(
      await capture(opened, "link:capture", {
        url: "https://example.com/incomplete",
      }),
    ).toEqual({
      success: true,
      entityId: "example-com-61072d",
      title: "example.com",
      url: "https://example.com/incomplete",
      status: "failed",
    });
    expect(await stored(opened, "example-com-61072d")).toBe(
      "---\nstatus: failed\ntitle: example.com\nurl: 'https://example.com/incomplete'\ndescription: ''\ncapturedAt: <now>\nprocessingError: The page gave no title, description or summary.\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\n\n",
    );
  });

  test.each([
    [
      { title: "Example Page", summary: "It explains examples." },
      { title: "Example Page", description: "It explains examples." },
      "The page gave no description.",
    ],
    [
      { description: "An example." },
      { title: "example.com", description: "An example." },
      "The page gave no title or summary.",
    ],
  ])(
    "keeps what an incomplete extraction found out of its text: %j",
    async (found, metadata, processingError) => {
      const opened = await store();
      reply = {
        success: true,
        error: "",
        title: "",
        description: "",
        summary: "",
        ...found,
      };
      await capture(opened, "link:capture", { url });
      expect(
        await opened.service.getEntity({ entityType: "link", id }),
      ).toMatchObject({
        content: "",
        metadata: { ...metadata, status: "failed", processingError },
      });
    },
  );

  test("marks a page out of reach failed with why", async () => {
    const opened = await store();
    page = { status: 404, body: "" };
    expect(
      await capture(opened, "link:capture", {
        url: "https://example.com/missing",
        metadata: { interfaceId: "cli" },
      }),
    ).toEqual({
      success: false,
      entityId: "example-com-5f3c18",
      title: "example.com",
      url: "https://example.com/missing",
      status: "failed",
      error:
        "Could not capture link: Page not found: https://example.com/missing",
    });
    expect(await stored(opened, "example-com-5f3c18")).toBe(
      "---\nstatus: failed\ntitle: example.com\nurl: 'https://example.com/missing'\ndescription: ''\ncapturedAt: <now>\nprocessingError: 'Page not found: https://example.com/missing'\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\n\n",
    );
  });

  test("captures under the class's generation job name too", async () => {
    const opened = await store();
    reply = {
      success: true,
      error: "",
      title: "Gen Page",
      description: "Gen.",
      summary: "Gen summary.",
    };
    expect(
      await capture(opened, "link:generation", {
        url: "https://example.com/gen",
      }),
    ).toEqual({
      success: true,
      entityId: "example-com-9f24c9",
      title: "Gen Page",
      url: "https://example.com/gen",
      status: "draft",
    });
    expect(await stored(opened, "example-com-9f24c9")).toBe(
      "---\nstatus: draft\ntitle: Gen Page\nurl: 'https://example.com/gen'\ndescription: Gen.\ncapturedAt: <now>\nsourceRef: 'cli:local'\nsourceLabel: CLI\n---\nGen summary.\n",
    );
  });
});
