import { describe, expect, it } from "bun:test";
import type { Tool } from "@brains/mcp-service";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";
import {
  createInputSchema,
  generateInputSchema,
} from "../../src/system/schemas";
import { z } from "@brains/utils/zod";

function description(name: string): string {
  const tool = createSystemTools(createMockSystemServices()).find(
    (candidate: Tool) => candidate.name === name,
  );
  if (!tool) throw new Error(`${name} not found`);
  return tool.description;
}

// The guidance a tool needs travels with the tool: its description reaches
// the model only when the caller can use it, and only once per step.
describe("system tool descriptions carry their own guidance", () => {
  it("system_create: visibility by permission, and same-message content suffices", () => {
    const create = description("system_create");

    expect(create).toContain("Public callers may write only public content");
    expect(create).toContain("ask which scope they mean");
    expect(create).toContain("short sentence or fragment after a colon");
    expect(create).toContain("memo about the launch timeline");
    expect(create).toContain("pasted uploaded-file transcript");
    expect(create).toContain(
      "even when the prior answer says there was limited readable content",
    );
    expect(create).toContain("bare upload receipt");
    expect(create).toContain("image uploads as entityType image");
  });

  it("system_generate: sources, conversions, covers and attachments", () => {
    const generate = description("system_generate");

    expect(generate).toContain(
      "unless the user gives an exact entity id in quotes",
    );
    expect(generate).toContain(
      "Turning an existing entity into another type ('turn my note X into a post') keeps its text and is not generation: call system_create with source.kind entity, also after a search resolves it.",
    );
    expect(generate).toContain("blog posts: entityType post");
    expect(generate).toContain("attachmentType og-image");
    expect(generate).toContain(
      "do not ask whether they mean an existing artifact when the source entity is explicit",
    );
    expect(generate).toContain(
      "quoted id such as deck `distributed-systems-primer`",
    );
    expect(generate).toContain("only after the real artifact ID exists");
    expect(generate).toContain(
      "never use standalone-image as a substitute for a requested cover",
    );
  });

  it("local generation distinguishes an existing image ID from a new cover", () => {
    const generate = createSystemTools(createMockSystemServices()).find(
      (tool) => tool.name === "system_generate",
    );
    expect(generate?.localDescription).toContain(
      "system_update fields.coverImageId, never generate",
    );
  });

  it("system_generate: says each rule once", () => {
    const generate = description("system_generate");
    const count = (phrase: string): number => generate.split(phrase).length - 1;

    expect(count("in the same turn")).toBeLessThanOrEqual(3);
    expect(count("confirmed")).toBe(1);
  });

  it("system_update: patches, covers and publishing", () => {
    const update = description("system_update");

    expect(update).toContain(
      "Never replace unchanged content with placeholders or ellipses",
    );
    expect(update).toContain(
      "even when ogImageId already points at that image",
    );
    expect(update).toContain("not interchangeable");
    expect(update).toContain(
      "For explicit publish requests, use the publishing tool",
    );
  });

  it("system_delete: protected identity records are updated, not deleted", () => {
    expect(description("system_delete")).toContain(
      "brain-character and anchor-profile cannot be deleted",
    );
  });

  // The tool resolves the id itself; a search first only adds a step.
  it("system_delete: a named entity is deleted without a lookup first", () => {
    expect(description("system_delete")).toContain(
      "For an entity the user names, call this tool directly without searching for or reading it first.",
    );
  });

  it("system_list: whole-type browsing and summaries", () => {
    const list = description("system_list");

    expect(list).toContain("essays/articles/blog posts => post");
    expect(list).toContain("summarize my blog posts");
  });

  it("system_search: a fresh search for each new question", () => {
    const search = description("system_search");

    expect(search).toContain("run a fresh search for that turn");
    expect(search).toContain("How do I discuss X in my writing?");
  });

  it("system_search: a question in another language also searches the content's", () => {
    const search = description("system_search");

    expect(search).toContain(
      "When the question is in a different language from the saved content, also search with the query translated into the content's language",
    );
  });

  // Results that hold the type's entities but not the asked-for detail are
  // the answer: the detail is not saved there, and a second search of the
  // same type with more words only finds the same entities again.
  it("system_search: a detail missing from a typed search's results is reported, not searched again", () => {
    const search = description("system_search");

    expect(search).toContain(
      "When a typed search's results hold that type's entities but not a detail the user asked about, the detail is not saved there",
    );
    expect(search).toContain(
      "rather than searching the same type again with added words or a lower minScore",
    );
  });

  // A one-line PDF read as "little content" was generated from; an upload
  // the user asks to turn into a note is always extracted, never generated.
  it("system_generate: an upload turned into a note is extracted, not generated", () => {
    expect(description("system_generate")).toContain(
      "Turning an uploaded file into a note is extraction too: system_create on the upload with transform extract-markdown, never generation",
    );
  });

  // Since a create keeps the title it is given, a title guessed from the
  // filename of an upload replaced the first heading of the file itself.
  it("system_create: an upload takes only a title the user named", () => {
    expect(createInputSchema.shape.title.description).toContain(
      "For an upload, give only a title the user named; otherwise leave it out, so the first heading of the file titles it.",
    );
  });

  // Told the surfaces include "the dashboard and Studio", a model gave a
  // dashboard path the status did not list, and the brain did not serve.
  it("system_status: only the paths it lists are reported", () => {
    const status = description("system_status");

    expect(status).not.toContain("such as the dashboard and Studio");
    expect(status).toContain(
      "Report only the paths it lists; when a surface the user asks about is not listed, say its path was not reported",
    );
  });

  it("local search and list distinguish topic matches from publication order", () => {
    const tools = createSystemTools(createMockSystemServices());
    const search = tools.find((tool) => tool.name === "system_search");
    const list = tools.find((tool) => tool.name === "system_list");
    expect(search?.localDescription).toContain("system_list");
    expect(search?.localDescription).toContain("belowThreshold");
    expect(search?.localDescription).toContain("one type-scope call per type");
    expect(list?.localDescription).toContain("publishedAt");
    expect(list?.localDescription).toContain("system_search");
  });

  it("system_get: a requested read reads storage, not the conversation", () => {
    const get = description("system_get");

    expect(get).toContain(
      "When the user asks to read, show or verify an entity, call system_get in that turn",
    );
    expect(get).toContain(
      "stored content can change outside this conversation",
    );
  });
});

// The schema says what each field is; the description says when to use
// which operation. Restating the flow in both resent it on every step.
describe("system_generate schema leaves the flow to the description", () => {
  it("keeps its field descriptions short", () => {
    const schema = JSON.stringify(z.toJSONSchema(generateInputSchema));

    expect(schema.length).toBeLessThan(5_300);
    expect(schema).not.toContain("conversation-only context");
    expect(schema).not.toContain("replace:true");
    expect(schema).not.toContain("do not merely say you can generate it");
  });

  it("keeps the prompt voice rule where the prompt is written", () => {
    const schema = JSON.stringify(z.toJSONSchema(generateInputSchema));

    expect(schema).toContain(
      "without added voice, tone or engagement directions",
    );
    expect(description("system_generate")).not.toContain(
      "engagement directions",
    );
  });
});

describe("system tool descriptions name the cases models miss", () => {
  it("system_create: a team note is shared content", () => {
    expect(description("system_create")).toContain(
      "Use visibility shared for team/collaborator content such as a team note",
    );
  });

  it("system_generate: a quoted cover target is used as given", () => {
    expect(description("system_generate")).toContain(
      "When a cover-image request names the target's exact id in quotes or a search/get resolves a clear target, call cover-image in the same turn",
    );
  });
});

// Each source branch and boundary field describes itself in the schema; the
// description keeps only the choices between them.
describe("system_create description leaves the source fields to the schema", () => {
  it("keeps terminal punctuation when only an inline instruction precedes the text", () => {
    const create = description("system_create");
    expect(create).toContain("use only startAfter");
    expect(create).toContain("keep the final punctuation");
    expect(create).toContain("endBefore only for a unique suffix");
  });

  it("does not restate each source branch, but keeps the lines boundary rule", () => {
    const create = description("system_create");

    expect(create).not.toContain("url for URL-first flows");
    // Without this the model sends marker lines with newlines in literal mode.
    expect(create).toContain(
      "For standalone delimiter lines, use boundaryMode lines with startAfter/endBefore set to the exact marker line text WITHOUT newline characters",
    );
    expect(create).toContain(
      "To save a pasted document that opens with --- frontmatter, use boundaryMode frontmatter without startAfter or endBefore",
    );
  });
});
