import { expect, it } from "bun:test";
import { selectEvidence } from "../src/project-evidence";

it("scans full authorized membership, pins an older call and finds text past the excerpt boundary", async () => {
  const rows = Array.from({ length: 505 }, (_, i) => ({
    id: String(i),
    entityType: i === 504 ? "opportunity" : "note",
    content:
      i === 504
        ? "Deliver a hydrophone."
        : i === 503
          ? "x".repeat(8000) + " hydrophone quote"
          : "general",
    updated: String(i),
  }));
  const offsets: number[] = [];
  const load = async (
    offset: number,
  ): Promise<{ total: number; entities: typeof rows }> => {
    offsets.push(offset);
    return { total: rows.length, entities: rows.slice(offset, offset + 100) };
  };
  const read = await selectEvidence(
    load,
    { project: "p", opportunity: "504", focus: "hydrophone" },
    new AbortController().signal,
  );
  expect(offsets).toEqual([0, 100, 200, 300, 400, 500]);
  expect(read.total).toBe(505);
  expect(read.records.length).toBe(40);
  expect(read.records[0]?.id).toBe("504");
  expect(read.records[1]?.content).toContain("hydrophone quote");
  expect(read.records[1]?.content.length).toBeLessThanOrEqual(5000);
  expect(Object.keys(read.versions)).toHaveLength(505);
  await expect(
    selectEvidence(
      load,
      { project: "p", opportunity: "not-linked" },
      new AbortController().signal,
    ),
  ).rejects.toThrow();
  rows.copyWithin(503, 0, 1);
  await expect(
    selectEvidence(load, { project: "p" }, new AbortController().signal),
  ).rejects.toThrow();
});
