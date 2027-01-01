import { afterEach, describe, expect, it } from "bun:test";
import type { StudioWorkspaceRegistration, ToolContext } from "@brains/plugins";
import { opportunityMetadataSchema } from "@brains/opportunity-pipeline";
import { z } from "@brains/utils/zod";
import { suggestionBasis } from "../src/suggestion-basis";
import { ada, brain, sam, type Brain, type Mail, type Record_ } from "./brain";

/** A record with a suggestion prepared from what it says now. */
function suggested(
  record: Record_,
  call: "go" | "pass",
  reason: string,
  fit: string,
): Record_ {
  // The brain here registers the type through a test adapter, read as a
  // document.
  const basis = suggestionBasis(
    {
      content: record.body ?? "",
      metadata: opportunityMetadataSchema.parse({
        kind: "grant",
        applicant: "foundation",
        ...record.metadata,
      }),
    },
    "document",
  );
  return {
    ...record,
    metadata: {
      ...record.metadata,
      suggestedCall: call,
      suggestedReason: reason,
      suggestedFit: fit,
      suggestionBasis: basis,
      suggestionPreparedAt: "2026-12-10T10:00:00.000Z",
    },
  };
}

// Today is 2026-12-11 (NOW in ./brain).
const ACT_NOW: Record_[] = [
  {
    id: "commons-fund",
    metadata: {
      title: "Commons Infrastructure Fund",
      status: "drafting",
      kind: "grant",
      organization: "Commons Infrastructure Trust",
      amount: "€60k",
      deadline: "2026-12-08",
      nextStep: "Submit the full application",
    },
  },
  {
    id: "civic-challenge",
    metadata: {
      title: "Civic Data Challenge",
      status: "in",
      kind: "call",
      amount: "€25k",
      deadline: "2026-11-30",
      nextStep: "Ask whether a late entry is accepted",
      sources: ["mail-item/m1"],
    },
  },
  {
    id: "northwind",
    metadata: {
      title: "Northwind Impact Ventures",
      status: "in",
      kind: "investment",
      amount: "€250k",
      deadline: "2026-12-18",
      nextStep: "Send the pitch deck and budget",
    },
  },
  {
    id: "aster-seed",
    created: "2026-11-20T09:00:00.000Z",
    metadata: {
      title: "Aster Seed Partners",
      status: "watch",
      kind: "investment",
      deadline: "2026-12-25",
    },
  },
  {
    id: "archive-call",
    metadata: {
      title: "Archive and AI open call",
      status: "submitted",
      kind: "call",
      amount: "€40k",
      submittedAt: "2026-10-01",
      decisionBy: "2026-12-01",
    },
  },
];

const NEXT_STEPS: Record_[] = [
  {
    id: "harbor",
    metadata: {
      title: "Harbor Capital",
      status: "in",
      kind: "investment",
      amount: "€500k",
      nextStep: "Book an intro call with the partner",
    },
  },
  {
    id: "regional-call",
    metadata: {
      title: "Regional innovation call",
      status: "drafting",
      kind: "call",
      amount: "€120k",
      deadline: "2027-01-15",
      nextStep: "Draft the one-page project summary",
    },
  },
  {
    id: "lumen",
    metadata: {
      title: "Lumen Angels",
      status: "in",
      kind: "investment",
      amount: "€150k",
      nextStep: "Follow up on last week's meeting",
    },
  },
  {
    id: "beacon",
    metadata: {
      title: "Beacon Ventures",
      status: "in",
      kind: "investment",
      amount: "$150k",
      nextStep: "Answer the term sheet questions",
    },
  },
  {
    id: "library",
    metadata: {
      title: "City library network",
      status: "in",
      kind: "client",
      amount: "€18k",
      nextStep: "Send the pilot proposal",
    },
  },
  {
    id: "heritage",
    metadata: {
      title: "European heritage programme",
      status: "in",
      kind: "programme",
      amount: "€90k",
      deadline: "2027-02-03",
      nextStep: "Confirm the consortium partner",
    },
  },
  {
    id: "meridian",
    metadata: {
      title: "Meridian Seed Fund",
      status: "in",
      kind: "investment",
      amount: "€300k",
      nextStep: "Share the data room link",
    },
  },
  {
    id: "stipend",
    metadata: {
      title: "Open Knowledge stipend",
      status: "in",
      kind: "fellowship",
      amount: "6 months stipend",
      nextStep: "Write the motivation letter",
    },
  },
  {
    id: "regional-partnership",
    metadata: {
      title: "Regional partnership",
      status: "in",
      kind: "partnership",
    },
  },
];

const DECIDE: Record_[] = [
  {
    id: "okf",
    created: "2026-12-10T09:00:00.000Z",
    body: "A year's funding for one person building open tools.",
    metadata: {
      title: "Open Knowledge Fellowship 2027",
      status: "watch",
      kind: "fellowship",
      organization: "Open Knowledge Institute",
      amount: "€36k",
      deadline: "2027-01-18",
      sources: ["mail-item/m2"],
    },
  },
  suggested(
    {
      id: "climate",
      created: "2026-12-05T09:00:00.000Z",
      metadata: {
        title: "Climate tech accelerator, spring batch",
        status: "watch",
        kind: "programme",
        organization: "Greenhouse Labs",
        amount: "€20k + 6% equity",
      },
    },
    "go",
    "Matches the commons work; the deadline leaves time.",
    "The programme funds open climate data tools.",
  ),
  suggested(
    {
      id: "us-grant",
      created: "2026-12-01T09:00:00.000Z",
      metadata: {
        title: "US digital public goods grant",
        status: "watch",
        kind: "grant",
        amount: "$75k",
      },
    },
    "pass",
    "US entities only.",
    "It funds public goods, but only for US entities.",
  ),
];

const WAITING: Record_[] = [
  {
    id: "eu-call",
    metadata: {
      title: "EU open-source infrastructure call",
      status: "submitted",
      kind: "call",
      amount: "€150k",
      submittedAt: "2026-11-01",
      decisionBy: "2027-02-28",
    },
  },
  {
    id: "stimulus",
    metadata: {
      title: "Stimulus fund, digital culture",
      status: "submitted",
      kind: "grant",
      amount: "€25k",
      submittedAt: "2026-11-20",
    },
  },
  {
    id: "bluewater",
    metadata: {
      title: "Bluewater Innovation Prize",
      status: "submitted",
      kind: "competition",
      amount: "€30k",
      submittedAt: "2026-11-15",
      decisionBy: "2027-01-10",
    },
  },
];

const passed = (
  id: string,
  reason: string,
  created: string,
  kind: Record_["metadata"]["kind"] = "grant",
  theme?: string,
): Record_ => ({
  id,
  created,
  metadata: {
    title: `Passed ${id}`,
    status: "passed",
    kind,
    passedReason: reason,
    ...(theme ? { passedTheme: theme } : {}),
  },
});

const ELIGIBILITY = "Eligibility or geography";
const TIMING = "Timing: closed or missed";
const MISMATCH = "Programme or thesis mismatch";

const CLOSED: Record_[] = [
  {
    id: "old-win",
    metadata: {
      title: "Old win",
      status: "won",
      kind: "grant",
      amount: "€40k",
      submittedAt: "2026-06-01",
    },
  },
  { id: "old-loss", metadata: { title: "Old loss", status: "lost" } },
  passed(
    "p1",
    "US entities only",
    "2026-11-01T09:00:00.000Z",
    "grant",
    ELIGIBILITY,
  ),
  passed("p2", "Deadline missed", "2026-11-02T09:00:00.000Z", "grant", TIMING),
  passed(
    "p3",
    "US entities only",
    "2026-11-03T09:00:00.000Z",
    "grant",
    ELIGIBILITY,
  ),
  passed(
    "p4",
    "Thesis mismatch",
    "2026-11-04T09:00:00.000Z",
    "investment",
    MISMATCH,
  ),
  passed("p5", "Equity terms", "2026-11-05T09:00:00.000Z"),
  passed("p6", "Too small", "2026-11-06T09:00:00.000Z"),
  passed("p7", "Not before 2027", "2026-11-07T09:00:00.000Z", "grant", TIMING),
];

const RECORDS: Record_[] = [
  ...ACT_NOW,
  ...NEXT_STEPS,
  ...DECIDE,
  ...WAITING,
  ...CLOSED,
];

const MAILS: Mail[] = [
  { id: "m1", title: "Late entries welcome" },
  { id: "m2", title: "Invitation to apply" },
];

/** One record of a list, by its place. */
function nth(records: readonly Record_[], index: number): Record_ {
  const found = records[index];
  if (!found) throw new Error(`No record at ${index}`);
  return found;
}

const open: Brain[] = [];
afterEach(async () => {
  await Promise.all(open.splice(0).map((each) => each.close()));
});

async function opened(
  records: Record_[] = RECORDS,
  mails: Mail[] = MAILS,
): Promise<Brain> {
  const made = await brain(records, mails);
  open.push(made);
  return made;
}

it("has the brain read what the page shows, at its lens and section", async () => {
  const { registration } = await opened();
  expect(registration.ask?.permission).toBe("admin");
  expect(
    registration.ask?.reading({ lens: "grants", show: "decide", triage: "x" }),
  ).toEqual({
    tool: "opportunity-agenda_list",
    input: { lens: "grants", show: "decide" },
  });
  expect(registration.ask?.reading({ lens: "nonsense" }).input).toEqual({});
});

it("proposes a project without changing the watch record, and refuses a stale proposal after ordinary Go for it", async () => {
  const { registration, service } = await opened();
  const before = await service.getEntity({
    entityType: "opportunity",
    id: "okf",
    visibilityScope: "restricted",
  });
  const input = { id: "okf", hash: before?.contentHash };
  expect(await act(registration, "propose-project", input)).toMatchObject({
    cards: ["Review eligibility"],
    goal: "Prepare a bid",
  });
  expect(
    await service.getEntity({
      entityType: "opportunity",
      id: "okf",
      visibilityScope: "restricted",
    }),
  ).toEqual(before);
  await act(registration, "pursue", { ...record("okf"), from: "watch" });
  expect((await stored(service, "okf"))?.status).toBe("in");
  await expect(
    act(registration, "propose-project", input),
  ).rejects.toMatchObject({ code: "conflict" });
});

it("proposes no task for the next step, which Tasks shows already", async () => {
  const fixture = await brain([
    {
      id: "call",
      metadata: { title: "Call", status: "watch", nextStep: "Read the terms" },
      body: "For building open tools.",
    },
  ]);
  open.push(fixture);
  const { service, registration } = fixture;
  const entry = await service.getEntity({
    entityType: "opportunity",
    id: "call",
    visibilityScope: "restricted",
  });
  expect(
    await act(registration, "propose-project", {
      id: "call",
      hash: entry?.contentHash,
    }),
  ).toMatchObject({ cards: ["Review eligibility"] });
});

it("links exact project membership, counts only unassigned open cards past page one and keeps ordinary pursuit", async () => {
  const fixture = await brain(
    [
      {
        id: "linked",
        metadata: { title: "Call", status: "watch" },
        body: "---\ninitiatives: [H2]\n---\n\nTerms",
      },
      { id: "other", metadata: { title: "Harbor", status: "watch" } },
    ],
    [],
    true,
  );
  open.push(fixture);
  const { service, registration } = fixture;
  await service.createEntity({
    entity: {
      entityType: "project",
      id: "p",
      visibility: "restricted",
      metadata: {
        grouping: "initiatives",
        value: "H2",
        title: "Harbor",
        phase: "active",
      },
      content: "Brief",
    },
  });
  for (let i = 0; i < 103; i++)
    await service.createEntity({
      entity: {
        entityType: "action-item",
        id: `card-${i}`,
        visibility: "restricted",
        metadata: {
          status: i === 0 ? "done" : "open",
          assignedTo: i === 1 ? [{ id: "a" }] : [],
        },
        content: "---\ninitiatives: [H2]\n---\n\nTask",
      },
    });
  const items = rows(await section(registration, "decide"));
  expect(row(items, "linked").links).toContainEqual(
    expect.objectContaining({
      label: "Harbor · 101 to take",
      target: { kind: "launch", launch: { target: "project", value: "H2" } },
    }),
  );
  expect(row(items, "other").links).toContainEqual(
    expect.objectContaining({
      target: {
        kind: "launch",
        launch: { target: "opportunity-project", id: "other" },
      },
    }),
  );
  expect(labels(row(items, "other"))).toContain("Go for it");
});

const targetSchema = z.record(z.string(), z.unknown());

const actionSchema = z.looseObject({
  actionId: z.string(),
  label: z.string().optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  destructive: z.boolean().optional(),
  form: z
    .looseObject({
      fields: z.array(
        z.looseObject({
          name: z.string(),
          control: z.string(),
          required: z.boolean(),
          options: z
            .array(z.object({ value: z.string(), label: z.string() }))
            .optional(),
        }),
      ),
    })
    .optional(),
});

const linkSchema = z.object({ label: z.string(), target: targetSchema });

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  description: z.string().optional(),
  metadata: z.array(z.string()).optional(),
  tone: z.string().optional(),
  count: z.number().optional(),
  badges: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  links: z.array(linkSchema).optional(),
  actionsLabel: z.string().optional(),
  leadActions: z.number().optional(),
  badgePlacement: z.string().optional(),
  actions: z.array(actionSchema).optional(),
});
type Item = z.output<typeof itemSchema>;

const blockSchema = z.looseObject({
  type: z.string(),
  id: z.string().optional(),
});
const cardSchema = z.looseObject({
  type: z.literal("card"),
  id: z.string(),
  label: z.string(),
  metadata: z.array(z.string()).optional(),
  blocks: z.array(blockSchema),
});
type Card = z.output<typeof cardSchema>;

const viewSchema = z.looseObject({
  title: z.string(),
  facts: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  headQuery: z
    .looseObject({
      key: z.string(),
      value: z.string().optional(),
      allLabel: z.string().optional(),
      options: z.array(
        z.object({
          value: z.string(),
          label: z.string(),
          count: z.number().optional(),
        }),
      ),
    })
    .optional(),
  blocks: z.array(
    z.looseObject({
      type: z.literal("detail"),
      queryKey: z.string(),
      master: z.looseObject({
        type: z.literal("columns"),
        id: z.string(),
        primary: z.array(blockSchema),
        aside: z.array(blockSchema),
      }),
      open: z
        .looseObject({
          forId: z.string(),
          title: z.string(),
          record: z
            .object({ entityType: z.string(), id: z.string() })
            .optional(),
          blocks: z.array(blockSchema),
        })
        .optional(),
    }),
  ),
});
type View = z.output<typeof viewSchema>;

async function view(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<View> {
  return z
    .object({ view: viewSchema })
    .parse(await registration.dataProvider(ada, query)).view;
}

function detail(agenda: View): View["blocks"][number] {
  const [body] = agenda.blocks;
  if (!body) throw new Error("The agenda has no body");
  return body;
}

function columns(agenda: View): View["blocks"][number]["master"] {
  return detail(agenda).master;
}

type Opened = NonNullable<View["blocks"][number]["open"]>;

/** What is open beside the list, in the walk or by itself. */
async function pane(
  registration: StudioWorkspaceRegistration,
  query: Record<string, string>,
): Promise<Opened> {
  const { open } = detail(await view(registration, query));
  if (!open) throw new Error("Nothing is open");
  return open;
}

/** Where the walk stands: "1 of 4". */
const position = (open: Opened): unknown =>
  open.blocks.find((block) => block.id === "triage-position")?.["state"];

const textOf = (open: Opened, id: string): unknown =>
  open.blocks.find((block) => block.id === id)?.["text"];

function card(blocks: readonly unknown[], id: string): Card {
  const found = blocks
    .map((block) => cardSchema.safeParse(block))
    .find((parsed) => parsed.success && parsed.data.id === id);
  if (!found?.success) throw new Error(`No ${id} card`);
  return found.data;
}

function inner<T>(
  owner: Pick<Card, "blocks">,
  type: string,
  schema: z.ZodType<T>,
): T {
  const found = owner.blocks.find((block) => block.type === type);
  if (!found) throw new Error(`No ${type} here`);
  return schema.parse(found);
}

const listSchema = z.looseObject({
  type: z.literal("list"),
  presentation: z.string().optional(),
  empty: z.string(),
  items: z.array(itemSchema),
});

function rows(owner: Card): Item[] {
  return inner(owner, "list", listSchema).items;
}

function empty(owner: Card): string {
  return inner(owner, "list", listSchema).empty;
}

function links(owner: Pick<Card, "blocks">): z.output<typeof linkSchema>[] {
  return owner.blocks
    .filter((block) => block.type === "links")
    .flatMap(
      (block) => z.object({ items: z.array(linkSchema) }).parse(block).items,
    );
}

async function section(
  registration: StudioWorkspaceRegistration,
  id: string,
  query?: Record<string, string>,
): Promise<Card> {
  return card(columns(await view(registration, query)).primary, id);
}

/** The records of the page's own list, whatever their status. */
async function listed(
  registration: StudioWorkspaceRegistration,
  query: Record<string, string> = {},
): Promise<Item[]> {
  const shown = z
    .object({
      view: z.object({
        blocks: z.array(z.looseObject({ type: z.string() })),
      }),
    })
    .parse(await registration.dataProvider(ada, { view: "list", ...query }));
  const body = shown.view.blocks.find(({ type }) => type === "detail");
  return listSchema.parse(body?.["master"]).items;
}

async function overview(
  registration: StudioWorkspaceRegistration,
  id: string,
  query?: Record<string, string>,
): Promise<Card> {
  return card(columns(await view(registration, query)).aside, id);
}

const ids = (items: readonly Item[]): string[] => items.map((item) => item.id);

const labels = (item: Item | undefined): string[] =>
  (item?.actions ?? []).map((action) => action.label ?? action.actionId);

function row(items: readonly Item[], id: string): Item {
  const found = items.find((item) => item.id === id);
  if (!found) throw new Error(`No row ${id}`);
  return found;
}

function action(item: Item, label: string): z.output<typeof actionSchema> {
  const found = item.actions?.find((candidate) => candidate.label === label);
  if (!found) throw new Error(`${item.id} offers no ${label}`);
  return found;
}

async function stored(
  service: Brain["service"],
  id: string,
): Promise<z.output<typeof opportunityMetadataSchema> | undefined> {
  const entity = await service.getEntity({
    entityType: "opportunity",
    id,
    visibilityScope: "restricted",
  });
  return entity ? opportunityMetadataSchema.parse(entity.metadata) : undefined;
}

async function act(
  registration: StudioWorkspaceRegistration,
  actionId: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  if (!registration.actionHandler) throw new Error("The agenda has no actions");
  return registration.actionHandler({ actionId, input }, ada);
}

/** What a refused move threw: Studio shows its public message where it was made. */
async function refused(
  registration: StudioWorkspaceRegistration,
  actionId: string,
  input: Record<string, unknown>,
): Promise<unknown> {
  return act(registration, actionId, input).then(
    (output) => ({ notRefused: output }),
    (error: unknown) => error,
  );
}

const record = (entityId: string): Record<string, string> => ({
  entityType: "opportunity",
  entityId,
});

describe("the opportunity agenda", () => {
  it("keeps the agenda admin-only under Work", async () => {
    const { registration } = await opened([]);
    expect(registration.id).toBe("opportunity-agenda:opportunities");
    expect(registration.label).toBe("Opportunities");
    expect(registration.permission).toBe("admin");
    expect(registration.section).toBe("work");
    expect(registration.priority).toBe(17);
    expect(await registration.accessHandler(ada)).toBe(true);
    expect(await registration.accessHandler(sam)).toBe(false);
  });

  it("orders the page by acting: act now, next steps, decide, waiting; the overview beside it", async () => {
    const { registration } = await opened();
    const body = columns(await view(registration));
    expect(body.primary.map((block) => block.id)).toEqual([
      "act-now",
      "next-steps",
      "decide",
      "waiting",
    ]);
    expect(body.aside.map((block) => block.id)).toEqual([
      "reach",
      "in-play",
      "pass-reasons",
      "add",
    ]);
  });

  it("says in the head how many to act on now, next steps and to decide, toning only act-now", async () => {
    const { registration } = await opened();
    expect((await view(registration)).facts).toEqual([
      { label: "5 to act on now", tone: "error" },
      { label: "9 next steps" },
      { label: "3 to decide" },
    ]);
    // Nothing late or due: the line drops that part, and nothing is toned.
    const calm = await opened([
      ...NEXT_STEPS.slice(0, 1),
      ...DECIDE.slice(0, 1),
    ]);
    expect((await view(calm.registration)).facts).toEqual([
      { label: "1 next step" },
      { label: "1 to decide" },
    ]);
    // Only due soon, nothing late: amber.
    const soon = await opened([nth(ACT_NOW, 2)]);
    expect((await view(soon.registration)).facts).toEqual([
      { label: "1 to act on now", tone: "warn" },
    ]);
  });

  describe("act now", () => {
    it("holds what is late or due within 14 days, and decisions overdue, the latest first", async () => {
      const { registration } = await opened();
      const now = await section(registration, "act-now");
      expect(now.label).toBe("Act now");
      expect(now.metadata).toEqual(["5", "late, or due within 14 days"]);
      expect(ids(rows(now))).toEqual([
        "civic-challenge",
        "archive-call",
        "commons-fund",
        "northwind",
        "aster-seed",
      ]);
    });

    it("leads each row with its next step, then the record and the toned date, then one action and More; its title opens it", async () => {
      const { registration } = await opened();
      const items = rows(await section(registration, "act-now"));
      const civic = row(items, "civic-challenge");
      expect(civic.title).toBe("Ask whether a late entry is accepted");
      expect(civic.metadata).toEqual(["Civic Data Challenge", "call", "€25k"]);
      expect(civic.badges).toEqual([
        { label: "deadline 30 Nov · 11 days late", tone: "error" },
      ]);
      expect(civic.tone).toBe("error");
      // The date is the row's fact, under its copy, not beside its moves.
      expect(civic.badgePlacement).toBe("copy");
      expect(civic.leadActions).toBe(1);
      expect(labels(civic)[0]).toBe("Done…");
      expect(civic.links?.map((link) => link.label)).toEqual([
        "from Late entries welcome",
      ]);
      expect(civic["link"]).toEqual({
        kind: "query",
        query: { opportunity: "civic-challenge", triage: null },
      });

      const northwind = row(items, "northwind");
      expect(northwind.badges).toEqual([
        { label: "deadline 18 Dec · in 7 days", tone: "warn" },
      ]);
      expect(northwind.tone).toBe("warn");
      // Without a next step, the record leads.
      const aster = row(items, "aster-seed");
      expect(aster.title).toBe("Aster Seed Partners");
      expect(aster.metadata).toEqual(["investment"]);
      expect(labels(aster)[0]).toBe("Go for it");
      expect(labels(row(items, "commons-fund"))[0]).toBe("Submitted…");
      const archive = row(items, "archive-call");
      expect(archive.badges).toEqual([
        { label: "decision by 1 Dec · 10 days late", tone: "error" },
      ]);
      expect(labels(archive)[0]).toBe("Set date…");
    });

    it("keeps the other moves of a row in its More menu", async () => {
      const { registration } = await opened();
      const items = rows(await section(registration, "act-now"));
      const commons = row(items, "commons-fund");
      expect(commons.actionsLabel).toBe("More");
      expect(labels(commons)).toEqual(["Submitted…", "Back to in", "Pass…"]);
      expect(labels(row(items, "archive-call"))).toEqual([
        "Set date…",
        "Won",
        "Lost",
      ]);
    });

    it("says so when nothing is late or due", async () => {
      const { registration } = await opened(NEXT_STEPS);
      const now = await section(registration, "act-now");
      expect(rows(now)).toEqual([]);
      expect(empty(now)).toBe(
        "Nothing late or due in the next 14 days, and no decision overdue.",
      );
    });
  });

  describe("next steps", () => {
    it("shows in and drafting records as their next step: soonest deadline, then largest amount, then title", async () => {
      const { registration } = await opened();
      const next = await section(registration, "next-steps", { show: "next" });
      expect(ids(rows(next))).toEqual([
        "regional-call",
        "heritage",
        "harbor",
        "meridian",
        "beacon",
        "lumen",
        "library",
        "stipend",
        "regional-partnership",
      ]);
      const harbor = row(rows(next), "harbor");
      expect(harbor.title).toBe("Book an intro call with the partner");
      expect(harbor.metadata).toEqual([
        "Harbor Capital",
        "investment",
        "€500k",
      ]);
      expect(harbor.badges).toBeUndefined();
      expect(row(rows(next), "regional-call").badges).toEqual([
        { label: "deadline 15 Jan" },
      ]);
      // Drafting says so, beside the record.
      expect(row(rows(next), "regional-call").metadata).toEqual([
        "Regional innovation call",
        "call",
        "€120k",
        "drafting",
      ]);
      expect(row(rows(next), "regional-partnership").title).toBe(
        "Regional partnership",
      );
    });

    it("shows the first eight, then Show all, and Show fewer once all show", async () => {
      const { registration } = await opened();
      const first = await section(registration, "next-steps");
      expect(first.metadata).toEqual([
        "9",
        "what you said you'd do, soonest deadline first, then largest",
      ]);
      expect(rows(first)).toHaveLength(8);
      expect(links(first)).toEqual([
        {
          label: "Show all 9",
          target: { kind: "query", query: { show: "next" } },
        },
      ]);
      const all = await section(registration, "next-steps", { show: "next" });
      expect(rows(all)).toHaveLength(9);
      expect(links(all)).toEqual([
        {
          label: "Show fewer",
          target: { kind: "query", query: { show: null } },
        },
      ]);
    });

    it("offers Done… first and keeps the moves in More", async () => {
      const { registration } = await opened();
      const items = rows(await section(registration, "next-steps"));
      const harbor = row(items, "harbor");
      expect(harbor.leadActions).toBe(1);
      expect(harbor.actionsLabel).toBe("More");
      expect(labels(harbor)).toEqual([
        "Done…",
        "Start drafting",
        "Back to watch",
        "Pass…",
      ]);
      expect(labels(row(items, "regional-call"))).toEqual([
        "Done…",
        "Submitted…",
        "Back to in",
        "Pass…",
      ]);
      const done = action(harbor, "Done…");
      expect(
        done.form?.fields.map((field) => [
          field.name,
          field.control,
          field.required,
        ]),
      ).toEqual([["nextStep", "text", true]]);
    });

    it("writes the new next step on Done…", async () => {
      const { registration, service } = await opened();
      expect(
        await act(registration, "done", {
          ...record("harbor"),
          from: "in",
          nextStep: "  Send the deck after the call ",
        }),
      ).toEqual({});
      const after = await stored(service, "harbor");
      expect(after?.nextStep).toBe("Send the deck after the call");
      expect(after?.status).toBe("in");
    });

    it("refuses Done… without a next step, or on a record not in or drafting, as a failure", async () => {
      const { registration, service } = await opened();
      for (const nextStep of [undefined, "  "]) {
        expect(
          await refused(registration, "done", {
            ...record("harbor"),
            ...(nextStep === undefined ? {} : { nextStep }),
          }),
        ).toMatchObject({
          code: "invalid_input",
          publicMessage: "Not saved: say what comes next.",
        });
      }
      expect((await stored(service, "harbor"))?.nextStep).toBe(
        "Book an intro call with the partner",
      );
      expect(
        await refused(registration, "done", {
          ...record("okf"),
          nextStep: "Something",
        }),
      ).toMatchObject({ code: "conflict" });
    });

    it("says so when nothing is being pursued", async () => {
      const { registration } = await opened(DECIDE);
      const next = await section(registration, "next-steps");
      expect(empty(next)).toBe("No next steps: nothing is in or drafting.");
      expect(links(next)).toEqual([]);
    });
  });

  describe("decide", () => {
    it("lists watch records newest first, with Go for it and Pass… on each row", async () => {
      const { registration } = await opened();
      const decide = await section(registration, "decide");
      expect(decide.metadata).toEqual([
        "3",
        "seen, not yet decided; newest first",
      ]);
      expect(ids(rows(decide))).toEqual(["okf", "climate", "us-grant"]);
      const okf = row(rows(decide), "okf");
      expect(okf.title).toBe("Open Knowledge Fellowship 2027");
      expect(okf.metadata).toEqual([
        "fellowship",
        "Open Knowledge Institute",
        "€36k",
      ]);
      expect(okf.badges).toEqual([{ label: "deadline 18 Jan" }]);
      expect(okf.leadActions).toBe(2);
      expect(labels(okf)).toEqual(["Go for it", "Pass…"]);
      expect(JSON.stringify(okf.links)).toContain(
        '"label":"from Invitation to apply"',
      );
    });

    it("shows the suggested call and its reason under a row, and a row without one as it was", async () => {
      const { registration } = await opened();
      const decide = rows(await section(registration, "decide"));
      const climate = row(decide, "climate");
      expect(climate.badges).toEqual([
        { label: "Suggested: go for it", tone: "good" },
      ]);
      expect(climate.badgePlacement).toBe("copy");
      expect(climate.description).toBe(
        "Matches the commons work; the deadline leaves time.",
      );
      const usGrant = row(decide, "us-grant");
      expect(usGrant.badges).toEqual([
        { label: "Suggested: pass", tone: "error" },
      ]);
      expect(usGrant.description).toBe("US entities only.");
      const okf = row(decide, "okf");
      expect(okf.badges).toEqual([{ label: "deadline 18 Jan" }]);
      expect(okf.description).toBeUndefined();
    });

    it("shows no suggestion prepared from what a record no longer says", async () => {
      const [, climate] = DECIDE;
      if (!climate) throw new Error("No climate record");
      const { registration } = await opened([
        { ...climate, body: "Edited since the suggestion." },
      ]);
      const row_ = row(rows(await section(registration, "decide")), "climate");
      expect(row_.badges).toBeUndefined();
      expect(row_.description).toBeUndefined();
    });

    it("shows suggestions only on what is to decide", async () => {
      const [, climate] = DECIDE;
      if (!climate) throw new Error("No climate record");
      const { registration } = await opened([
        {
          ...climate,
          metadata: { ...climate.metadata, status: "in", nextStep: "Apply" },
        },
      ]);
      const text = JSON.stringify(await view(registration));
      expect(text).not.toContain("Suggested");
      expect(text).not.toContain("Matches the commons work");
      // A watch record due soon is acted on now; its call shows in Decide's walk.
      const asterSeed = ACT_NOW.find((each) => each.id === "aster-seed");
      if (!asterSeed) throw new Error("No aster-seed record");
      const due = await opened([
        suggested(asterSeed, "go", "Due soon and fits.", "It fits."),
      ]);
      const actNow = row(
        rows(await section(due.registration, "act-now")),
        "aster-seed",
      );
      expect(JSON.stringify(actNow)).not.toContain("Suggested");
      expect(actNow.description).toBeUndefined();
      const walk = await pane(due.registration, {
        triage: "aster-seed",
      });
      expect(JSON.stringify(walk.blocks)).toContain(
        "Suggested call: go for it",
      );
    });

    it("starts triage at the newest watch record, late ones included", async () => {
      const { registration } = await opened();
      expect(links(await section(registration, "decide"))).toEqual([
        {
          label: "Start triage",
          target: {
            kind: "query",
            query: { triage: "okf", opportunity: null },
          },
        },
      ]);
    });

    it("says so when nothing waits on a decision", async () => {
      const { registration } = await opened(NEXT_STEPS);
      const decide = await section(registration, "decide");
      expect(empty(decide)).toBe("Nothing to decide: every lead has a call.");
      expect(links(decide)).toEqual([]);
    });
  });

  describe("the triage walk", () => {
    it("opens one watch record at a time beside the sections, as any record opens", async () => {
      const { registration } = await opened();
      const body = detail(await view(registration, { triage: "okf" }));
      expect(body.queryKey).toBe("triage");
      expect(body.master.primary.map((block) => block.id)).toContain("decide");
      const focus = await pane(registration, { triage: "okf" });
      expect(focus.forId).toBe("okf");
      expect(focus.title).toBe("Open Knowledge Fellowship 2027");
      expect(position(focus)).toBe("1 of 4");
      const text = JSON.stringify(focus.blocks);
      expect(text).toContain(
        "A year's funding for one person building open tools.",
      );
      expect(text).toContain('{"label":"Deadline","value":"18 Jan 2027"}');
      expect(text).toContain('"label":"Invitation to apply"');
      const moves = inner(
        focus,
        "actions",
        z.object({ items: z.array(actionSchema) }),
      ).items.map((move) => move.label);
      expect(moves).toEqual(["Go for it", "Pass…"]);
      expect(links(focus)).toEqual(
        expect.arrayContaining([
          {
            label: "Skip for now",
            target: { kind: "query", query: { triage: "climate" } },
          },
          {
            label: "Leave triage",
            target: { kind: "query", query: { triage: null } },
          },
        ]),
      );
      // The same record by itself: the walk adds only its own two parts.
      const alone = await pane(registration, { opportunity: "okf" });
      expect(
        focus.blocks.filter(
          (block) =>
            block.id !== "triage-position" && block.id !== "triage-links",
        ),
      ).toEqual(alone.blocks);
    });

    it("shows why it may fit and the suggested call with its reason, when one is prepared", async () => {
      const { registration } = await opened();
      const focus = await pane(registration, { triage: "climate" });
      expect(
        focus.blocks.find((block) => block.id === "record-fit"),
      ).toMatchObject({
        type: "text",
        label: "Why it may fit",
        text: "The programme funds open climate data tools.",
      });
      expect(
        focus.blocks.find((block) => block.id === "record-suggestion"),
      ).toMatchObject({
        type: "notice",
        title: "Suggested call: go for it",
        text: "Matches the commons work; the deadline leaves time.",
        tone: "good",
      });
      const pass = await pane(registration, { triage: "us-grant" });
      expect(
        pass.blocks.find((block) => block.id === "record-suggestion"),
      ).toMatchObject({ title: "Suggested call: pass", tone: "error" });
      // Without a suggestion no call shows.
      const okf = await pane(registration, { triage: "okf" });
      expect(textOf(okf, "record-fit")).toBeUndefined();
      expect(textOf(okf, "record-suggestion")).toBeUndefined();
    });

    it("goes on to the next record once one is decided", async () => {
      const { registration } = await opened();
      await act(registration, "pursue", { ...record("okf"), from: "watch" });
      const focus = await pane(registration, { triage: "okf" });
      // Asked for the one just decided, it shows the next, and Ask with it.
      expect(focus.forId).toBe("okf");
      expect(focus.record).toEqual({
        entityType: "opportunity",
        id: "climate",
      });
      expect(focus.title).toBe("Climate tech accelerator, spring batch");
      expect(position(focus)).toBe("1 of 3");
      await act(registration, "pass", {
        ...record("climate"),
        from: "watch",
        reason: "Equity terms",
      });
      expect((await pane(registration, { triage: "climate" })).title).toBe(
        "US digital public goods grant",
      );
    });

    it("ends the walk after the last record, offering the skipped ones again", async () => {
      const { registration } = await opened();
      const last = await pane(registration, { triage: "aster-seed" });
      expect(position(last)).toBe("4 of 4");
      expect(links(last)).toContainEqual({
        label: "Skip for now",
        target: { kind: "query", query: { triage: null } },
      });
      await act(registration, "pursue", {
        ...record("aster-seed"),
        from: "watch",
      });
      const end = await pane(registration, { triage: "aster-seed" });
      expect(end.title).toBe("End of the walk");
      expect(textOf(end, "triage-end")).toBe("3 still to decide.");
      expect(links(end)).toEqual([
        {
          label: "Start again",
          target: { kind: "query", query: { triage: "okf" } },
        },
        {
          label: "Back to the agenda",
          target: { kind: "query", query: { triage: null } },
        },
      ]);
    });

    it("says when nothing is left to decide", async () => {
      const { registration } = await opened([nth(DECIDE, 2)]);
      await act(registration, "pursue", {
        ...record("us-grant"),
        from: "watch",
      });
      const done = await pane(registration, { triage: "us-grant" });
      expect(done.title).toBe("Nothing left to decide");
      expect(links(done)).toEqual([
        {
          label: "Back to the agenda",
          target: { kind: "query", query: { triage: null } },
        },
      ]);
    });
  });

  describe("an opportunity's own page", () => {
    const words = async (
      registration: StudioWorkspaceRegistration,
      id: string,
    ): Promise<z.output<typeof actionSchema>> =>
      inner(
        await pane(registration, { opportunity: id }),
        "action",
        actionSchema,
      );

    it("is where Studio opens one, beside the list", async () => {
      const { registration } = await opened();
      expect(registration.opens).toEqual({
        entityType: "opportunity",
        queryKey: "opportunity",
        list: { view: "list" },
      });
      const open = await pane(registration, { opportunity: "commons-fund" });
      expect(open.record).toEqual({
        entityType: "opportunity",
        id: "commons-fund",
      });
      expect(links(open).map(({ label }) => label)).toContain("Open in editor");
    });

    it("says where it stands and what comes with that, whatever its status", async () => {
      const { registration } = await opened();
      const facts = async (id: string): Promise<Record<string, unknown>> => {
        const open = await pane(registration, { opportunity: id });
        const { items } = inner(
          open,
          "key-values",
          z.object({
            items: z.array(
              z.looseObject({ label: z.string(), value: z.unknown() }),
            ),
          }),
        );
        return Object.fromEntries(
          items.map(({ label, value }) => [label, value]),
        );
      };
      expect(await facts("archive-call")).toMatchObject({
        Status: "Submitted",
        "Decision by": "1 Dec 2026 · 10 days late",
      });
      expect(await facts("civic-challenge")).toMatchObject({
        "Next step": "Ask whether a late entry is accepted",
      });
      expect(await facts("p7")).toMatchObject({
        Status: "Passed",
        "Passed because": "Not before 2027",
      });
      // A passed record keeps its page, without a move.
      expect(
        (await pane(registration, { opportunity: "p7" })).blocks.map(
          ({ type }) => type,
        ),
      ).not.toContain("actions");
    });

    it("changes the text where it stands, and leaves the rest of the record", async () => {
      const { registration, service } = await opened();
      const before = await stored(service, "okf");
      if (!before) throw new Error("No okf record");
      const { input, form } = await words(registration, "okf");
      expect(form).toMatchObject({ presentation: "in-place" });
      expect(input).toMatchObject({
        title: "Open Knowledge Fellowship 2027",
        text: "A year's funding for one person building open tools.",
      });
      // A move by someone else in the meantime is no change to the text.
      await act(registration, "pursue", { ...record("okf"), from: "watch" });
      await act(registration, "reword", {
        ...input,
        title: "Open Knowledge Fellowship",
        text: "A year's pay for one maker of open tools.\n\nAsk about travel.",
      });
      expect(await stored(service, "okf")).toEqual({
        ...before,
        title: "Open Knowledge Fellowship",
        status: "in",
      });
      expect((await words(registration, "okf")).input).toMatchObject({
        text: "A year's pay for one maker of open tools.\n\nAsk about travel.",
      });
    });

    it("does not write over what someone else wrote meanwhile", async () => {
      const { registration } = await opened();
      const { input } = await words(registration, "okf");
      await act(registration, "reword", { ...input, text: "Theirs." });
      expect(
        await refused(registration, "reword", { ...input, text: "Mine." }),
      ).toMatchObject({
        code: "conflict",
        publicMessage: expect.stringContaining("Someone else changed this"),
      });
      expect((await words(registration, "okf")).input).toMatchObject({
        text: "Theirs.",
      });
    });

    it("says so when the opportunity is gone", async () => {
      const { registration } = await opened();
      const open = await pane(registration, { opportunity: "never-was" });
      expect(open.record).toBeUndefined();
      expect(textOf(open, "record-gone")).toBe(
        "This opportunity is no longer here.",
      );
    });
  });

  describe("waiting on others", () => {
    it("lists submitted records by decision date, flagging one without a date to chase", async () => {
      const { registration } = await opened();
      const waiting = await section(registration, "waiting");
      expect(waiting.label).toBe("Waiting on others");
      expect(waiting.metadata).toEqual([
        "3",
        "submitted; 1 has no decision date",
      ]);
      expect(ids(rows(waiting))).toEqual(["bluewater", "eu-call", "stimulus"]);
      const stimulus = row(rows(waiting), "stimulus");
      expect(stimulus.badges).toEqual([
        { label: "no decision date: ask when they decide", tone: "warn" },
      ]);
      expect(row(rows(waiting), "eu-call").badges).toEqual([
        { label: "decision by 28 Feb" },
      ]);
      expect(stimulus.leadActions).toBe(1);
      expect(labels(stimulus)).toEqual(["Set date…", "Won", "Lost"]);
      const setDate = action(stimulus, "Set date…");
      expect(
        setDate.form?.fields.map((field) => [
          field.name,
          field.control,
          field.required,
        ]),
      ).toEqual([["decisionBy", "text", true]]);
    });

    it("writes the decision date on Set date…, and refuses one that is no date", async () => {
      const { registration, service } = await opened();
      expect(
        await act(registration, "decide-by", {
          ...record("stimulus"),
          from: "submitted",
          decisionBy: "2027-03-01",
        }),
      ).toEqual({});
      expect((await stored(service, "stimulus"))?.decisionBy).toBe(
        "2027-03-01",
      );
      expect(
        await refused(registration, "decide-by", {
          ...record("eu-call"),
          decisionBy: "spring",
        }),
      ).toMatchObject({
        code: "invalid_input",
        publicMessage: "Not saved: write the decision date as YYYY-MM-DD.",
      });
      expect(
        await refused(registration, "decide-by", {
          ...record("harbor"),
          decisionBy: "2027-03-01",
        }),
      ).toMatchObject({ code: "conflict" });
    });

    it("says so when nothing is out", async () => {
      const { registration } = await opened(DECIDE);
      expect(empty(await section(registration, "waiting"))).toBe(
        "Nothing waiting on others.",
      );
    });
  });

  describe("the overview", () => {
    it("counts records per status, lost and passed noted", async () => {
      const { registration } = await opened();
      const reach = await overview(registration, "reach");
      expect(reach.label).toBe("How far records get");
      const meters = inner(
        reach,
        "meters",
        z.object({
          items: z.array(
            z.object({ label: z.string(), value: z.number(), max: z.number() }),
          ),
        }),
      ).items;
      expect(meters.map(({ label, value }) => [label, value])).toEqual([
        ["Watch", 4],
        ["In", 10],
        ["Drafting", 2],
        ["Submitted", 4],
        ["Won", 1],
      ]);
      expect(meters.every(({ max }) => max === 10)).toBe(true);
      // Beside the heading, as the sections give their counts.
      expect(reach.metadata).toEqual(["1 lost · 7 passed"]);
    });

    it("sums what is in play per currency, and counts what lacks an amount or a deadline", async () => {
      const { registration } = await opened();
      const play = await overview(registration, "in-play");
      expect(play.label).toBe("In play");
      expect(
        inner(
          play,
          "key-values",
          z.object({
            items: z.array(
              z.object({
                label: z.string(),
                value: z.unknown(),
                tone: z.string().optional(),
              }),
            ),
          }),
        ).items,
      ).toEqual([
        // 25 + 250 + 500 + 150 + 18 + 90 + 300 (€), and Beacon's $150k apart.
        { label: "Pursuing (in)", value: "€1.33M + $150k" },
        { label: "Out for decision", value: "€245k" },
        { label: "Without an amount", value: 2 },
        { label: "Without a clear amount", value: 2 },
        { label: "Without a deadline", value: "7 of 12", tone: "warn" },
      ]);
    });

    it("groups the pass reasons by theme with counts, largest first, and opens the passed records", async () => {
      const { registration } = await opened();
      const reasons = await overview(registration, "pass-reasons");
      expect(reasons.label).toBe("Why we passed");
      expect(inner(reasons, "list", listSchema).presentation).toBe("ranked");
      expect(rows(reasons).map((item) => [item.title, item.count])).toEqual([
        [ELIGIBILITY, 2],
        [TIMING, 2],
        [MISMATCH, 1],
        ["Not grouped yet", 2],
      ]);
      expect(links(reasons)).toEqual([
        {
          label: "Show the 7 passed records",
          target: {
            kind: "query",
            query: { view: "list", status: "passed", show: null },
          },
        },
      ]);
      const list = await listed(registration, { status: "passed" });
      expect(list).toHaveLength(7);
      expect(row(list, "p7").description).toBe("Not before 2027");
    });
  });

  describe("the lens", () => {
    it("offers all, investments, grants and calls, and partners and clients, with their open counts", async () => {
      const { registration } = await opened();
      expect((await view(registration)).headQuery).toEqual({
        key: "lens",
        label: "Lens",
        allLabel: "All",
        // All leads, as the mockup reads.
        allFirst: true,
        options: [
          { value: "investments", label: "Investments", count: 6 },
          { value: "grants", label: "Grants & calls", count: 12 },
          { value: "partners", label: "Partners & clients", count: 2 },
        ],
      });
    });

    it("narrows every section, the head and the overview to its kinds", async () => {
      const { registration } = await opened();
      const query = { lens: "investments" };
      const agenda = await view(registration, query);
      expect(agenda.headQuery?.value).toBe("investments");
      expect(agenda.facts).toEqual([
        { label: "2 to act on now", tone: "warn" },
        { label: "4 next steps" },
      ]);
      const body = columns(agenda);
      expect(ids(rows(card(body.primary, "act-now")))).toEqual([
        "northwind",
        "aster-seed",
      ]);
      expect(ids(rows(card(body.primary, "next-steps")))).toEqual([
        "harbor",
        "meridian",
        "beacon",
        "lumen",
      ]);
      expect(rows(card(body.primary, "decide"))).toEqual([]);
      expect(rows(card(body.primary, "waiting"))).toEqual([]);
      expect(JSON.stringify(card(body.aside, "in-play").blocks)).toContain(
        '{"label":"Pursuing (in)","value":"€1.2M + $150k"}',
      );
      expect(
        rows(card(body.aside, "pass-reasons")).map((item) => item.title),
      ).toEqual([MISMATCH]);
      // Moves and links keep the lens: Show all and triage write their own keys only.
      expect(
        ids(rows(await section(registration, "decide", { lens: "grants" }))),
      ).toEqual(["okf", "climate", "us-grant"]);
    });

    it("keeps employment and other under All only", async () => {
      const { registration } = await opened([
        {
          id: "job",
          metadata: {
            title: "Research engineer",
            status: "watch",
            kind: "employment",
          },
        },
      ]);
      expect(ids(rows(await section(registration, "decide")))).toEqual(["job"]);
      for (const lens of ["investments", "grants", "partners"]) {
        expect(rows(await section(registration, "decide", { lens }))).toEqual(
          [],
        );
      }
    });
  });

  describe("moves", () => {
    it("asks why on Pass…, offering the themes, most used first", async () => {
      const { registration } = await opened();
      const pass = action(
        row(rows(await section(registration, "decide")), "okf"),
        "Pass…",
      );
      expect(pass.destructive).toBe(true);
      expect(
        pass.form?.fields.map((field) => [
          field.name,
          field.control,
          field.required,
        ]),
      ).toEqual([
        ["theme", "select", false],
        ["reason", "textarea", false],
      ]);
      expect(
        pass.form?.fields[0]?.options?.map((option) => option.value),
      ).toEqual([ELIGIBILITY, TIMING, MISMATCH]);
      // With no theme yet, the free text is all there is: required.
      const first = await opened(DECIDE);
      const fresh = action(
        row(rows(await section(first.registration, "decide")), "okf"),
        "Pass…",
      );
      expect(
        fresh.form?.fields.map((field) => [
          field.name,
          field.control,
          field.required,
        ]),
      ).toEqual([["reason", "textarea", true]]);
    });

    it("passes with a theme picked, kept as the theme and the reason, or both when a reason is written", async () => {
      const { registration, service } = await opened();
      await act(registration, "pass", {
        ...record("okf"),
        from: "watch",
        theme: ELIGIBILITY,
      });
      const okf = await stored(service, "okf");
      expect(okf?.passedTheme).toBe(ELIGIBILITY);
      expect(okf?.passedReason).toBe(ELIGIBILITY);
      await act(registration, "pass", {
        ...record("climate"),
        from: "watch",
        theme: "Commercial model",
        reason: "They take equity.",
      });
      const climate = await stored(service, "climate");
      expect(climate?.passedTheme).toBe("Commercial model");
      expect(climate?.passedReason).toBe("They take equity.");
      await act(registration, "pass", {
        ...record("us-grant"),
        from: "watch",
        reason: "US only.",
      });
      const usGrant = await stored(service, "us-grant");
      expect(usGrant?.passedReason).toBe("US only.");
      expect(usGrant?.passedTheme).toBeUndefined();
    });

    it("refuses to pass without a reason as a failure, saying why, and leaves the record", async () => {
      const { registration, service } = await opened();
      for (const reason of [undefined, "   "]) {
        expect(
          await refused(registration, "pass", {
            ...record("us-grant"),
            from: "watch",
            ...(reason === undefined ? {} : { reason }),
          }),
        ).toMatchObject({
          code: "invalid_input",
          publicMessage:
            "Not passed: say why. A passed opportunity keeps its reason, so a later search finds it.",
        });
      }
      expect((await stored(service, "us-grant"))?.status).toBe("watch");
    });

    it("asks when on Submitted…, the date sent defaulting to today, and refuses one that is no date", async () => {
      const { registration, service } = await opened();
      const submit = action(
        row(rows(await section(registration, "act-now")), "commons-fund"),
        "Submitted…",
      );
      expect(submit.input?.["submittedAt"]).toBe("2026-12-11");
      expect(
        await refused(registration, "submit", {
          ...record("commons-fund"),
          from: "drafting",
          submittedAt: "last week",
        }),
      ).toMatchObject({
        code: "invalid_input",
        publicMessage:
          "Not submitted: write the date it was sent as YYYY-MM-DD.",
      });
      await act(registration, "submit", {
        ...record("commons-fund"),
        from: "drafting",
        submittedAt: "2026-12-09",
      });
      const after = await stored(service, "commons-fund");
      expect(after?.status).toBe("submitted");
      expect(after?.submittedAt).toBe("2026-12-09");
    });

    it("moves records as the lifecycle declares and records the answer", async () => {
      const { registration, service } = await opened();
      await act(registration, "pursue", {
        ...record("us-grant"),
        from: "watch",
      });
      expect((await stored(service, "us-grant"))?.status).toBe("in");
      await act(registration, "draft", { ...record("harbor"), from: "in" });
      expect((await stored(service, "harbor"))?.status).toBe("drafting");
      await act(registration, "back", { ...record("lumen"), from: "in" });
      expect((await stored(service, "lumen"))?.status).toBe("watch");
      await act(registration, "win", {
        ...record("eu-call"),
        from: "submitted",
      });
      await act(registration, "lose", {
        ...record("bluewater"),
        from: "submitted",
      });
      expect((await stored(service, "eu-call"))?.status).toBe("won");
      expect((await stored(service, "bluewater"))?.status).toBe("lost");
    });

    it("refuses a move from a status the record has already left", async () => {
      const { registration, service } = await opened();
      expect(
        await refused(registration, "draft", {
          ...record("harbor"),
          from: "watch",
        }),
      ).toMatchObject({
        code: "conflict",
        publicMessage: "This opportunity is now In; your move was not applied.",
      });
      expect((await stored(service, "harbor"))?.status).toBe("in");
    });

    it("declares the opportunity's lifecycle, which the moves follow", async () => {
      const { registration } = await opened([]);
      expect(registration.lifecycle?.entityType).toBe("opportunity");
      expect(registration.lifecycle?.states.map((state) => state.id)).toEqual([
        "watch",
        "in",
        "drafting",
        "submitted",
        "won",
        "lost",
        "passed",
      ]);
    });
  });

  it("shows a record whose texts run long, shortened, wherever it stands", async () => {
    const long = (start: string, length = 900): string =>
      `${start} ${"and then some more ".repeat(60)}`.slice(0, length);
    const about = {
      title: long("Payroll relief"),
      organization: long("Office"),
      amount: long("Relief"),
      nextStep: long("Not this round:"),
    };
    const { registration } = await opened(
      [
        {
          id: "late",
          metadata: {
            ...about,
            status: "watch",
            deadline: "2026-12-01",
            sources: ["mail-item/m1"],
          },
        },
        { id: "next", metadata: { ...about, status: "in" } },
        {
          id: "lead",
          metadata: {
            ...about,
            status: "watch",
            sources: ["mail-item/m1", `note/${"a".repeat(300)}`],
          },
        },
        {
          id: "sent",
          metadata: {
            ...about,
            status: "submitted",
            submittedAt: "2026-12-01",
          },
        },
        {
          id: "gone",
          metadata: {
            ...about,
            status: "passed",
            passedReason: long("Too far away:", 5000),
          },
        },
      ],
      [{ id: "m1", title: long("Re: Fwd:", 400) }],
    );
    const [late] = rows(await section(registration, "act-now"));
    expect(late?.title).toStartWith("Not this round: and then some more");
    expect(late?.title).toEndWith("...");
    expect(late?.title.length).toBeLessThanOrEqual(200);
    for (const id of ["next-steps", "decide", "waiting"])
      expect(rows(await section(registration, id))).toHaveLength(1);
    expect(await listed(registration)).toHaveLength(5);
    expect(
      await registration.dataProvider(ada, { view: "board" }),
    ).toBeDefined();
    for (const query of [{ triage: "lead" }, { opportunity: "gone" }]) {
      const open = await pane(registration, query);
      expect(open.title).toStartWith("Payroll relief");
      expect(open.title.length).toBeLessThanOrEqual(160);
    }
  });

  it("offers to add an opportunity in chat, where its create route runs", async () => {
    const { registration } = await opened([]);
    const add = JSON.stringify(
      columns(await view(registration)).aside.find(
        (block) => block.id === "add",
      ),
    );
    expect(add).toContain('"target":"ask-in-chat"');
  });
});

describe("the agent's agenda tools", () => {
  const adaInChat: ToolContext = {
    interfaceType: "matrix",
    actor: { kind: "user", userId: "u-ada" },
    displayName: "Ada Lind",
    userPermissionLevel: "admin",
  };
  const record = (id: string): { entityType: string; entityId: string } => ({
    entityType: "opportunity",
    entityId: id,
  });
  const statusOf = async (agenda: Brain, id: string): Promise<unknown> =>
    (
      await agenda.service.getEntity({
        entityType: "opportunity",
        id,
        visibilityScope: "restricted",
      })
    )?.metadata["status"];

  it("reads beyond one status page and proposes navigation only on an explicit request", async () => {
    const agenda = await opened(
      Array.from({ length: 501 }, (_, i) => ({
        id: `open-${i}`,
        metadata: {
          title: `Opening ${i}`,
          status: "watch" as const,
          deadline: i === 0 ? "2027-01-02" : "2027-06-01",
        },
      })),
      [],
    );
    const { list } = await agenda.tools();
    // Words mean the list, whatever view the agent names with them.
    expect(
      await list.handler({ view: "agenda", q: "Opening 0" }, adaInChat),
    ).toMatchObject({
      success: true,
      data: { found: { total: 1, rows: [{ id: "open-0" }] } },
    });
    const query = { view: "list", sort: "due", status: "watch" };
    expect(agenda.registration.ask?.reading(query).input).toEqual(query);
    expect(agenda.registration.ask?.presentTool).toBe(
      agenda.registration.ask?.reading(query).tool,
    );
    const answer = await list.handler({ ...query, present: true }, adaInChat);
    expect(answer).toMatchObject({
      success: true,
      data: { found: { total: 501 }, pageView: { query, total: 501 } },
    });
    expect(
      z
        .object({
          data: z.object({
            found: z.object({ rows: z.array(z.object({ id: z.string() })) }),
          }),
        })
        .parse(answer).data.found.rows[0]?.id,
    ).toBe("open-0");
    expect(
      await list.handler(
        { ...query, present: true, q: "Opening 0" },
        adaInChat,
      ),
    ).toMatchObject({
      success: true,
      data: {
        found: { total: 1, rows: [{ id: "open-0" }] },
        pageView: { total: 1 },
      },
    });
    expect(
      await list.handler(
        { view: "board", unsupported: "x", present: true },
        adaInChat,
      ),
    ).not.toHaveProperty("data.pageView");
    expect(await list.handler(query, adaInChat)).not.toHaveProperty(
      "data.pageView",
    );
    expect(
      await list.handler({ view: "board", present: true }, adaInChat),
    ).toMatchObject({
      success: true,
      data: { pageView: { query: { view: "board" }, total: 501 } },
    });
    expect(
      await list.handler(
        { view: "board", status: "watch", present: true },
        adaInChat,
      ),
    ).not.toHaveProperty("data.pageView");
  }, 20000);

  it("reads the agenda's sections with each record's id and status", async () => {
    const agenda = await opened(
      [
        { id: "fund-a", metadata: { title: "Fund A", status: "watch" } },
        {
          id: "call-b",
          metadata: { title: "Call B", status: "in", nextStep: "Ask Mich" },
        },
      ],
      [],
    );
    const { list } = await agenda.tools();

    const read = await list.handler({}, adaInChat);

    expect(read).toMatchObject({
      success: true,
      data: {
        decide: { total: 1, rows: [{ id: "fund-a", status: "watch" }] },
        next: { total: 1, rows: [{ id: "call-b", status: "in" }] },
      },
    });
  });

  it("reads one record whole and rewords it, in the version it read", async () => {
    const agenda = await opened(
      [
        {
          id: "fund-a",
          body: "Pays for open tools.",
          metadata: { title: "Fund A", status: "watch" },
        },
      ],
      [],
    );
    const { list, act } = await agenda.tools();
    const read = z
      .object({
        data: z.object({
          open: z.object({
            text: z.string(),
            revision: z.string(),
            wordsRevision: z.string(),
          }),
        }),
      })
      .parse(await list.handler({ opportunity: "fund-a" }, adaInChat));
    expect(read.data.open.text).toBe("Pays for open tools.");
    // The whole record's version: a review compares against it later.
    expect(
      await agenda.service.getEntity({
        entityType: "opportunity",
        id: "fund-a",
        visibilityScope: "restricted",
      }),
    ).toMatchObject({ contentHash: read.data.open.revision });

    const reword = (text: string): ReturnType<typeof act.handler> =>
      act.handler(
        {
          action: "reword",
          items: [
            {
              ...record("fund-a"),
              wordsRevision: read.data.open.wordsRevision,
              text,
            },
          ],
        },
        adaInChat,
      );
    expect(await reword("Pays for tools and travel.")).toMatchObject({
      success: true,
      data: { done: 1 },
    });
    expect(await reword("Written on the old text.")).toMatchObject({
      data: { failed: 1 },
    });
    expect(
      (
        await agenda.service.getEntity({
          entityType: "opportunity",
          id: "fund-a",
          visibilityScope: "restricted",
        })
      )?.content,
    ).toContain("Pays for tools and travel.");
  });

  it("goes for one record at once, and passes several on one confirmation", async () => {
    const agenda = await opened(
      [
        { id: "fund-a", metadata: { title: "Fund A", status: "watch" } },
        { id: "fund-b", metadata: { title: "Fund B", status: "watch" } },
        { id: "fund-c", metadata: { title: "Fund C", status: "watch" } },
      ],
      [],
    );
    const { act } = await agenda.tools();

    expect(
      await act.handler(
        { action: "pursue", items: [record("fund-a")] },
        adaInChat,
      ),
    ).toMatchObject({ success: true, data: { done: 1 } });
    const asked = await act.handler(
      {
        action: "pass",
        items: [
          { ...record("fund-b"), reason: "Not our field" },
          { ...record("fund-c"), reason: "Not our field" },
        ],
      },
      adaInChat,
    );
    if (!("needsConfirmation" in asked)) throw new Error("Not asked");
    expect(await act.handler(asked.args, adaInChat)).toMatchObject({
      success: true,
      data: { done: 2 },
    });

    expect(await statusOf(agenda, "fund-a")).toBe("in");
    expect(await statusOf(agenda, "fund-b")).toBe("passed");
    expect(await statusOf(agenda, "fund-c")).toBe("passed");
  });

  it("refuses a move a record's status does not allow, and says what the rules refused", async () => {
    const agenda = await opened(
      [{ id: "fund-a", metadata: { title: "Fund A", status: "watch" } }],
      [],
    );
    const { act } = await agenda.tools();

    const lose = await act.handler(
      { action: "lose", items: [record("fund-a")] },
      adaInChat,
    );
    const pass = await act.handler(
      { action: "pass", items: [record("fund-a")] },
      adaInChat,
    );

    expect(lose).toMatchObject({ success: false, code: "conflict" });
    expect(JSON.stringify(lose)).toContain(
      "Item 1: Lost isn't possible while it's watch",
    );
    expect(pass).toMatchObject({
      success: true,
      data: {
        failed: 1,
        results: [
          { status: "failed", message: expect.stringContaining("say why") },
        ],
      },
    });
    expect(await statusOf(agenda, "fund-a")).toBe("watch");
  });
});
