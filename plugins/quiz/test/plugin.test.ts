import { describe, expect, it } from "bun:test";
import { createServicePluginContext, type InboxSource } from "@brains/plugins";
import { FormInboxSource } from "@brains/forms";
import notificationsPackage from "@brains/notifications";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  quizResultAdapter,
  quizResultSchema,
  quizResultTarget,
  type QuizResult,
} from "../src";
import type { QuizService } from "./quiz-plugins";
import {
  origin,
  peer,
  quizBrain,
  routeFor,
  take,
  type Harness,
  brandTestWithBlock,
} from "./quiz-fixture";

const setup = (): ReturnType<typeof quizBrain> =>
  quizBrain(notificationsPackage);

async function thanks(plugin: QuizService, location: string): Promise<string> {
  const response = await routeFor(
    plugin,
    location.split("?")[0] ?? "",
    "GET",
  )?.handler(new Request(`${origin}${location}`), { remoteAddress: peer });
  return (await response?.text()) ?? "";
}

describe("a quiz defined in the brain's content", () => {
  it("is taken in its own language, shows its results, and is kept as a quiz result", async () => {
    const f = await setup();
    const page = await (
      await routeFor(f.plugin, "/brand-test", "GET")?.handler(
        new Request(`${origin}/brand-test`),
        { remoteAddress: peer },
      )
    )?.text();
    expect(page).toContain("<h1>Brand test</h1>");
    expect(page).toContain("<script data-form-steps>");
    const sent = await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    expect(sent.status).toBe(303);
    const location = sent.headers.get("location") ?? "";
    expect(location).toMatch(/^\/brand-test\/thanks\?receipt=[a-f0-9]{64}$/);
    const shown = await thanks(f.plugin, location);
    expect(shown).toContain(
      "<h2>Identity</h2><h3>Seeking</h3><p>You look for what is next.</p>",
    );
    const [result] = await f.h.getEntityService().listEntities(
      {
        entityType: "quiz-result",
        options: { filter: { visibilityScope: "restricted" } },
      },
      quizResultSchema,
    );
    if (!result) throw new Error("Missing result");
    // Filed under its quiz, so Studio lists results by quiz.
    expect(result.id).toMatch(/^brand-test:[a-f0-9]{64}$/);
    expect(
      quizResultAdapter.parseContent(result.content).frontmatter,
    ).toMatchObject({
      quiz: "brand-test",
      email: "ada@example.com",
      results: [
        {
          dimension: "identity",
          title: "Identity",
          outcome: "seeking",
          outcomeTitle: "Seeking",
        },
      ],
      answers: [{ field: "q1", label: "Who are you?", value: "Seeking" }],
    });
    await f.plugin.shutdown();
  });

  it("is taken in its translation at its language's path, the result saying so", async () => {
    const f = await setup();
    const page = await (
      await routeFor(f.plugin, "/zh-tw/brand-test", "GET")?.handler(
        new Request(`${origin}/zh-tw/brand-test`),
        { remoteAddress: peer },
      )
    )?.text();
    expect(page).toContain('<html lang="zh-TW"');
    expect(page).toContain("<h1>品牌測驗</h1>");
    expect(page).toContain("下一步");
    const sent = await take(f.plugin, "/zh-tw/brand-test", [["q1", "a"]]);
    expect(sent.headers.get("location")).toMatch(
      /^\/zh-tw\/brand-test\/thanks\?receipt=/,
    );
    const shown = await thanks(f.plugin, sent.headers.get("location") ?? "");
    expect(shown).toContain("<h1>你的結果</h1>");
    expect(shown).toContain("<h2>認同</h2><h3>探索</h3>");
    const [result] = await f.h.getEntityService().listEntities(
      {
        entityType: "quiz-result",
        options: { filter: { visibilityScope: "restricted" } },
      },
      quizResultSchema,
    );
    expect(
      quizResultAdapter.parseContent(result?.content ?? "").frontmatter,
    ).toMatchObject({
      language: "zh-TW",
      answers: [{ field: "q1", label: "你是誰？", value: "探索" }],
    });
    await f.plugin.shutdown();
  });

  it("moves its old translations block to a language version once, keeping its steps known by their ids", async () => {
    const f = await quizBrain(notificationsPackage, brandTestWithBlock, {});
    const version = await f.h.getEntityService().getEntity({
      entityType: "translation",
      id: "form:brand-test:zh-TW",
    });
    expect(parseMarkdown(version?.content ?? "").frontmatter).toEqual({
      title: "品牌測驗",
      thanks: { title: "你的結果" },
      steps: [
        {
          id: "identity",
          fields: [
            {
              id: "q1",
              label: "你是誰？",
              options: [
                { value: "a", label: "探索" },
                { value: "b", label: "玩耍" },
              ],
            },
          ],
        },
      ],
      scoring: {
        dimensions: [
          {
            id: "identity",
            title: "認同",
            outcomes: [{ id: "seeking", title: "探索" }],
          },
        ],
      },
    });
    const form = await f.h.getEntityService().getEntity({
      entityType: "form",
      id: "brand-test",
    });
    const { frontmatter } = parseMarkdown(form?.content ?? "");
    expect(frontmatter).not.toHaveProperty("translations");
    expect(frontmatter["steps"]).toMatchObject([
      { id: "identity" },
      { id: "you" },
    ]);
    // Served from the version now, as before.
    const page = await (
      await routeFor(f.plugin, "/zh-tw/brand-test", "GET")?.handler(
        new Request(`${origin}/zh-tw/brand-test`),
        { remoteAddress: peer },
      )
    )?.text();
    expect(page).toContain("<h1>品牌測驗</h1>");
    await f.plugin.shutdown();
  });

  it("puts a result in the Inbox only when its taker left an email, and alerts the owner with it", async () => {
    const f = await setup();
    await take(f.plugin, "/brand-test", [["q1", "b"]]);
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    const registry = f.h.getMockShell().getInboxRegistry();
    registry.finalize();
    const items = (await registry.getSource("quiz-results")?.list()) ?? [];
    expect(items.map((item) => item.summary)).toEqual(["Identity: Seeking"]);
    const jobs = await f.h.getMockShell().getJobQueueService().getActiveJobs();
    const handler = f.handlers.get("quiz:notify");
    for (const job of jobs)
      await handler?.process(
        JSON.parse(job.data),
        job.id,
        CallbackProgressReporter.noop(),
        new AbortController().signal,
      );
    expect(f.sent.map((message) => message.replyTo)).toEqual([
      undefined,
      "ada@example.com",
    ]);
    expect(f.sent[1]?.text).toContain("Results:\nIdentity: Seeking");
    expect(f.sent[1]?.text).toContain("Who are you?: Seeking");
    await f.plugin.shutdown();
  });
});

/** A quiz result file as a directory-sync import or restore reads it: the
 * type deserializes the markdown, and the store keeps the file as written. */
async function importResult(
  h: Harness,
  id: string,
  quizTitle?: string,
): Promise<void> {
  const markdown = quizResultAdapter.createContent({
    quiz: "brand-test",
    ...(quizTitle ? { quizTitle } : {}),
    receivedAt: "2026-11-07T10:00:00.000Z",
    status: "new",
    notification: "none",
    email: "ada@example.com",
    results: [
      {
        dimension: "identity",
        title: "Identity",
        outcome: "seeking",
        outcomeTitle: "Seeking",
      },
    ],
    answers: [{ field: "q1", label: "Who are you?", value: "Seeking" }],
  });
  const entityService = h.getEntityService();
  const parsed = entityService.deserializeEntity(markdown, "quiz-result");
  await entityService.upsertEntity({
    entity: {
      ...parsed,
      id,
      entityType: "quiz-result",
      content: markdown,
      visibility: "restricted",
      metadata: parsed.metadata ?? {},
      created: "2026-11-07T10:00:00.000Z",
      updated: "2026-11-07T10:00:00.000Z",
      contentHash: "",
    },
  });
}

async function inboxTitles(h: Harness): Promise<string[]> {
  const registry = h.getMockShell().getInboxRegistry();
  registry.finalize();
  const items = (await registry.getSource("quiz-results")?.list()) ?? [];
  return items.map((item) => item.title);
}

describe("an imported quiz result", () => {
  it("is listed under the title of the quiz as it was taken", async () => {
    const f = await setup();
    await importResult(
      f.h,
      `brand-test:${"a".repeat(64)}`,
      "Brand personality test",
    );
    const result = await f.h.getEntityService().getEntity(
      {
        entityType: "quiz-result",
        id: `brand-test:${"a".repeat(64)}`,
        visibilityScope: "restricted",
      },
      quizResultSchema,
    );
    expect(result?.metadata.title).toBe("Brand personality test");
    expect(await inboxTitles(f.h)).toEqual(["Brand personality test result"]);
    await f.plugin.shutdown();
  });

  it("written before it kept its quiz's title, is listed under its quiz's id", async () => {
    const f = await setup();
    await importResult(f.h, `brand-test:${"b".repeat(64)}`);
    expect(await inboxTitles(f.h)).toEqual(["brand-test result"]);
    await f.plugin.shutdown();
  });
});

const admin = { permissionLevel: "admin" as const };

/** The source the plugin registered, as the Inbox reads it. */
function inboxSource(h: Harness): InboxSource {
  const registry = h.getMockShell().getInboxRegistry();
  registry.finalize();
  const source = registry.getSource("quiz-results");
  if (!source) throw new Error("Missing quiz Inbox source");
  return source;
}

async function storedResult(h: Harness): Promise<QuizResult> {
  const [result] = await h.getEntityService().listEntities(
    {
      entityType: "quiz-result",
      options: { filter: { visibilityScope: "restricted" } },
    },
    quizResultSchema,
  );
  if (!result) throw new Error("Missing result");
  return result;
}

describe("a quiz result in the Inbox", () => {
  it("shows an admin who took it, its results and its answers", async () => {
    const f = await setup();
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    const source = inboxSource(f.h);
    const [item] = await source.list();
    if (!item) throw new Error("Missing Inbox item");
    expect(item).toMatchObject({
      title: "Brand test result",
      summary: "Identity: Seeking",
      entityRef: { entityType: "quiz-result", entityId: item.id },
      actions: [{ id: "mark-handled", label: "Mark done" }],
    });
    expect(
      await source.resolveDetail?.(
        item.id,
        admin,
        new AbortController().signal,
      ),
    ).toEqual({
      kind: "plain",
      text: "Quiz: brand-test\nEmail: ada@example.com\n\nIdentity: Seeking\n\nWho are you?: Seeking",
      truncated: false,
    });
    await expect(source.act(item.id, "publish", admin)).rejects.toThrow(
      new Error("Invalid quiz inbox action"),
    );
    await expect(
      source.resolveDetail?.(
        "brand-test:missing",
        admin,
        new AbortController().signal,
      ),
    ).rejects.toThrow(new Error("Quiz result unavailable"));
    await f.plugin.shutdown();
  });

  it("is marked Done once and leaves the Inbox, still kept in Studio", async () => {
    const f = await setup();
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    const source = inboxSource(f.h);
    const [item] = await source.list();
    if (!item) throw new Error("Missing Inbox item");
    await source.act(item.id, "mark-handled", admin);
    expect(await source.list()).toEqual([]);
    const result = await storedResult(f.h);
    expect(result.metadata.status).toBe("handled");
    expect(
      quizResultAdapter.parseContent(result.content).frontmatter,
    ).toMatchObject({ status: "handled", email: "ada@example.com" });
    await source.act(item.id, "mark-handled", admin);
    expect((await storedResult(f.h)).contentHash).toBe(result.contentHash);
    await f.plugin.shutdown();
  });

  it("does not overwrite a concurrent change when marked Done", async () => {
    const f = await setup();
    await take(f.plugin, "/brand-test", [
      ["q1", "a"],
      ["email", "ada@example.com"],
    ]);
    const { id } = await storedResult(f.h);
    const context = createServicePluginContext(f.h.getMockShell(), "quiz");
    const source = new FormInboxSource(context, quizResultTarget);
    const update = context.entityService.updateEntity.bind(
      context.entityService,
    );
    context.entityService.updateEntity = async (
      request,
    ): ReturnType<typeof update> => {
      const current = await storedResult(f.h);
      const frontmatter = quizResultAdapter.parseContent(
        current.content,
      ).frontmatter;
      await update({
        entity: {
          ...current,
          content: quizResultAdapter.createContent({
            ...frontmatter,
            notification: "sent",
          }),
          metadata: { ...current.metadata, notification: "sent" },
        },
      });
      return update(request);
    };
    await expect(source.act(id, "mark-handled", admin)).rejects.toThrow(
      new Error("Quiz result unavailable"),
    );
    expect(
      quizResultAdapter.parseContent((await storedResult(f.h)).content)
        .frontmatter,
    ).toMatchObject({ status: "new", notification: "sent" });
    await f.plugin.shutdown();
  });
});
