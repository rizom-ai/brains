import { describe, expect, it } from "bun:test";
import {
  createMockShell,
  type MockShell,
  registerAll,
} from "@brains/plugins/test";
import { CallbackProgressReporter } from "@brains/utils/progress";
import { readSeminar, seminarRecord } from "../src/lib/seminar-body";
import { seminarSchema, type SeminarEntity } from "../src/schemas/seminar";
import { createSeminarPlugins } from "./seminar-plugins";

const ID = "what-is-religion";

/**
 * A brain with one stored draft whose closing is redone. `meanwhile` runs
 * while the chair writes it, as another process's work does.
 */
async function redoing(
  meanwhile: (shell: MockShell, stored: SeminarEntity) => Promise<unknown>,
): Promise<{ redo(): Promise<unknown>; stored(): Promise<SeminarEntity> }> {
  const shell = createMockShell();
  await registerAll(shell, createSeminarPlugins());
  const entities = shell.getEntityService();
  await entities.createEntity({
    entity: {
      id: ID,
      entityType: "seminar",
      ...seminarRecord(
        {
          question: "What is religion?",
          asked: "2026-11-27",
          status: "draft",
          language: "English",
        },
        {
          turns: [
            {
              round: "opening",
              speaker: "karl.example",
              name: "Karl",
              text: "Religion is a social product.",
            },
            {
              round: "opening",
              speaker: "friedrich.example",
              name: "Friedrich",
              text: "Religion differs by rank.",
            },
          ],
          closing: { text: "The first closing." },
        },
      ),
    },
  });
  const stored = async (): Promise<SeminarEntity> =>
    seminarSchema.parse(
      await entities.getEntity({ entityType: "seminar", id: ID }),
    );
  shell.generateObject = async <T>(
    _prompt: string,
    schema: { parse: (value: unknown) => T },
  ): Promise<{ object: T }> => {
    await meanwhile(shell, await stored());
    return {
      object: schema.parse({ text: "The second closing.", cites: [] }),
    };
  };
  const reporter = CallbackProgressReporter.from(async (): Promise<void> => {});
  if (!reporter) throw new Error("no reporter");
  return {
    stored,
    redo: async (): Promise<unknown> => {
      const job = shell.getJobQueueService().getHandler("seminar:redo");
      const data = job?.validateAndParse({ seminar: ID, from: "closing" });
      if (!job || !data) throw new Error("no redo job");
      return job.process(data, "job-1", reporter, new AbortController().signal);
    },
  };
}

describe("a redo over the stored seminar", () => {
  it("writes the closing again on the draft it read", async () => {
    const { redo, stored } = await redoing(async () => {});

    await redo();

    expect(readSeminar(await stored(), "body").closing?.text).toBe(
      "The second closing.",
    );
  });

  it("changes nothing when the seminar was published meanwhile, and says so", async () => {
    const { redo, stored } = await redoing((shell, seminar) =>
      shell.getEntityService().updateEntity({
        entity: {
          ...seminar,
          metadata: { ...seminar.metadata, status: "published" },
        },
      }),
    );

    await expect(redo()).rejects.toThrow(
      `Seminar ${ID} changed while it was redone, so nothing was changed`,
    );

    const { frontmatter, closing } = readSeminar(await stored(), "body");
    expect(frontmatter.status).toBe("published");
    expect(closing?.text).toBe("The first closing.");
  });

  it("changes nothing when the seminar was deleted meanwhile", async () => {
    const { redo } = await redoing((shell) =>
      shell.getEntityService().deleteEntity({ entityType: "seminar", id: ID }),
    );

    await expect(redo()).rejects.toThrow(`No seminar ${ID}`);
  });
});
