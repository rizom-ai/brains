import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { a2aTurnContract } from "@brains/contracts";
import { agentEntity } from "@brains/agent-discovery";
import formPackage from "@brains/form";
import {
  defineEntity,
  defineEntityPackage,
  type BaseEntity,
} from "@brains/plugins";
import quizPackage from "@brains/quiz";
import seminarPackage from "@brains/seminar";
import { createMockProgressReporter } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * A model adds to what it was asked for: a title of its own, a closing
 * remark, a comment. The job that asked stores its entry all the same, fitted
 * to the type, where the same text from a person is kept or refused.
 */

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

/** A model's answer: what was asked for, and what it adds of its own. */
const answered = (text: string): string =>
  `# A title of its own\n\n${text}\n\nA closing remark.\n\n<!-- made by a model -->`;

/** A type's golden file. */
const golden = (type: string): string =>
  readFileSync(
    join(import.meta.dir, "fixtures", "stored-form", type, "current.md"),
    "utf8",
  );

/** Run a queued job as the worker does. */
async function work(
  { shell }: DeclaredEntityStore,
  job: string,
  data: unknown,
): Promise<unknown> {
  const handler = shell.getJobQueueService().getHandler(job);
  const parsed = handler?.validateAndParse(data);
  if (!handler || !parsed) throw new Error(`No ${job} job for this data`);
  return handler.process(
    parsed,
    "job-under-test",
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

/** What the brain's model answers, whatever it is asked. */
function model({ shell }: DeclaredEntityStore, answer: unknown): void {
  shell.generateContent = async (): Promise<unknown> => answer;
  shell.generateObject = async <T>(
    _prompt: string,
    schema: { parse(input: unknown): T },
  ): Promise<{ object: T }> => ({ object: schema.parse(answer) });
}

/** Answer a contract another package owns, as that package would. */
function answerContract(
  { shell }: DeclaredEntityStore,
  channel: string,
  data: unknown,
): void {
  shell
    .getMessageBus()
    .subscribe(channel, async () => ({ success: true, data }));
}

async function entry(
  { service }: DeclaredEntityStore,
  entityType: string,
  id: string,
): Promise<BaseEntity> {
  const held = await service.getEntity({
    entityType,
    id,
    visibilityScope: "restricted",
    source: true,
  });
  if (!held) throw new Error(`No ${entityType} ${id}`);
  return held;
}

describe("a generation", () => {
  /** The one line a recipe takes: what stands beside it has no place. */
  const mixing = (text: string): string =>
    text.split("\n").find((line) => line.startsWith("Mix")) ?? "";
  const recipe = defineEntity({
    type: "recipe",
    purpose: "A recipe.",
    metadata: z.object({ title: z.string() }),
    markdown: {
      decode: ({ content, frontmatter }) => ({
        content: mixing(content),
        metadata: z.object({ title: z.string() }).parse(frontmatter),
      }),
      encode: ({ content, metadata }) => ({
        content: mixing(content),
        frontmatter: metadata,
      }),
    },
    generation: {
      input: z.object({ text: z.string(), mine: z.boolean().optional() }),
      generate: async ({ input }) => ({
        success: true,
        id: "bread",
        body: input.text,
        metadata: { title: "Bread" },
        ...(input.mine && { bodyWrittenBy: "person" as const }),
      }),
    },
  });
  async function store(): Promise<DeclaredEntityStore> {
    const opened = await declaredEntityStore(
      defineEntityPackage({ id: "recipe", entities: [recipe] }),
      "@fixture/recipe",
      "recipe",
    );
    stores.push(opened);
    return opened;
  }
  const generate = (
    opened: DeclaredEntityStore,
    input: { text: string; mine?: boolean },
    entityId?: string,
  ): Promise<unknown> =>
    work(opened, "recipe:generation", {
      authority: {
        actor: { kind: "service", serviceId: "recipe" },
        permissionCeiling: "admin",
      },
      input,
      byPackage: true,
      ...(entityId !== undefined && { entityId }),
    });
  const text = answered("Mix flour and water.");

  test("stores what the model wrote, fitted to the type", async () => {
    const opened = await store();

    expect(await generate(opened, { text })).toMatchObject({ success: true });

    const { content } = await entry(opened, "recipe", "bread");
    expect(content).toContain("Mix flour and water.");
    expect(content).not.toContain("closing remark");
  });

  test("never drops a text it was handed by a person", async () => {
    const opened = await store();

    expect(await generate(opened, { text, mine: true })).toEqual({
      success: false,
      error: expect.stringContaining("A closing remark."),
    });
    expect(await opened.stored("recipe", "bread")).toBeNull();
  });
});

describe("a seminar", () => {
  async function store(): Promise<DeclaredEntityStore> {
    const opened = await declaredEntityStore(
      seminarPackage,
      "@brains/seminar",
      { pluginId: "seminar", ownedTypePluginId: "seminar-type" },
      {},
      [defineEntityPackage({ id: "agents", entities: [agentEntity()] })],
    );
    stores.push(opened);
    return opened;
  }

  test("is redone with what the chair's model wrote", async () => {
    const opened = await store();
    await opened.service.createEntityFromMarkdown({
      input: {
        entityType: "seminar",
        id: "memory",
        markdown: golden("seminar"),
      },
    });
    model(opened, { text: answered("They part over forgetting."), cites: [] });

    await work(opened, "seminar:redo", { seminar: "memory", from: "closing" });

    const { content } = await entry(opened, "seminar", "memory");
    expect(content).toContain("They part over forgetting.");
    expect(content).toContain("A closing remark.");
  });

  test("is held with what other brains answered and the chair wrote", async () => {
    const opened = await store();
    await ["karl.example", "friedrich.example"].reduce(async (added, id) => {
      await added;
      await opened.service.createEntityFromMarkdown({
        input: {
          entityType: "agent",
          id,
          markdown: golden("agent")
            .replace("status: discovered", "status: approved")
            .replaceAll("approval-candidate.example", id),
        },
      });
    }, Promise.resolve());
    answerContract(opened, a2aTurnContract.name, {
      state: "completed",
      response: answered("A community remembers its dead."),
      sources: [],
    });
    model(opened, { text: answered("They part over forgetting."), cites: [] });

    const held = await work(opened, "seminar:hold", {
      question: "What should a community remember?",
      language: "English",
    });

    const { seminarId } = z.object({ seminarId: z.string() }).parse(held);
    const { content } = await entry(opened, "seminar", seminarId);
    expect(content).toContain("A community remembers its dead.");
  });
});

describe("a quiz result", () => {
  const TAKEN = `fit:${"a".repeat(64)}`;
  const quiz = `---
target: quiz-result
path: /fit
title: Fit check
steps:
  - id: one
    title: One
    fields:
      - kind: choice
        id: q1
        label: Question one
        options:
          - value: a
            label: Yes
            scores:
              - dimension: d
                outcome: high
scoring:
  dimensions:
    - id: d
      title: Fit
      outcomes:
        - id: high
          title: High fit
report:
  instructions: Open with a diagnosis.
---
`;

  test("keeps the report the model wrote", async () => {
    const opened = await declaredEntityStore(
      quizPackage,
      "@brains/quiz",
      "quiz",
      // A form is a YAML file, as its package says.
      (entityType) => (entityType === "form" ? { storage: "yaml" } : {}),
      [formPackage],
    );
    stores.push(opened);
    await opened.service.createEntityFromMarkdown({
      input: { entityType: "form", id: "fit", markdown: quiz },
    });
    await opened.service.createEntityFromMarkdown({
      input: {
        entityType: "quiz-result",
        id: TAKEN,
        markdown: golden("quiz-result")
          .replace("email: bea@example.com\n", "")
          .replace("status: new", "status: new\nreport: pending")
          .replace("language: nl\n", ""),
      },
    });
    model(opened, { body: answered("A curious brand.") });

    await work(opened, "quiz:report", { id: TAKEN });

    const { content } = await entry(opened, "quiz-result", TAKEN);
    expect(content).toContain("A curious brand.");
    expect(content).toContain("A closing remark.");
  });
});
