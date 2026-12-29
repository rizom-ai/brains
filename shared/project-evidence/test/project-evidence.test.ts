import { expect, it } from "bun:test";
import { selectEvidence } from "../src/project-evidence";

it("prioritizes earlier decisions and outcomes, retaining local application addresses only", async () => {
  const rows = Array.from({ length: 42 }, (_, i) => ({
    id: `item-${i}`,
    entityType: i === 41 ? "opportunity" : i === 40 ? "review" : "action-item",
    content: "Work",
    updated: "then",
    metadata:
      i === 41
        ? {
            status: "won",
            applications: ["note/saved", "@elsewhere.org/note/foreign"],
          }
        : {},
  }));
  const selected = await selectEvidence(
    async () => ({ entities: rows, total: rows.length }),
    { mode: "precedent" },
    new AbortController().signal,
  );
  expect(selected.records.map((r) => r.entityType)).toEqual([
    "review",
    "opportunity",
  ]);
  expect(selected.linked).toEqual(["saved"]);
});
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
    { opportunity: "504", focus: "hydrophone" },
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
      { opportunity: "not-linked" },
      new AbortController().signal,
    ),
  ).rejects.toThrow("No linked opportunity");
  rows.copyWithin(503, 0, 1);
  await expect(
    selectEvidence(load, {}, new AbortController().signal),
  ).rejects.toThrow();
});

it("takes the opportunity by its title, names the linked ones when it is another, and asks when two are called the same", async () => {
  interface Call {
    id: string;
    entityType: string;
    updated: string;
    content: string;
    title: string;
  }
  const call = (id: string, title: string): Call => ({
    id,
    entityType: "opportunity",
    updated: "1",
    content: title,
    title,
  });
  const select = async (
    entities: Call[],
    opportunity: string,
  ): Promise<string | undefined> =>
    (
      await selectEvidence(
        async () => ({ total: entities.length, entities }),
        { opportunity },
        new AbortController().signal,
      )
    ).opportunity;
  const harbor = call("harbor-1", "Harbor Fund");
  expect(await select([harbor], " harbor fund ")).toBe("harbor-1");
  expect(await select([harbor, call("x", "harbor-1")], "harbor-1")).toBe(
    "harbor-1",
  );
  await expect(select([harbor], "River Fund")).rejects.toThrow("Harbor Fund");
  await expect(
    select([harbor, call("harbor-2", "Harbor fund")], "Harbor Fund"),
  ).rejects.toThrow("harbor-2");
  await expect(select([], "River Fund")).rejects.toThrow(
    "No opportunity you can read",
  );
});
