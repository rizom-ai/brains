import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { CreateInput } from "@brains/plugins";
import { pamphletPlugin } from "./pamphlet-plugin";

const executionContext = {
  interfaceType: "test",
  actor: { kind: "user" as const, userId: "test-user" },
  userPermissionLevel: "admin" as const,
};

const text =
  "# Common Sense, Again\n\nSociety in every state is a blessing.\n\n## Of networks\n\nThe last paragraph, exactly as written.";
const body =
  "Society in every state is a blessing.\n\n## Of networks\n\nThe last paragraph, exactly as written.";

describe("the pamphlet entity", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let enqueued: Array<{ type: string; data: unknown }>;

  beforeEach(async () => {
    harness = createPluginHarness({
      dataDir: "/tmp/test-datadir-pamphlet",
      logContext: "pamphlet-test",
      resolvePrincipal: async () => ({
        userId: "test-user",
        permissionLevel: "admin",
      }),
    });
    enqueued = [];
    const mockShell = harness.getMockShell();
    const jobQueue = mockShell.getJobQueueService();
    mockShell.getJobQueueService = (): ReturnType<
      typeof mockShell.getJobQueueService
    > => ({
      ...jobQueue,
      enqueue: async ({ type, data }): Promise<string> => {
        enqueued.push({ type, data });
        return "job-1";
      },
    });
    await harness.installPlugin(pamphletPlugin());
  });

  async function placeholder(): Promise<Record<string, unknown>> {
    const stored = await harness.getEntityService().getEntity({
      entityType: "pamphlet",
      id: "common-sense-again",
      visibilityScope: "restricted",
    });
    if (!stored) throw new Error("No pamphlet placeholder");
    return { content: stored.content, ...stored.metadata };
  }

  afterEach(async () => {
    await harness.reset();
  });

  async function intercept(input: CreateInput): Promise<unknown> {
    const interceptor = harness
      .getEntityRegistry()
      .getCreateInterceptor("pamphlet");
    if (!interceptor) throw new Error("Expected a pamphlet create interceptor");
    return interceptor(input, executionContext);
  }

  it("keeps its title page in frontmatter and its text as the body", () => {
    const adapter = pamphletPlugin().adapter;
    const markdown = `---
title: Common Sense, Again
subtitle: Addressed to the Inhabitants of the Network
author: A. Writer
date: "2026-12-15"
pages: 2
---
Society in every state is a blessing.`;

    const parsed = adapter.fromMarkdown(markdown);

    expect(parsed.content).toBe("Society in every state is a blessing.");
    expect(parsed.metadata).toEqual({
      title: "Common Sense, Again",
      slug: "common-sense-again",
      subtitle: "Addressed to the Inhabitants of the Network",
      author: "A. Writer",
      date: "2026-12-15",
      pages: 2,
    });
  });

  it("keeps the text as written, titled by its heading, and queues its fitting", async () => {
    const result = await intercept({ entityType: "pamphlet", content: text });

    expect(result).toMatchObject({
      kind: "handled",
      result: {
        success: true,
        data: { entityId: "common-sense-again", status: "generating" },
      },
    });
    expect(await placeholder()).toMatchObject({
      content: body,
      title: "Common Sense, Again",
      status: "generating",
    });
    expect(enqueued).toMatchObject([
      {
        type: "pamphlet:generation",
        data: {
          input: { title: "Common Sense, Again", content: body },
          entityId: "common-sense-again",
        },
      },
    ]);
  });

  it("takes a subtitle, author, date and page count the caller states", async () => {
    await intercept({
      entityType: "pamphlet",
      content: text,
      fields: {
        subtitle: "Addressed to the Inhabitants of the Network",
        author: "A. Writer",
        date: "2026-12-15",
        pages: 2,
      },
    });

    expect(await placeholder()).toMatchObject({
      subtitle: "Addressed to the Inhabitants of the Network",
      author: "A. Writer",
      date: "2026-12-15",
      pages: 2,
    });
    expect(enqueued).toMatchObject([
      {
        data: {
          input: {
            subtitle: "Addressed to the Inhabitants of the Network",
            author: "A. Writer",
            date: "2026-12-15",
            pages: 2,
          },
        },
      },
    ]);
  });

  it("renders as a printable PDF through its own layout", () => {
    const context = harness.getEntityContext("test");

    expect(context.attachments.hasProvider("pamphlet", "printable")).toBe(true);
    expect(context.views.hasRenderer("pamphlet:printable", "pdf")).toBe(true);
  });
});
