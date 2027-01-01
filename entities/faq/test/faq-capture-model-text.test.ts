import { afterEach, describe, expect, test } from "bun:test";
import { createTestDirectory } from "@brains/test-utils";
import {
  openCaptureStorage,
  type CaptureFixture,
} from "./helpers/capture-storage";
import { faqDocument, faqMetadata, readFaq } from "../src/lib/faq-body";

/**
 * A model adds to the answer it rewrites: a title of its own, a closing
 * remark, a comment. The capture stores its FAQ all the same.
 */

const ANSWER =
  "<!-- rewritten -->\n\n# Our services\n\nWe build brains.\n\nA closing remark.\n\n<!--\nmade by a model\n\n## for the FAQ\n-->";
const KEPT = "# Our services\n\nWe build brains.\n\nA closing remark.";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

async function capturing(
  answer: string,
  targetId?: string,
): Promise<CaptureFixture> {
  const directory = await createTestDirectory();
  const fixture = await openCaptureStorage(directory.dir, {
    classification: { reusable: true, question: "What do you offer?", answer },
    ...(targetId !== undefined && { targetId }),
  });
  close = async (): Promise<void> => {
    fixture.close();
    await directory.cleanup();
  };
  return fixture;
}

async function faq(
  { service }: CaptureFixture,
  id: string,
): Promise<ReturnType<typeof readFaq>> {
  const held = await service.getEntity({ entityType: "faq", id });
  if (!held) throw new Error(`No faq ${id}`);
  return readFaq(held, "body");
}

describe("a captured answer with text of the model's own", () => {
  test("becomes a FAQ, without the comments", async () => {
    const fixture = await capturing(ANSWER);

    const result = await fixture.process();

    expect(result).toMatchObject({ captured: true, merged: false });
    if (!result.captured) throw new Error("Nothing captured");
    expect((await faq(fixture, result.entityId)).answer).toBe(KEPT);
  });

  test("becomes another answer to a FAQ that asks the same", async () => {
    const fixture = await capturing(ANSWER, "target");
    const fields = {
      question: "What do you offer?",
      status: "draft" as const,
      asked: 1,
    };
    await fixture.service.createEntity({
      entity: {
        id: "target",
        entityType: "faq",
        content: faqDocument(fields, "Original answer."),
        metadata: faqMetadata(fields),
      },
      options: { contentForm: "document" },
    });

    expect(await fixture.process()).toMatchObject({
      captured: true,
      merged: true,
    });
    expect((await faq(fixture, "target")).alternatives).toEqual([
      { answer: KEPT },
    ]);
  });

  test("is no answer when it is a comment alone", async () => {
    const fixture = await capturing("<!-- nothing to add -->");

    expect(await fixture.process()).toEqual({
      captured: false,
      reason: "not-reusable",
    });
  });
});
