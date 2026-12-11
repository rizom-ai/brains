import { afterEach, describe, expect, it } from "bun:test";
import type { StudioWorkspaceRegistration } from "@brains/plugins";
import { opportunityMetadataSchema } from "@brains/opportunity-pipeline";
import { z } from "@brains/utils/zod";
import { ada, brain, sam, type Brain, type Mail, type Record_ } from "./brain";

const RECORDS: Record_[] = [
  {
    id: "digital-commons-fund",
    metadata: {
      title: "Digital Commons Fund, open call 2027",
      status: "watch",
      kind: "grant",
      organization: "Commons Infrastructure Trust",
      amount: "≤ €50k",
      deadline: "2027-01-31",
      sources: ["mail-item/m1"],
    },
  },
  {
    id: "library-pilot",
    metadata: {
      title: "Library pilot",
      status: "watch",
      kind: "partnership",
      organization: "Regional library",
      sources: ["mail-item/m2", "mail-item/m3"],
    },
  },
  {
    id: "open-knowledge-fellowship",
    body: "Funds one person for a year to build open tools.",
    metadata: {
      title: "Open Knowledge Fellowship 2027",
      status: "in",
      kind: "fellowship",
      organization: "Open Knowledge Institute",
      amount: "€36k",
      deadline: "2026-12-18",
      nextStep: "Ask two references by Monday",
      url: "https://openknowledge.example/fellowship",
      applications: ["note/okf-application", "@team.example/note/okf-budget"],
      sources: ["mail-item/m1"],
    },
  },
  {
    id: "creative-fund",
    metadata: {
      title: "Creative industries fund",
      status: "drafting",
      kind: "grant",
      deadline: "2026-12-08",
    },
  },
  {
    id: "eu-call",
    metadata: {
      title: "European open-source infrastructure call",
      status: "submitted",
      kind: "call",
      submittedAt: "2026-11-01",
      decisionBy: "2027-02-28",
    },
  },
  {
    id: "archive-call",
    metadata: {
      title: "Archive and AI open call",
      status: "submitted",
      kind: "call",
      submittedAt: "2026-10-01",
      decisionBy: "2026-12-01",
    },
  },
  {
    id: "old-win",
    metadata: {
      title: "Old win",
      status: "won",
      kind: "grant",
      organization: "City Fund",
      amount: "€40k",
      submittedAt: "2026-06-01",
      decisionBy: "2026-09-01",
    },
  },
  {
    id: "old-loss",
    metadata: { title: "Old loss", status: "lost" },
  },
  {
    id: "other-loss",
    metadata: { title: "Other loss", status: "lost" },
  },
  {
    id: "old-pass",
    metadata: {
      title: "Old pass",
      status: "passed",
      passedReason: "Not before 2027",
    },
  },
];

const MAILS: Mail[] = [
  { id: "m1", title: "Digital Commons newsletter" },
  { id: "m2", title: "Re: Pilot at the library" },
  { id: "m3", title: "Re: Re: Pilot at the library" },
];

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

const actionSchema = z.looseObject({
  actionId: z.string(),
  label: z.string().optional(),
  input: z.record(z.string(), z.unknown()).optional(),
  dropTarget: z.string().optional(),
  form: z
    .looseObject({
      fields: z.array(
        z.looseObject({
          name: z.string(),
          control: z.string(),
          required: z.boolean(),
        }),
      ),
    })
    .optional(),
});

const itemSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  metadata: z.array(z.string()).optional(),
  badges: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  links: z
    .array(z.object({ label: z.string(), target: z.unknown() }))
    .optional(),
  actionsLabel: z.string().optional(),
  actions: z.array(actionSchema).optional(),
});

const cellSchema = z.looseObject({
  id: z.string(),
  label: z.string(),
  empty: z.string(),
  items: z.array(itemSchema),
});

const detailSchema = z.looseObject({
  type: z.literal("detail"),
  queryKey: z.string(),
  master: z.looseObject({
    type: z.literal("matrix"),
    columns: z.number(),
    cells: z.array(cellSchema),
  }),
  open: z
    .object({
      forId: z.string(),
      title: z.string(),
      blocks: z.array(z.looseObject({ type: z.string(), id: z.string() })),
    })
    .optional(),
});

const viewSchema = z.looseObject({
  title: z.string(),
  status: z
    .object({
      label: z.string(),
      detail: z.string().optional(),
      tone: z.string().optional(),
    })
    .optional(),
  facts: z
    .array(z.object({ label: z.string(), tone: z.string().optional() }))
    .optional(),
  headQuery: z.looseObject({ key: z.string() }).optional(),
  blocks: z.array(z.looseObject({ type: z.string(), id: z.string() })),
});

async function view(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<z.output<typeof viewSchema>> {
  return z
    .object({ view: viewSchema })
    .parse(await registration.dataProvider(ada, query)).view;
}

async function detail(
  registration: StudioWorkspaceRegistration,
  query?: Record<string, string>,
): Promise<z.output<typeof detailSchema>> {
  const found = (await view(registration, query)).blocks
    .map((block) => detailSchema.safeParse(block))
    .find((parsed) => parsed.success);
  if (!found?.success) throw new Error("The board has no detail block");
  return found.data;
}

async function column(
  registration: StudioWorkspaceRegistration,
  status: string,
  query?: Record<string, string>,
): Promise<z.output<typeof itemSchema>[]> {
  const cell = (await detail(registration, query)).master.cells.find(
    (candidate) => candidate.id === status,
  );
  if (!cell) throw new Error(`The board has no ${status} column`);
  return cell.items;
}

async function row(
  registration: StudioWorkspaceRegistration,
  status: string,
  id: string,
): Promise<z.output<typeof itemSchema>> {
  const found = (await column(registration, status)).find(
    (item) => item.id === id,
  );
  if (!found) throw new Error(`${id} is not in ${status}`);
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
  if (!registration.actionHandler) throw new Error("The board has no actions");
  return registration.actionHandler({ actionId, input }, ada);
}

/** What a refused move threw: Studio shows its public message as the failure. */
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

describe("the opportunity board", () => {
  it("is an admin-only workspace under Home, beside the action board", async () => {
    const { registration } = await opened([]);
    expect(registration.id).toBe("opportunity-board:opportunities");
    expect(registration.label).toBe("Opportunities");
    expect(registration.permission).toBe("admin");
    expect(registration.section).toBe("home");
    expect(registration.priority).toBe(15);
    expect(await registration.accessHandler(ada)).toBe(true);
    expect(await registration.accessHandler(sam)).toBe(false);
  });

  it("lays open records out in Watch, In, Drafting and Submitted, each with its empty text", async () => {
    const { registration } = await opened([]);
    const { master } = await detail(registration);
    expect(master.columns).toBe(4);
    expect(
      master.cells.map((cell) => [cell.id, cell.label, cell.empty]),
    ).toEqual([
      ["watch", "Watch", "Nothing on the radar."],
      ["in", "In", "Nothing chosen yet."],
      ["drafting", "Drafting", "Nothing being written."],
      ["submitted", "Submitted", "Nothing waiting on a decision."],
    ]);
  });

  it("puts each open record in its status's column and leaves closed ones off", async () => {
    const { registration } = await opened();
    const ids = async (status: string): Promise<string[]> =>
      (await column(registration, status)).map((item) => item.id);
    expect(await ids("watch")).toEqual([
      "digital-commons-fund",
      "library-pilot",
    ]);
    expect(await ids("in")).toEqual(["open-knowledge-fellowship"]);
    expect(await ids("drafting")).toEqual(["creative-fund"]);
    // The earliest decision first.
    expect(await ids("submitted")).toEqual(["archive-call", "eu-call"]);
    const master = JSON.stringify((await detail(registration)).master);
    for (const closed of ["Old win", "Old loss", "Other loss", "Old pass"]) {
      expect(master).not.toContain(closed);
    }
  });

  it("counts won, lost and passed records in a Closed strip", async () => {
    const { registration } = await opened();
    const closed = (await view(registration)).blocks.find(
      (block) => block.id === "closed",
    );
    const stats = z
      .object({
        blocks: z.array(z.looseObject({ type: z.string() })),
      })
      .parse(closed)
      .blocks.find((block) => block.type === "stats");
    expect(stats?.["items"]).toEqual([
      { label: "Won", value: 1, tone: "good" },
      { label: "Lost", value: 2 },
      { label: "Passed", value: 1 },
    ]);
  });

  it("lists the closed records of a status when asked, linked to their editor", async () => {
    const { registration } = await opened();
    const closed = JSON.stringify(
      (await view(registration)).blocks.find((block) => block.id === "closed"),
    );
    expect(closed).toContain('"key":"closed"');
    expect(closed).not.toContain('"id":"closed-records"');

    const lost = JSON.stringify(
      (await view(registration, { closed: "lost" })).blocks.find(
        (block) => block.id === "closed",
      ),
    );
    expect(lost).toContain('"id":"closed-records"');
    expect(lost).toContain("Old loss");
    expect(lost).toContain("Other loss");
    expect(lost).not.toContain("Old pass");
    expect(lost).toContain('"id":"old-loss"');
  });

  it("gives a won record's amount and dates in the closed list, its title opening it", async () => {
    const { registration } = await opened();
    const won = z
      .object({
        blocks: z.array(z.looseObject({ id: z.string().optional() })),
      })
      .parse(
        (await view(registration, { closed: "won" })).blocks.find(
          (block) => block.id === "closed",
        ),
      )
      .blocks.find((block) => block.id === "closed-records");
    const [record] = z
      .object({ items: z.array(z.looseObject({ id: z.string() })) })
      .parse(won).items;
    expect(record).toMatchObject({
      title: "Old win",
      metadata: [
        "grant",
        "City Fund",
        "€40k",
        "submitted 1 Jun",
        "decision by 1 Sep",
      ],
    });
    // The title opens it in the editor; no link floats at the row's far end.
    expect(JSON.stringify(record?.["link"])).toContain('"id":"old-win"');
    expect(record?.["links"]).toBeUndefined();
  });

  it("gives a passed record's reason in the closed list", async () => {
    const { registration } = await opened();
    const passed = JSON.stringify(
      (await view(registration, { closed: "passed" })).blocks.find(
        (block) => block.id === "closed",
      ),
    );
    expect(passed).toContain("Not before 2027");
  });

  it("shows kind, organization and amount, and the deadline while open", async () => {
    const { registration } = await opened();
    const fund = await row(registration, "watch", "digital-commons-fund");
    expect(fund.title).toBe("Digital Commons Fund, open call 2027");
    expect(fund.metadata).toEqual([
      "grant",
      "Commons Infrastructure Trust",
      "≤ €50k",
    ]);
    expect(fund.badges).toEqual([{ label: "deadline 31 Jan" }]);
    const pilot = await row(registration, "watch", "library-pilot");
    expect(pilot.metadata).toEqual(["partnership", "Regional library"]);
    expect(pilot.badges).toEqual([{ label: "no deadline" }]);
  });

  it("marks a deadline within 14 days amber and a missed one red", async () => {
    const { registration } = await opened();
    expect(
      (await row(registration, "in", "open-knowledge-fellowship")).badges,
    ).toEqual([{ label: "deadline 18 Dec · in 7 days", tone: "warn" }]);
    expect(
      (await row(registration, "drafting", "creative-fund")).badges,
    ).toEqual([{ label: "deadline 8 Dec · 3 days late", tone: "error" }]);
  });

  it("shows the decision date once submitted, red when it has passed", async () => {
    const { registration } = await opened([
      ...RECORDS,
      {
        id: "undated-call",
        metadata: {
          title: "Undated call",
          status: "submitted",
          submittedAt: "2026-11-20",
        },
      },
    ]);
    expect((await row(registration, "submitted", "eu-call")).badges).toEqual([
      { label: "decision by 28 Feb" },
    ]);
    expect(
      (await row(registration, "submitted", "archive-call")).badges,
    ).toEqual([{ label: "decision by 1 Dec · 10 days late", tone: "error" }]);
    expect(
      (await row(registration, "submitted", "undated-call")).badges,
    ).toEqual([{ label: "no decision date" }]);
  });

  it("names the mail a record came from, or how many", async () => {
    const { registration } = await opened();
    const fund = JSON.stringify(
      (await row(registration, "watch", "digital-commons-fund")).links,
    );
    expect(fund).toContain('"label":"from Digital Commons newsletter"');
    expect(fund).toContain('"entityType":"mail-item"');
    expect(fund).toContain('"id":"m1"');
    expect(fund).toContain('"label":"Open in editor"');
    const pilot = JSON.stringify(
      (await row(registration, "watch", "library-pilot")).links,
    );
    expect(pilot).toContain('"label":"from 2 emails"');
    const unsourced = JSON.stringify(
      (await row(registration, "drafting", "creative-fund")).links,
    );
    expect(unsourced).not.toContain("from ");
  });

  it("offers each record the moves its status allows", async () => {
    const { registration } = await opened();
    const labels = async (status: string, id: string): Promise<string[]> =>
      ((await row(registration, status, id)).actions ?? []).map(
        (action) => action.label ?? action.actionId,
      );
    expect(await labels("watch", "digital-commons-fund")).toEqual([
      "Go for it",
      "Pass…",
    ]);
    expect(await labels("in", "open-knowledge-fellowship")).toEqual([
      "Start drafting",
      "Back to watch",
      "Pass…",
    ]);
    expect(await labels("drafting", "creative-fund")).toEqual([
      "Submitted…",
      "Back to in",
      "Pass…",
    ]);
    expect(await labels("submitted", "eu-call")).toEqual(["Won", "Lost"]);
    expect(
      (await row(registration, "watch", "digital-commons-fund")).actionsLabel,
    ).toBe("Move");
  });

  it("asks why on Pass and when on Submitted, the date sent defaulting to today", async () => {
    const { registration } = await opened();
    const move = async (
      status: string,
      id: string,
      label: string,
    ): Promise<z.output<typeof actionSchema>> => {
      const found = (await row(registration, status, id)).actions?.find(
        (action) => action.label === label,
      );
      if (!found) throw new Error(`${id} offers no ${label}`);
      return found;
    };
    const pass = await move("watch", "digital-commons-fund", "Pass…");
    expect(
      pass.form?.fields.map((field) => [field.name, field.control]),
    ).toEqual([["reason", "textarea"]]);
    // The form will not send an empty reason; the record rules still refuse one.
    expect(pass.form?.fields[0]?.required).toBe(true);
    expect(pass.dropTarget).toBeUndefined();
    const submit = await move("drafting", "creative-fund", "Submitted…");
    expect(
      submit.form?.fields.map((field) => [field.name, field.control]),
    ).toEqual([["submittedAt", "text"]]);
    expect(submit.input?.["submittedAt"]).toBe("2026-12-11");
    expect(submit.dropTarget).toBeUndefined();
    // A move that needs nothing more runs when the row is dropped on its column.
    expect(
      (await move("watch", "digital-commons-fund", "Go for it")).dropTarget,
    ).toBe("in");
  });

  it("opens a record beside the columns: why it fits, its facts, links and moves", async () => {
    const { registration } = await opened();
    const { open, queryKey } = await detail(registration, {
      opportunity: "open-knowledge-fellowship",
    });
    expect(queryKey).toBe("opportunity");
    expect(open?.forId).toBe("open-knowledge-fellowship");
    expect(open?.title).toBe("Open Knowledge Fellowship 2027");
    const blocks = JSON.stringify(open?.blocks);
    expect(blocks).toContain(
      "Funds one person for a year to build open tools.",
    );
    expect(
      open?.blocks.find((block) => block.id === "record-body"),
    ).toMatchObject({ label: "Why it fits" });
    const facts = z
      .object({
        items: z.array(
          z.object({
            label: z.string(),
            value: z.unknown(),
            tone: z.string().optional(),
          }),
        ),
      })
      .parse(open?.blocks.find((block) => block.id === "record-facts")).items;
    expect(facts).toEqual([
      { label: "Status", value: "In" },
      { label: "Kind", value: "Fellowship" },
      { label: "Organization", value: "Open Knowledge Institute" },
      { label: "Amount", value: "€36k" },
      { label: "Deadline", value: "18 Dec 2026 · in 7 days", tone: "warn" },
      { label: "Next step", value: "Ask two references by Monday" },
      { label: "Applicant", value: "foundation" },
      { label: "URL", value: "https://openknowledge.example/fellowship" },
    ]);
    const linked = JSON.stringify(
      open?.blocks.find((block) => block.id === "record-linked"),
    );
    expect(linked).toContain('"label":"Digital Commons newsletter"');
    expect(linked).toContain('"label":"note/okf-application"');
    expect(linked).toContain(
      '"href":"https://openknowledge.example/fellowship"',
    );
    expect(blocks).toContain("@team.example/note/okf-budget");
    const moves = JSON.stringify(
      open?.blocks.find((block) => block.id === "record-moves"),
    );
    expect(moves).toContain('"label":"Start drafting"');
    expect(moves).toContain('"label":"Back to watch"');
    expect(moves).toContain('"label":"Pass…"');
    expect(moves).not.toContain("dropTarget");
    expect(blocks).toContain('"label":"Open in editor"');
  });

  it("shows a submitted record's decision date and a passed record's reason when open", async () => {
    const { registration } = await opened();
    const facts = async (id: string): Promise<string> =>
      JSON.stringify(
        (await detail(registration, { opportunity: id })).open?.blocks.find(
          (block) => block.id === "record-facts",
        ),
      );
    expect(await facts("eu-call")).toContain(
      '{"label":"Decision by","value":"28 Feb 2027"}',
    );
    // Late, as its card says.
    expect(await facts("archive-call")).toContain(
      '{"label":"Decision by","value":"1 Dec 2026 · 10 days late","tone":"error"}',
    );
    expect(await facts("eu-call")).toContain(
      '{"label":"Submitted","value":"1 Nov 2026"}',
    );
    expect(await facts("old-pass")).toContain(
      '{"label":"Passed because","value":"Not before 2027"}',
    );
  });

  it("sums up the open records in the head, toning only what is late or soon", async () => {
    const { registration } = await opened();
    const head = await view(registration);
    expect(head.status).toEqual({ label: "6 open" });
    expect(head.facts).toEqual([
      { label: "1 deadline missed", tone: "error" },
      { label: "1 decision overdue", tone: "error" },
      { label: "1 due within 14 days", tone: "warn" },
    ]);
    const calm = await view((await opened(RECORDS.slice(0, 1))).registration);
    expect(calm.status).toEqual({ label: "1 open" });
    expect(calm.facts).toBeUndefined();
  });

  it("filters the columns by kind, counting each kind open", async () => {
    const { registration } = await opened();
    // In the head, beside the title, so it takes no row of its own.
    const filters = JSON.stringify((await view(registration)).headQuery);
    expect(filters).toContain('"key":"kind"');
    expect(filters).toContain('"allLabel":"All kinds"');
    expect(filters).toContain('{"value":"call","label":"Calls","count":2}');
    expect(filters).toContain('{"value":"grant","label":"Grants","count":2}');
    expect(filters).not.toContain('"value":"client"');
    const grants = (await detail(registration, { kind: "grant" })).master.cells
      .flatMap((cell) => cell.items)
      .map((item) => item.id);
    expect(grants).toEqual(["digital-commons-fund", "creative-fund"]);
  });

  it("offers to add an opportunity in chat, where its create route runs", async () => {
    const { registration } = await opened([]);
    const add = JSON.stringify(
      (await view(registration)).blocks.find((block) => block.id === "add"),
    );
    expect(add).toContain('"target":"ask-in-chat"');
  });

  it("moves a record to the column the move names", async () => {
    const { registration, service } = await opened();
    expect(
      await act(registration, "pursue", {
        entityType: "opportunity",
        entityId: "digital-commons-fund",
        from: "watch",
      }),
    ).toEqual({});
    expect((await stored(service, "digital-commons-fund"))?.status).toBe("in");
    expect(
      await act(registration, "back", {
        entityType: "opportunity",
        entityId: "creative-fund",
        from: "drafting",
      }),
    ).toEqual({});
    expect((await stored(service, "creative-fund"))?.status).toBe("in");
    expect(
      await act(registration, "back", {
        entityType: "opportunity",
        entityId: "digital-commons-fund",
      }),
    ).toEqual({});
    expect((await stored(service, "digital-commons-fund"))?.status).toBe(
      "watch",
    );
  });

  it("passes with the reason given", async () => {
    const { registration, service } = await opened();
    expect(
      await act(registration, "pass", {
        entityType: "opportunity",
        entityId: "library-pilot",
        from: "watch",
        reason: "They want a hosted service with support.",
      }),
    ).toEqual({});
    const after = await stored(service, "library-pilot");
    expect(after?.status).toBe("passed");
    expect(after?.passedReason).toBe(
      "They want a hosted service with support.",
    );
  });

  it("refuses to pass without a reason as a failure, saying why, and leaves the record", async () => {
    const { registration, service } = await opened();
    for (const reason of [undefined, "   "]) {
      expect(
        await refused(registration, "pass", {
          entityType: "opportunity",
          entityId: "library-pilot",
          from: "watch",
          ...(reason === undefined ? {} : { reason }),
        }),
      ).toMatchObject({
        code: "invalid_input",
        publicMessage:
          "Not passed: say why. A passed opportunity keeps its reason, so a later search finds it.",
      });
    }
    expect((await stored(service, "library-pilot"))?.status).toBe("watch");
  });

  it("marks a record submitted on the date given, today when none is", async () => {
    const { registration, service } = await opened();
    expect(
      await act(registration, "submit", {
        entityType: "opportunity",
        entityId: "creative-fund",
        from: "drafting",
        submittedAt: "2026-12-09",
      }),
    ).toEqual({});
    const after = await stored(service, "creative-fund");
    expect(after?.status).toBe("submitted");
    expect(after?.submittedAt).toBe("2026-12-09");

    const again = await opened([
      { id: "draft", metadata: { title: "Draft", status: "drafting" } },
    ]);
    expect(
      await act(again.registration, "submit", {
        entityType: "opportunity",
        entityId: "draft",
      }),
    ).toEqual({});
    expect((await stored(again.service, "draft"))?.submittedAt).toBe(
      "2026-12-11",
    );
  });

  it("refuses a submitted date that is no date as a failure, saying why", async () => {
    const { registration, service } = await opened();
    expect(
      await refused(registration, "submit", {
        entityType: "opportunity",
        entityId: "creative-fund",
        from: "drafting",
        submittedAt: "last week",
      }),
    ).toMatchObject({
      code: "invalid_input",
      publicMessage: "Not submitted: write the date it was sent as YYYY-MM-DD.",
    });
    expect((await stored(service, "creative-fund"))?.status).toBe("drafting");
  });

  it("records the answer to a submitted record", async () => {
    const { registration, service } = await opened();
    await act(registration, "win", {
      entityType: "opportunity",
      entityId: "eu-call",
      from: "submitted",
    });
    await act(registration, "lose", {
      entityType: "opportunity",
      entityId: "archive-call",
      from: "submitted",
    });
    expect((await stored(service, "eu-call"))?.status).toBe("won");
    expect((await stored(service, "archive-call"))?.status).toBe("lost");
    const closed = JSON.stringify(
      (await view(registration)).blocks.find((block) => block.id === "closed"),
    );
    expect(closed).toContain('{"label":"Won","value":2,"tone":"good"}');
  });

  it("refuses a move from a column the record has already left", async () => {
    const { registration, service } = await opened();
    expect(
      await refused(registration, "draft", {
        entityType: "opportunity",
        entityId: "open-knowledge-fellowship",
        from: "watch",
      }),
    ).toMatchObject({
      code: "conflict",
      publicMessage: "This opportunity is now In; your move was not applied.",
    });
    expect((await stored(service, "open-knowledge-fellowship"))?.status).toBe(
      "in",
    );
  });

  it("refuses a move its status does not allow", async () => {
    const { registration } = await opened();
    expect(
      await act(registration, "win", {
        entityType: "opportunity",
        entityId: "digital-commons-fund",
        from: "watch",
      }).catch((error: unknown) => error),
    ).toMatchObject({
      code: "conflict",
      publicMessage: "Won isn't possible while it's watch",
    });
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
