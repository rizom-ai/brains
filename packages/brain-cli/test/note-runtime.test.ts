import { afterEach, describe, expect, test } from "bun:test";
import { noteCaptureContract } from "@brains/contracts";
import notePackage from "@brains/note";
import { createMockProgressReporter } from "@brains/test-utils";
import {
  declaredEntityStore,
  type DeclaredEntityStore,
} from "./helpers/declared-entity-store";

/**
 * The declared notes on the brain's own entity store: every note stored as
 * the note adapter wrote it, byte for byte — a plain note plain, a stated
 * title kept stated — whether imported, updated, generated, stubbed or
 * captured for another package.
 */

const stores: DeclaredEntityStore[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
});

let reply: unknown;

async function store(): Promise<DeclaredEntityStore> {
  const opened = await declaredEntityStore(
    notePackage,
    "@brains/note",
    "note",
    {
      projectionSourceRole: "primary",
      markdownImport: true,
    },
  );
  opened.shell.generateContent = async (): Promise<unknown> => reply;
  stores.push(opened);
  return opened;
}

async function imported(
  opened: DeclaredEntityStore,
  id: string,
  markdown: string,
): Promise<{ content: string; metadata: unknown } | undefined> {
  await opened.service.createEntityFromMarkdown({
    input: { entityType: "note", id, markdown },
  });
  const row = await opened.stored("note", id);
  return row
    ? { content: row.content, metadata: JSON.parse(row.metadata) }
    : undefined;
}

async function generate(
  opened: DeclaredEntityStore,
  data: unknown,
): Promise<unknown> {
  const handler = opened.shell
    .getJobQueueService()
    .getHandler("note:generation");
  if (!handler) throw new Error("No note generation");
  return handler.process(
    handler.validateAndParse(data),
    "job-under-test",
    createMockProgressReporter(),
    new AbortController().signal,
  );
}

describe("the declared notes on the entity store", () => {
  // Each expected document is what NoteAdapter.toMarkdown stored for it,
  // framed as every write frames it now: one newline at the end.
  test.each([
    [
      "a plain note",
      "# Simple Note\n\nJust content, no frontmatter.",
      "# Simple Note\n\nJust content, no frontmatter.\n",
      { title: "Simple Note" },
    ],
    [
      "a stated title",
      "---\ntitle: My Note\n---\nContent here",
      "---\ntitle: My Note\n---\nContent here\n",
      { title: "My Note", titleStated: true },
    ],
    [
      "a stated title its heading repeats",
      "---\ntitle: Same\n---\n\n# Same\n\nBody",
      "---\ntitle: Same\n---\n# Same\n\nBody\n",
      { title: "Same", titleStated: true },
    ],
    [
      "frontmatter the note does not write",
      "---\nsomeOtherField: value\n---\n\n# Heading Title\n\nContent",
      "---\nsomeOtherField: value\n---\n# Heading Title\n\nContent\n",
      { title: "Heading Title" },
    ],
    [
      "a failed generation",
      "---\nstatus: failed\nerror: Generation failed\n---\nBody",
      "---\nstatus: failed\nerror: Generation failed\n---\nBody\n",
      { title: "Body", status: "failed", error: "Generation failed" },
    ],
    [
      "a first line",
      "Just a line\nSecond line",
      "Just a line\nSecond line\n",
      { title: "Just a line" },
    ],
    [
      "a stated Untitled",
      "---\ntitle: Untitled\n---\nAuthored body",
      "---\ntitle: Untitled\n---\nAuthored body\n",
      { title: "Untitled", titleStated: true },
    ],
  ])(
    "stores %s as the note adapter wrote it",
    async (_, markdown, content, metadata) => {
      const opened = await store();
      expect(await imported(opened, "note-1", markdown)).toEqual({
        content,
        metadata,
      });
    },
  );

  test.each(["public", "shared", "restricted"] as const)(
    "keeps authored YAML through import and prose edits at %s visibility",
    async (visibility) => {
      const opened = await store();
      const policy =
        visibility === "public" ? "" : `visibility: ${visibility}\n`;
      const header = `---\n${policy}# Keep my comments\nobservatory: 'north'\ntags: [harbor, water]\n---\n`;
      const original = `${header}# Tide table\n\nBefore\n`;
      const saved = await imported(opened, "tide", original);
      expect(saved?.content).toBe(original);
      const note = await opened.service.getEntity({
        entityType: "note",
        id: "tide",
        visibilityScope: "restricted",
      });
      if (!note) throw new Error("Missing note");
      expect(note.visibility).toBe(visibility);
      const content = original.replace("Before", "After");
      await opened.service.updateEntity({
        entity: { ...note, content },
        options: { contentForm: "document" },
      });
      expect((await opened.stored("note", "tide"))?.content).toBe(content);
    },
  );

  test("a saved audience change wins over the authored header", async () => {
    const opened = await store();
    await imported(
      opened,
      "tide",
      "---\n# Personal\nvisibility: shared\ntags: [a, b]\n---\nBody\n",
    );
    const note = await opened.service.getEntity({
      entityType: "note",
      id: "tide",
      visibilityScope: "restricted",
    });
    if (!note) throw new Error("Missing note");
    await opened.service.updateEntity({
      entity: { ...note, visibility: "restricted" },
    });
    const changed = await opened.stored("note", "tide");
    expect(changed?.content).toContain("visibility: restricted");
    expect(changed?.content).not.toContain("visibility: shared");
    expect(
      await opened.service.getEntity({
        entityType: "note",
        id: "tide",
        visibilityScope: "shared",
      }),
    ).toBeNull();
  });

  test.each([
    [
      "# Simple Note\n\nJust content, no frontmatter.",
      "# Simple Note\n\nJust Changed, no frontmatter.\n",
    ],
    [
      "---\ntitle: My Note\n---\nContent here",
      "---\ntitle: My Note\n---\nChanged here\n",
    ],
    [
      "---\nsomeOtherField: value\n---\n\n# Heading Title\n\nContent",
      "---\nsomeOtherField: value\n---\n# Heading Title\n\nChanged\n",
    ],
  ])(
    "keeps a note's form through an update of its body: %s",
    async (markdown, updated) => {
      const opened = await store();
      await imported(opened, "note-1", markdown);
      const read = await opened.service.getEntity({
        entityType: "note",
        id: "note-1",
      });
      if (!read) throw new Error("Missing note");
      await opened.service.updateEntity({
        entity: {
          ...read,
          content: read.content.replace(/(Content|content)/, "Changed"),
        },
      });
      expect((await opened.stored("note", "note-1"))?.content).toBe(updated);
    },
  );
});

describe("the declared note generation on the entity store", () => {
  test("writes a generated body plain, its title in metadata", async () => {
    const opened = await store();
    reply = { title: "Gen Title", body: "Generated body text." };
    expect(await generate(opened, { prompt: "About tides" })).toEqual({
      success: true,
      entityId: "gen-title",
      title: "Gen Title",
    });
    expect((await opened.stored("note", "gen-title"))?.content).toBe(
      "Generated body text.\n",
    );
  });

  // The generation is asked for a markdown body, never for frontmatter: a
  // block the body opens with is the note's text.
  test("keeps a generated body's opening block as its text", async () => {
    const opened = await store();
    const body = "---\nextra: kept\n---\nBody with fm";
    reply = { title: "Fm Title", body };
    expect(await generate(opened, { prompt: "x" })).toEqual({
      success: true,
      entityId: "fm-title",
      title: "Fm Title",
    });
    expect((await opened.stored("note", "fm-title"))?.content).toBe(
      `---\n{}\n---\n${body}\n`,
    );
    const read = await opened.service.getEntity({
      entityType: "note",
      id: "fm-title",
    });
    expect(read?.content.trim()).toBe(body);
    expect(read?.metadata["title"]).toBe("Fm Title");
    expect(read?.metadata).not.toHaveProperty("extra");
  });

  test("stores system_generate's stub and fills it", async () => {
    const opened = await store();
    const adapter = opened.shell.getEntityRegistry().getAdapter("note");
    const stub = adapter.buildStub?.({ id: "alloc", title: "Alloc" });
    if (!stub) throw new Error("The note builds no stub");
    await opened.service.createEntity({
      entity: { id: "alloc", entityType: "note", ...stub },
    });
    expect((await opened.stored("note", "alloc"))?.content).toBe(
      "---\ntitle: Alloc\nstatus: generating\n---\n\n",
    );
    reply = { title: "Ignored", body: "Filled body." };
    expect(
      await generate(opened, {
        prompt: "fill",
        title: "Alloc",
        entityId: "alloc",
      }),
    ).toEqual({ success: true, entityId: "alloc", title: "Alloc" });
    expect((await opened.stored("note", "alloc"))?.content).toBe(
      "---\ntitle: Alloc\n---\nFilled body.\n",
    );
  });
});

describe("a note captured for another package", () => {
  test("is stored private, as the note plugin class stored it", async () => {
    const opened = await store();
    await opened.shell.getMessageBus().send({
      type: noteCaptureContract.name,
      payload: {
        id: "visitor-question-1",
        title: "Visitor question",
        body: "What is a brain?",
      },
      sender: "web-chat",
    });
    const row = await opened.stored("note", "visitor-question-1");
    expect(row?.content).toBe(
      "---\ntitle: Visitor question\nvisibility: restricted\n---\nWhat is a brain?\n",
    );
  });
});
