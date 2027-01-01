import type { BaseEntity } from "@brains/entity-service";
import { createTestEntity } from "@brains/entity-service/test";
import { createPluginHarness } from "@brains/plugins/test";
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import type { ContentGenerationConfig, JobHandler } from "@brains/plugins";
import {
  BODY_OPENING_BLOCK_CASES,
  createMockProgressReporter,
} from "@brains/test-utils";
import type { Note } from "../src/schemas/note";
import { notePlugin } from "./note-plugin";

/** A job the notes queued for themselves, as the runtime queues it. */
function asPackage(input: unknown, entityId?: string): unknown {
  return {
    authority: {
      actor: { kind: "service", serviceId: "note" },
      permissionCeiling: "public",
    },
    input,
    byPackage: true,
    ...(entityId !== undefined && { entityId }),
  };
}

describe("the note generation", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let handler: JobHandler;
  let configs: ContentGenerationConfig[];
  let reply: unknown;

  beforeEach(async () => {
    harness = createPluginHarness();
    await harness.installPlugin(notePlugin());
    configs = [];
    reply = { title: "Neutral Note", body: "Body text" };
    harness.getMockShell().generateContent = async (
      config: ContentGenerationConfig,
    ): Promise<unknown> => {
      configs.push(config);
      return reply;
    };
    const registered = harness
      .getMockShell()
      .getJobQueueService()
      .getHandler("note:generation");
    if (!registered) throw new Error("No note generation");
    handler = registered;
  });

  function run(data: unknown): Promise<unknown> {
    return handler.process(
      handler.validateAndParse(data),
      "job-123",
      createMockProgressReporter(),
      new AbortController().signal,
    );
  }

  describe("validateAndParse", () => {
    it("should validate correct job data", () => {
      const data = { prompt: "Create a note about TypeScript" };
      expect(handler.validateAndParse(asPackage(data))).toMatchObject({
        input: data,
      });
    });

    it("should accept optional title", () => {
      const data = { prompt: "Create a note", title: "My Note" };
      expect(handler.validateAndParse(asPackage(data))).toMatchObject({
        input: data,
      });
    });

    it("should return null for missing required prompt", () => {
      expect(handler.validateAndParse(asPackage({}))).toBeNull();
      // As the note plugin class queued it, before the type was declared.
      expect(handler.validateAndParse({})).toBeNull();
    });
  });

  describe("from a source entity", () => {
    it("writes the note from the source's text", async () => {
      harness.getMockShell().addEntities([
        createTestEntity("post", {
          id: "on-slowness",
          content: "Slowness is a craft, not a delay.",
          metadata: { title: "On slowness" },
        }),
        createTestEntity("post", {
          id: "on-haste",
          content: "Haste costs twice.",
          metadata: { title: "On haste" },
        }),
      ]);
      await run(
        asPackage({
          prompt: "Write one note from these posts",
          sourceEntityType: "post",
          sourceEntityIds: ["on-slowness", "on-haste"],
        }),
      );
      expect(configs[0]?.prompt).toBe(
        "Write one note from these posts\n\nWrite the note from this source material:\n\n## On slowness\n\nSlowness is a craft, not a delay.\n\n---\n\n## On haste\n\nHaste costs twice.",
      );
    });

    it("fails when the source is gone, before asking the AI", async () => {
      const result = await run(
        asPackage({
          prompt: "Write one note from these posts",
          sourceEntityType: "post",
          sourceEntityIds: ["missing"],
        }),
      );
      expect(result).toMatchObject({
        success: false,
        error: "Source not found: post/missing",
      });
      expect(configs).toEqual([]);
    });
  });

  describe("process - entity creation", () => {
    it("classifies internal note generation as neutral", async () => {
      await run(asPackage({ prompt: "Write a note" }));

      expect(configs).toEqual([
        {
          prompt: "Write a note",
          templateName: "note:generation",
          representedIdentity: "none",
        },
      ]);
    });

    it("replaces a queued rewrite stub with the generated body, not the source or progress text", async () => {
      const prompt = [
        "Rewrite this upload with Decisions and Next steps sections.",
        "Change Monday to Friday, set the owner to Mira, and replace the next step with Publish the participant checklist.",
        "Source: Launch day: Monday. Owner: Unassigned. Next step: Draft the agenda.",
      ].join("\n");
      const body = [
        "## Decisions",
        "- Launch day: Friday.",
        "- Owner: Mira.",
        "",
        "## Next steps",
        "- Publish the participant checklist.",
      ].join("\n");
      await harness.getEntityService().createEntity({
        entity: createTestEntity<Note>("note", {
          id: "revised-community-launch",
          content: "",
          metadata: {
            title: "Revised Community Launch",
            status: "generating",
            titleStated: true,
          },
        }),
      });
      reply = { title: "Launch Decisions", body };
      const service = harness.getEntityService();
      const create = spyOn(service, "createEntity");
      // Filled once per job, under the job's receipt.
      const fill = spyOn(service, "applyEntityMutationOnce");

      const result = await run(
        asPackage({ prompt }, "revised-community-launch"),
      );

      expect(result).toMatchObject({
        success: true,
        entityId: "revised-community-launch",
      });
      expect(configs).toEqual([
        {
          prompt,
          templateName: "note:generation",
          representedIdentity: "none",
        },
      ]);
      expect(create).not.toHaveBeenCalled();
      const updates = fill.mock.calls.flatMap(([mutation]) =>
        mutation.operation === "update" ? [mutation.request.entity] : [],
      );
      expect(updates).toHaveLength(1);
      const [saved] = updates;
      expect(saved?.id).toBe("revised-community-launch");
      expect(saved?.content).toContain(body);
      expect(saved?.content).not.toContain("Monday");
      expect(saved?.content).not.toContain("Unassigned");
      expect(saved?.content).not.toContain("Draft the agenda");
      expect(saved?.content).not.toContain("status: generating");
      expect(saved?.metadata["status"]).toBeUndefined();
    });

    it("retries the queued request without renaming the note after its own stub failed", async () => {
      const id = "project-plan";
      const title = "Project Plan";
      const prompt = "Write a launch schedule for a book club in April.";
      const job = JSON.stringify(asPackage({ prompt, title }, id));
      const service = harness.getEntityService();
      await service.createEntity({
        entity: createTestEntity<Note>("note", {
          id,
          content: "",
          metadata: { title, status: "generating", titleStated: true },
        }),
      });
      const stored = (): Promise<BaseEntity | null> =>
        service.getEntity({
          entityType: "note",
          id,
          visibilityScope: "restricted",
        });
      const shell = harness.getMockShell();
      const generate = shell.generateContent;
      shell.generateContent = async (config): Promise<unknown> => {
        shell.generateContent = generate;
        configs.push(config);
        throw new Error("Temporarily unavailable");
      };
      shell.generateObject = async <T>(
        _prompt: string,
        schema: { parse(value: unknown): T },
      ): Promise<{ object: T }> => ({
        object: schema.parse({ title: "Unrequested new title" }),
      });
      const rename = spyOn(shell, "generateObject");
      expect(await run(JSON.parse(job))).toMatchObject({ success: false });
      expect((await stored())?.metadata["status"]).toBe("failed");
      expect(await run(JSON.parse(job))).toMatchObject({
        success: true,
        entityId: id,
      });
      expect(configs.map((config) => config.prompt)).toEqual([prompt, prompt]);
      expect(rename).not.toHaveBeenCalled();
      const saved = await stored();
      expect(saved?.metadata["title"]).toBe(title);
      expect(saved?.metadata["status"]).toBeUndefined();
      expect(saved?.content).toContain("Body text");
    });

    it("should slugify the title for the entity id and dedupe", async () => {
      reply = { title: "My Fancy Note!", body: "Body text" };
      // Created once per job, under the job's receipt.
      const create = spyOn(
        harness.getEntityService(),
        "applyEntityMutationOnce",
      );

      const result = await run(asPackage({ prompt: "Write a note" }));

      expect(result).toMatchObject({ success: true });
      expect(create).toHaveBeenCalledWith({
        receipt: { namespace: "generation.create", key: "job-123" },
        operation: "create",
        request: {
          entity: expect.objectContaining({
            id: "my-fancy-note",
            metadata: expect.objectContaining({ title: "My Fancy Note!" }),
          }),
          options: {
            deduplicateId: true,
            contentForm: "document",
            bodyWrittenBy: "brain",
          },
        },
      });
    });

    it("should regenerate the title when the derived id collides", async () => {
      reply = { title: "Taken Title", body: "Body text" };
      await harness.getEntityService().createEntity({
        entity: createTestEntity<Note>("note", {
          id: "taken-title",
          content: "Existing note",
          metadata: { title: "Taken Title" },
        }),
      });
      // Parse the fixture through the caller's own schema: that produces a
      // genuine T for the generic, and fails loudly if the fixture drifts
      // from the shape the handler actually asks for.
      harness.getMockShell().generateObject = async <T>(
        _prompt: string,
        schema: { parse(value: unknown): T },
      ): Promise<{ object: T }> => ({
        object: schema.parse({ title: "Fresh Title" }),
      });
      // Created once per job, under the job's receipt.
      const create = spyOn(
        harness.getEntityService(),
        "applyEntityMutationOnce",
      );

      const result = await run(asPackage({ prompt: "Write a note" }));

      expect(result).toMatchObject({ success: true });
      expect(create).toHaveBeenCalledWith({
        receipt: { namespace: "generation.create", key: "job-123" },
        operation: "create",
        request: {
          entity: expect.objectContaining({
            id: "fresh-title",
            metadata: expect.objectContaining({ title: "Fresh Title" }),
          }),
          options: {
            deduplicateId: true,
            contentForm: "document",
            bodyWrittenBy: "brain",
          },
        },
      });
    });
  });
});

describe("a generated note body that opens with ---", () => {
  // The generation is asked for a title and a markdown body, never for
  // frontmatter: whatever the body opens with is the note's text.
  it.each(BODY_OPENING_BLOCK_CASES)(
    "keeps %s as the note's text",
    async (_name, body) => {
      const harness = createPluginHarness();
      await harness.installPlugin(notePlugin());
      harness.getMockShell().generateContent = async (): Promise<unknown> => ({
        title: "Generated Title",
        body,
      });
      const handler = harness
        .getMockShell()
        .getJobQueueService()
        .getHandler("note:generation");
      if (!handler) throw new Error("No note generation");

      const result = await handler.process(
        handler.validateAndParse(asPackage({ prompt: "Write a note" })),
        "job-123",
        createMockProgressReporter(),
        new AbortController().signal,
      );

      expect(result).toMatchObject({ success: true });
      const saved = await harness.getEntityService().getEntity({
        entityType: "note",
        id: "generated-title",
        visibilityScope: "restricted",
      });
      expect(saved?.content.trim()).toBe(body.trim());
      expect(saved?.metadata["title"]).toBe("Generated Title");
      expect(saved?.metadata).not.toHaveProperty("key");
      expect(saved?.metadata).not.toHaveProperty("titleStated");
    },
  );
});
