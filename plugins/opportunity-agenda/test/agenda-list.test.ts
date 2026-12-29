import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { z } from "@brains/utils/zod";
import { ada, brain, type Brain, type Record_ } from "./brain";

const RECORDS: Record_[] = [
  {
    id: "harbor",
    created: "2026-12-01T09:00:00.000Z",
    metadata: {
      title: "Harbor fund",
      status: "in",
      organization: "Northwind",
      amount: "€20k",
      nextStep: "Call Ines",
      deadline: "2027-03-01",
      place: "Pier",
    },
  },
  {
    id: "lumen",
    created: "2026-12-02T09:00:00.000Z",
    metadata: {
      title: "Lumen seed",
      status: "drafting",
      kind: "investment",
      deadline: "2027-01-10",
    },
  },
  {
    id: "okf",
    created: "2026-12-03T09:00:00.000Z",
    body: "For open tools in small towns.",
    metadata: { title: "Open knowledge grant", status: "watch" },
  },
  {
    id: "tern",
    created: "2026-12-04T09:00:00.000Z",
    metadata: {
      title: "Tern call",
      status: "submitted",
      submittedAt: "2026-11-20",
      decisionBy: "2027-02-01",
    },
  },
  {
    id: "won-one",
    created: "2026-11-01T09:00:00.000Z",
    metadata: { title: "Old win", status: "won", submittedAt: "2026-06-01" },
  },
  {
    id: "lost-one",
    created: "2026-11-02T09:00:00.000Z",
    metadata: { title: "Old loss", status: "lost" },
  },
  {
    id: "passed-one",
    created: "2026-11-03T09:00:00.000Z",
    metadata: {
      title: "US program",
      status: "passed",
      passedReason: "US entities only",
    },
  },
];

const badges = z.array(
  z.object({ label: z.string(), tone: z.string().optional() }),
);
const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  metadata: z.array(z.string()).optional(),
  badges: badges.optional(),
  link: z.unknown(),
  actionsLabel: z.string().optional(),
  leadActions: z.number().optional(),
  actions: z
    .array(
      z.looseObject({
        actionId: z.string(),
        label: z.string(),
        dropTarget: z.string().optional(),
      }),
    )
    .optional(),
});
const matrixSchema = z.object({
  type: z.literal("matrix"),
  cells: z.array(
    z.looseObject({
      id: z.string(),
      label: z.string(),
      count: z.number(),
      more: z.object({ label: z.string(), target: z.unknown() }).optional(),
      items: z.array(itemSchema),
    }),
  ),
});
const listSchema = z.object({
  type: z.literal("list"),
  empty: z.string(),
  items: z.array(itemSchema),
});
const viewSchema = z.looseObject({
  viewQuery: z.unknown(),
  headQuery: z.looseObject({
    options: z.array(z.looseObject({ value: z.string(), count: z.number() })),
  }),
  blocks: z.array(z.looseObject({ type: z.string(), id: z.string() })),
});

const made: Brain[] = [];
afterEach(async () => {
  await Promise.all(made.splice(0).map((each) => each.close()));
});

async function opened(records: Record_[] = RECORDS): Promise<Brain> {
  const one = await brain(records);
  made.push(one);
  return one;
}

async function page(
  { registration }: Brain,
  query: Record<string, string>,
): Promise<z.output<typeof viewSchema>> {
  return z
    .object({ view: viewSchema })
    .parse(await registration.dataProvider(ada, query)).view;
}

async function shown<T>(
  on: Brain,
  query: Record<string, string>,
  schema: z.ZodType<T>,
): Promise<T> {
  const detail = (await page(on, query)).blocks.find(
    (block) => block.type === "detail",
  );
  return schema.parse(detail?.["master"]);
}

const list = async (
  on: Brain,
  query: Record<string, string> = {},
): Promise<z.output<typeof itemSchema>[]> =>
  (await shown(on, { view: "list", ...query }, listSchema)).items;

const ids = (items: { id: string }[]): string[] => items.map(({ id }) => id);

describe("opportunities on one page", () => {
  it("shows the agenda first, and the same records as a board or a list", async () => {
    const on = await opened();
    const { registration } = on;
    expect((await page(on, {})).viewQuery).toEqual({
      key: "view",
      label: "View",
      allLabel: "Agenda",
      allFirst: true,
      options: [
        { value: "board", label: "Board" },
        { value: "list", label: "List" },
      ],
    });
    // The page is the list of them, so the Library has no other of it.
    expect(registration.opens).toMatchObject({
      entityType: "opportunity",
      list: { view: "list" },
    });
    expect(registration.lifecycle).not.toHaveProperty("libraryViews");
  });

  it("has a column for every open status, with how many are there", async () => {
    const on = await opened();
    const { cells } = await shown(on, { view: "board" }, matrixSchema);
    expect(
      cells.map(({ label, count, items }) => [label, count, ids(items)]),
    ).toEqual([
      ["Watch", 1, ["okf"]],
      ["In", 1, ["harbor"]],
      ["Drafting", 1, ["lumen"]],
      ["Submitted", 1, ["tern"]],
    ]);
    const narrowed = await shown(
      on,
      { view: "board", lens: "investments" },
      matrixSchema,
    );
    expect(narrowed.cells.map(({ count }) => count)).toEqual([0, 0, 1, 0]);
  });

  it("moves a record by its column, unless the move asks something first", async () => {
    const on = await opened();
    const { cells } = await shown(on, { view: "board" }, matrixSchema);
    const moves = (id: string): unknown[] =>
      (
        cells.flatMap(({ items }) => items).find((item) => item.id === id)
          ?.actions ?? []
      ).map(({ label, dropTarget }) => [label, dropTarget]);
    expect(moves("okf")).toEqual([
      ["Go for it", "in"],
      ["Pass…", undefined],
    ]);
    expect(moves("lumen")).toEqual([
      ["Done…", undefined],
      ["Submitted…", undefined],
      ["Back to in", "in"],
      ["Pass…", undefined],
    ]);
    expect(moves("tern")).toEqual([
      ["Set date…", undefined],
      ["Won", undefined],
      ["Lost", undefined],
    ]);
  });

  it("shows the latest of a full column, and leads to the rest", async () => {
    const on = await opened(
      Array.from({ length: 30 }, (_, index) => ({
        id: `lead-${index}`,
        created: `2026-11-${String(index + 1).padStart(2, "0")}T09:00:00.000Z`,
        metadata: { title: `Lead ${index}`, status: "watch" as const },
      })),
    );
    const { cells } = await shown(on, { view: "board" }, matrixSchema);
    expect(cells[0]).toMatchObject({
      count: 30,
      more: {
        label: "All 30",
        target: { kind: "query", query: { view: "list", status: "watch" } },
      },
    });
    expect(cells[0]?.items).toHaveLength(25);
    expect(cells[0]?.items[0]?.id).toBe("lead-29");
  });

  it("lists every record, last changed first, and where each stands", async () => {
    const on = await opened();
    const items = await list(on);
    expect(ids(items)).toEqual([
      "tern",
      "okf",
      "lumen",
      "harbor",
      "passed-one",
      "lost-one",
      "won-one",
    ]);
    const of = (id: string): z.output<typeof itemSchema> | undefined =>
      items.find((item) => item.id === id);
    expect(of("harbor")).toMatchObject({
      title: "Harbor fund",
      metadata: ["grant", "Northwind", "€20k"],
      description: "Next: Call Ines",
      badges: [{ label: "In" }, { label: "deadline 1 Mar" }],
      actionsLabel: "Move",
    });
    expect(of("harbor")?.leadActions).toBeUndefined();
    expect(of("won-one")?.badges).toEqual([{ label: "Won", tone: "good" }]);
    expect(of("passed-one")?.description).toBe("US entities only");
    expect(of("passed-one")?.actions).toBeUndefined();
  });

  it.each([
    [{ q: "small TOWNS" }, ["okf"]],
    [{ q: "northwind" }, ["harbor"]],
    [{ q: "pier" }, ["harbor"]],
    [{ q: "us entities" }, ["passed-one"]],
    [{ status: "lost" }, ["lost-one"]],
    [{ q: "old", status: "won" }, ["won-one"]],
    [{ lens: "investments" }, ["lumen"]],
    [{ q: "nobody" }, []],
    // Something it does not know narrows nothing.
    [
      { status: "archived", sort: "size", lens: "grants" },
      ["tern", "okf", "harbor", "passed-one", "lost-one", "won-one"],
    ],
  ])("finds by its words, status and lens: %p", async (query, expected) => {
    expect(ids(await list(await opened(), query))).toEqual(expected);
  });

  it("puts the soonest date first when asked, those without one last", async () => {
    const sorted = ids(await list(await opened(), { sort: "due" }));
    expect(sorted.slice(0, 3)).toEqual(["lumen", "tern", "harbor"]);
    expect(sorted).toHaveLength(7);
  });

  it("lists one with a fault in it first, so it can be found and corrected", async () => {
    const on = await opened();
    const read = on.service.listEntities.bind(on.service);
    // A file changed by hand can say what a save here would refuse.
    spyOn(on.service, "listEntities").mockImplementation(
      async (request: Parameters<typeof read>[0]) => {
        const entities = await read(request);
        for (const entity of entities)
          if (entity.id === "okf") entity.metadata["deadline"] = "someday";
        return entities;
      },
    );
    const [first, ...rest] = await list(on);
    expect(first).toMatchObject({
      id: "okf",
      title: "Open knowledge grant",
      badges: [{ label: "Needs correcting", tone: "error" }],
      link: { kind: "query", query: { opportunity: "okf", triage: null } },
    });
    expect(first?.actions).toBeUndefined();
    expect(rest).toHaveLength(6);
    expect(ids(await list(on, { q: "KNOWLEDGE" }))).toEqual(["okf"]);
    expect(ids(await list(on, { q: "harbor" }))).toEqual(["harbor"]);
    // What cannot be read has no kind, and no place among the open ones.
    expect(ids(await list(on, { lens: "investments" }))).toEqual(["lumen"]);
    const { cells } = await shown(on, { view: "board" }, matrixSchema);
    expect(cells[0]?.count).toBe(0);
  });

  it("counts under each lens what the list or the board holds", async () => {
    const on = await opened();
    const counts = async (query: Record<string, string>): Promise<number[]> =>
      (await page(on, query)).headQuery.options.map(({ count }) => count);
    expect(await counts({})).toEqual([1, 3, 0]);
    expect(await counts({ view: "board" })).toEqual([1, 3, 0]);
    expect(await counts({ view: "list" })).toEqual([1, 6, 0]);
    expect(await counts({ view: "list", status: "passed" })).toEqual([0, 1, 0]);
  });

  it("offers the filters with the list alone, and pages through a long one", async () => {
    const on = await opened(
      Array.from({ length: 60 }, (_, index) => ({
        id: `lead-${index}`,
        metadata: { title: `Lead ${index}`, status: "watch" as const },
      })),
    );
    const blocks = async (query: Record<string, string>): Promise<string[]> =>
      (await page(on, query)).blocks.map(({ id }) => id);
    expect(await blocks({})).toEqual(["agenda-detail"]);
    expect(await blocks({ view: "board" })).toEqual(["add", "agenda-detail"]);
    expect(await blocks({ view: "list" })).toEqual([
      "opportunity-filters",
      "add",
      "agenda-detail",
      "opportunity-pages",
    ]);
    const first = ids(await list(on));
    const next = ids(await list(on, { offset: "50" }));
    expect([first.length, next.length]).toEqual([50, 10]);
    expect(new Set([...first, ...next]).size).toBe(60);
    expect(
      (await page(on, { view: "list", offset: "50" })).blocks.at(-1),
    ).toMatchObject({ pagination: { offset: 50, limit: 50, total: 60 } });
  });

  it("opens a record beside the list and the board as it does beside the agenda", async () => {
    const on = await opened();
    for (const view of ["list", "board"])
      expect(
        (await page(on, { view, opportunity: "lost-one" })).blocks.find(
          ({ id }) => id === "agenda-detail",
        ),
      ).toMatchObject({
        queryKey: "opportunity",
        open: { forId: "lost-one", title: "Old loss" },
      });
  });

  it("has the brain read what the list was narrowed to", async () => {
    const { registration, tools } = await opened();
    expect(
      registration.ask?.reading({
        view: "list",
        q: "old",
        status: "lost",
        lens: "grants",
      }).input,
    ).toEqual({ view: "list", q: "old", status: "lost", lens: "grants" });
    // The agenda has no such filters, whatever its address still says.
    expect(
      registration.ask?.reading({ q: "old", status: "lost" }).input,
    ).toEqual({});
    const { list: tool } = await tools();
    const answer = JSON.stringify(
      await tool.handler(
        { q: "us entities" },
        {
          interfaceType: "matrix",
          actor: { kind: "user", userId: "u-ada" },
          displayName: "Ada Lind",
          userPermissionLevel: "admin",
        },
      ),
    );
    expect(answer).toContain('"found":{"total":1');
    expect(answer).toContain("US entities only");
  });
});
