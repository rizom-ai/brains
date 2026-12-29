import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import type { BaseEntity, EntityService } from "@brains/entity-service";
import { createTestDirectory } from "@brains/test-utils";
import { faqDocument, faqMetadata, readFaq } from "../src/lib/faq-body";
import {
  openFoldStorage,
  readFold,
  reconcileFold,
  seedFold,
} from "./helpers/fold-storage";

describe("FAQ reconciliation with atomic SQLite folding", () => {
  let directory: Awaited<ReturnType<typeof createTestDirectory>>;
  let service: EntityService;
  beforeEach(async () => {
    directory = await createTestDirectory("faq-fold");
    service = await openFoldStorage(directory.dir);
    await seedFold(service);
  });
  afterEach(async () => {
    service.close();
    await directory.cleanup();
  });

  it.each([
    ["source", "source"],
    ["target", "source"],
    ["source", "target"],
    ["target", "target"],
  ] as const)(
    "preserves both when %s is published during %s's job",
    async (id, job) => {
      const fold = service.foldEntity.bind(service);
      spyOn(service, "foldEntity").mockImplementationOnce(async (request) => {
        const current = await readFold(service, id);
        if (!current) throw new Error("Missing fixture");
        const parsed = readFaq(current, "body");
        const fields = { ...parsed.frontmatter, status: "published" as const };
        await service.updateEntity({
          entity: {
            ...current,
            visibility: "public",
            content: faqDocument(fields, parsed.answer, parsed.alternatives),
            metadata: faqMetadata(fields),
          },
          options: { contentForm: "document" },
        });
        return fold(request);
      });
      expect(await reconcileFold(service, job)).toEqual({
        outcome: "changed",
      });
      expect((await readFold(service, "source"))?.metadata.asked).toBe(2);
      expect((await readFold(service, "target"))?.metadata.asked).toBe(3);
      const published = await service.getEntity({
        entityType: "faq",
        id,
        visibilityScope: "public",
        publishedOnly: true,
      });
      expect(published).not.toBeNull();
      if (id === "target")
        expect(published?.content).not.toContain("Answer source");
    },
  );

  it("folds once when both members' jobs fold the pair at once", async () => {
    const fold = service.foldEntity.bind(service);
    // Both jobs reach the fold before either commits.
    const bothFolding = Promise.withResolvers<void>();
    let folding = 0;
    spyOn(service, "foldEntity").mockImplementation(async (request) => {
      folding += 1;
      if (folding === 2) bothFolding.resolve();
      await bothFolding.promise;
      return fold(request);
    });
    const jobs = (["source", "target"] as const).map((id) =>
      reconcileFold(service, id).finally(() => bothFolding.resolve()),
    );

    const outcomes = await Promise.all(jobs);

    expect(folding).toBe(2);
    const folded = outcomes.filter((result) => result.outcome === "folded");
    expect(folded).toEqual([{ outcome: "folded", into: "target" }]);
    const loser = outcomes.find((result) => result.outcome !== "folded");
    expect(["changed", "gone"]).toContain(loser?.outcome ?? "");
    expect(await readFold(service, "source")).toBeNull();
    const target = await readFold(service, "target");
    expect(target?.metadata.asked).toBe(5);
    expect(readFaq(target ?? { content: "" }, "body")).toMatchObject({
      answer: "Answer target",
      alternatives: [{ answer: "Answer source" }],
    });
    expect(
      await service.listEntities({
        entityType: "faq",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    ).toHaveLength(1);
    // Neither job recreates anything when it runs again.
    expect(await reconcileFold(service, "source")).toEqual({ outcome: "gone" });
    expect(await reconcileFold(service, "target")).toEqual({
      outcome: "unique",
    });
    expect(await readFold(service, "source")).toBeNull();
    expect((await readFold(service, "target"))?.metadata.asked).toBe(5);
  });

  it("folds nothing kept here into a FAQ the public reads, whoever runs it", async () => {
    const change = async (
      id: "source" | "target",
      fields: Partial<BaseEntity>,
    ): Promise<void> => {
      const faq = await readFold(service, id);
      if (!faq) throw new Error(`No ${id}`);
      await service.updateEntity({ entity: { ...faq, ...fields } });
    };
    await change("source", { fromBrains: ["third.example"] });
    await change("source", { visibility: "public" });
    await change("target", { visibility: "public" });

    expect(await reconcileFold(service, "source")).toEqual({
      outcome: "kept-apart",
      from: "target",
    });
    // The public one does not find it: it reads as the public does.
    expect(await reconcileFold(service, "target")).toEqual({
      outcome: "unique",
    });

    const target = await service.getEntity({
      entityType: "faq",
      id: "target",
      visibilityScope: "public",
    });
    expect(target?.content).toContain("Answer target");
    expect(target?.metadata["asked"]).toBe(3);
    expect(await readFold(service, "source")).not.toBeNull();
  });

  it("rechecks the matched question when obtaining the target write snapshot", async () => {
    const getSnapshot = service.getEntityWriteSnapshot.bind(service);
    spyOn(service, "getEntityWriteSnapshot").mockImplementation(
      async (request) => {
        if (request.id === "target") {
          const target = await readFold(service, "target");
          if (!target) throw new Error("Missing target");
          const fields = {
            ...target.metadata,
            question: "A different question?",
          };
          await service.updateEntity({
            entity: {
              ...target,
              content: faqDocument(fields, "Different answer"),
              metadata: faqMetadata(fields),
            },
            options: { contentForm: "document" },
          });
        }
        return getSnapshot(request);
      },
    );
    expect(await reconcileFold(service)).toEqual({ outcome: "changed" });
    expect((await readFold(service, "source"))?.metadata.asked).toBe(2);
    expect((await readFold(service, "target"))?.metadata.question).toBe(
      "A different question?",
    );
  });

  it("retries a same-question target edit without losing its answer or double-counting", async () => {
    const fold = service.foldEntity.bind(service);
    spyOn(service, "foldEntity").mockImplementationOnce(async (request) => {
      const target = await readFold(service, "target");
      if (!target) throw new Error("Missing target");
      const fields = { ...target.metadata, asked: 5 };
      await service.updateEntity({
        entity: {
          ...target,
          content: faqDocument(fields, "Edited answer"),
          metadata: faqMetadata(fields),
        },
        options: { contentForm: "document" },
      });
      return fold(request);
    });
    expect(await reconcileFold(service)).toEqual({
      outcome: "folded",
      into: "target",
    });
    expect(await readFold(service, "source")).toBeNull();
    const target = await readFold(service, "target");
    expect(target?.metadata.asked).toBe(7);
    expect(readFaq(target ?? { content: "" }, "body")).toMatchObject({
      answer: "Edited answer",
      alternatives: [{ answer: "Answer source" }],
    });
  });

  it("leaves an unchanged source retryable when target contention exhausts the bound", async () => {
    const fold = service.foldEntity.bind(service);
    const contended = spyOn(service, "foldEntity").mockImplementation(
      async (request) => {
        const target = await readFold(service, "target");
        if (!target) throw new Error("Missing target");
        const fields = { ...target.metadata, asked: target.metadata.asked + 1 };
        await service.updateEntity({
          entity: {
            ...target,
            content: faqDocument(fields, "Concurrent answer"),
            metadata: faqMetadata(fields),
          },
          options: { contentForm: "document" },
        });
        return fold(request);
      },
    );
    const failure = await reconcileFold(service).catch(
      (error: unknown) => error,
    );
    expect(failure).toMatchObject({
      message: "FAQ target kept changing during fold",
    });
    expect(contended).toHaveBeenCalledTimes(3);
    expect((await readFold(service, "source"))?.metadata.asked).toBe(2);
    expect((await readFold(service, "target"))?.metadata.asked).toBe(6);
    contended.mockRestore();
    expect(await reconcileFold(service)).toEqual({
      outcome: "folded",
      into: "target",
    });
    expect((await readFold(service, "target"))?.metadata.asked).toBe(8);
  });

  it("does not resurrect a source after an observed post-commit failure", async () => {
    const fold = service.foldEntity.bind(service);
    spyOn(service, "foldEntity").mockImplementationOnce(async (request) => {
      await fold(request);
      throw new Error("Lost acknowledgement after commit");
    });
    expect(
      await reconcileFold(service).catch((error: unknown) => error),
    ).toMatchObject({ message: "Lost acknowledgement after commit" });
    expect(await readFold(service, "source")).toBeNull();
    expect((await readFold(service, "target"))?.metadata.asked).toBe(5);
    expect(await reconcileFold(service)).toEqual({ outcome: "gone" });
    expect((await readFold(service, "target"))?.metadata.asked).toBe(5);
  });

  it("retries a refused write without restore or double-counting", async () => {
    const before = await readFold(service, "source");
    const fold = service.foldEntity.bind(service);
    spyOn(service, "foldEntity").mockImplementationOnce((request) =>
      fold({
        ...request,
        options: {
          beforeWrite: async () => {
            throw new Error("Write refused");
          },
        },
      }),
    );
    expect(
      await reconcileFold(service).catch((error: unknown) => error),
    ).toMatchObject({ message: "Write refused" });
    expect(await readFold(service, "source")).toEqual(before);
    expect((await readFold(service, "target"))?.metadata.asked).toBe(3);
    expect(await reconcileFold(service)).toEqual({
      outcome: "folded",
      into: "target",
    });
    expect((await readFold(service, "target"))?.metadata.asked).toBe(5);
  });
});
