import { beforeEach, describe, expect, it } from "bun:test";
import type { EntityReadText } from "@brains/entity-service";
import { createMockShell, type MockShell } from "@brains/plugins/test";
import { createMockProgressReporter } from "@brains/test-utils";
import { descriptionFrom } from "../../src/jobs/describe-document";
import { documentPlugin } from "../document-plugin";

const PDF = "asset://sha256/" + "a".repeat(64);

let shell: MockShell;
let prompts: string[];

/** The installed job, run as the worker runs it. */
async function describeDocument(documentId: string): Promise<unknown> {
  const handler = shell.getJobQueueService().getHandler("document:describe");
  if (!handler) throw new Error("document:describe is not registered");
  const parsed = handler.validateAndParse({ documentId });
  if (parsed === null) throw new Error("Invalid document:describe data");
  return handler.process(
    parsed,
    "job",
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

async function store(metadata: Record<string, unknown> = {}): Promise<void> {
  await shell.getEntityService().createEntity({
    entity: {
      id: "harbor-survey",
      entityType: "document",
      content: PDF,
      metadata: {
        title: "Harbor survey",
        mimeType: "application/pdf",
        filename: "harbor-survey.pdf",
        origin: "uploaded",
        ...metadata,
      },
      visibility: "public",
    },
  });
}

async function stored(): Promise<Record<string, unknown> | undefined> {
  return (
    await shell.getEntityService().getEntity({
      entityType: "document",
      id: "harbor-survey",
      visibilityScope: "restricted",
    })
  )?.metadata;
}

function withText(fileText: EntityReadText | undefined): void {
  shell.getEntityService().fileTextOf = async (): Promise<
    EntityReadText | undefined
  > => fileText;
}

beforeEach(async () => {
  shell = createMockShell();
  prompts = [];
  shell.generateObject = async <T>(
    prompt: string,
    schema: { parse(value: unknown): T },
  ): Promise<{ object: T }> => {
    prompts.push(prompt);
    return {
      object: schema.parse({
        description: "Soundings and tides of the harbor mouth, spring 2026.",
      }),
    };
  };
  await documentPlugin().register(shell);
});

describe("describing a document from its text", () => {
  it("writes one line from the text read from its file, as generated", async () => {
    await store();
    withText({
      status: "read",
      text: "Soundings were taken at dawn across the harbor mouth.",
      unit: "page",
      read: 3,
      total: 3,
    });

    expect(await describeDocument("harbor-survey")).toEqual({
      entityId: "harbor-survey",
      status: "described",
    });
    expect(await stored()).toMatchObject({
      description: "Soundings and tides of the harbor mouth, spring 2026.",
      descriptionSource: "generated",
    });
    expect(prompts[0]).toContain("Title: Harbor survey");
    expect(prompts[0]).toContain("Soundings were taken at dawn");
  });

  it("keeps a description its owner wrote, without asking the model", async () => {
    await store({ description: "Our survey", descriptionSource: "owner" });
    withText({
      status: "read",
      text: "Soundings",
      unit: "page",
      read: 1,
      total: 1,
    });

    expect(await describeDocument("harbor-survey")).toEqual({
      entityId: "harbor-survey",
      status: "kept",
    });
    expect(prompts).toEqual([]);
    expect(await stored()).toMatchObject({ description: "Our survey" });
  });

  it("writes none for a document with no text read", async () => {
    await store();
    withText({ status: "no-text", unit: "page", total: 2 });

    expect(await describeDocument("harbor-survey")).toEqual({
      entityId: "harbor-survey",
      status: "kept",
    });
    expect(prompts).toEqual([]);
    expect(await stored()).not.toHaveProperty("description");
  });
});

describe("a description's line", () => {
  it("is one line within the limit, cut at a word", () => {
    const long = `${"word ".repeat(60)}end`;
    const line = descriptionFrom(`  A survey\n of ${long}  `);

    expect(line.length).toBeLessThanOrEqual(161);
    expect(line).toStartWith("A survey of word");
    expect(line).toEndWith("word…");
  });
});
