import type { OperatorCaller } from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import {
  ACT_NOW_DAYS,
  opportunityStatusSchema,
  statusDate,
  today,
  type OpportunityKind,
  type OpportunityStatus,
  type StatusDate,
  PURSUED_STATUSES,
} from "@brains/opportunity-pipeline";
import { capitalize } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import type { AgendaContext, AgendaEntityService } from "./agenda-context";
import { agendaScope } from "./agenda-projects";
import {
  BOARD_STATUSES,
  COLUMN_LIMIT,
  FAULTY_LIMIT,
  LENSES,
  MAIL_ITEM,
  OPPORTUNITY,
  PAGE_LIMIT,
  PICKABLE_THEMES,
  SECTION_LIMIT,
  STATUS_LIMIT,
  lensSchema,
  listAsked,
  openStatusSchema,
  showSchema,
  statusLabel,
  type AgendaData,
  type AgendaRow,
  type EntryLink,
  type Focus,
  type Lens,
  type ListQuery,
  type ListedRow,
  type Open,
  type Triage,
  type agendaQuerySchema,
} from "./agenda-schemas";
import {
  asFaulty,
  asRecord,
  byAmount,
  byChanged,
  byDate,
  byNewest,
  byTitle,
  currentSuggestion,
  distance,
  localEntry,
  longDate,
  rowSuggestion,
  rowWhen,
  sumsOf,
  type Dated,
  type Record_,
} from "./agenda-records";
import { sumAmounts } from "./amount";
import { passThemes } from "./pass-themes";
import { opportunityBody, opportunityWordsHash } from "./suggestion-basis";

const REACH: readonly { status: OpportunityStatus; label: string }[] = [
  { status: "watch", label: "Watch" },
  { status: "in", label: "In" },
  { status: "drafting", label: "Drafting" },
  { status: "submitted", label: "Submitted" },
  { status: "won", label: "Won" },
];

/** What the agenda's page shows, read from the brain's records as the caller. */
export function agendaLoaderOf(
  service: AgendaEntityService,
  now: () => Date,
  context?: AgendaContext,
): (
  caller: OperatorCaller | null,
  asked: z.output<typeof agendaQuerySchema>,
) => Promise<AgendaData> {
  type Scope = ReturnType<typeof permissionToVisibilityScope>;

  /**
   * What a read of an opportunity hands back in content. Asked once a
   * record is shown, which only a brain holding the type does.
   */
  const readForm = (): ReturnType<AgendaEntityService["getEntityReadForm"]> =>
    service.getEntityReadForm(OPPORTUNITY);

  /** A mail item's title, as email intake writes it; none when it is gone. */
  const mailTitle = async (
    id: string,
    visibilityScope: Scope,
  ): Promise<string | undefined> => {
    const mail = await service.getEntity({
      entityType: MAIL_ITEM,
      id,
      visibilityScope,
    });
    const title = mail?.metadata["title"];
    return typeof title === "string" && title.length > 0 ? title : undefined;
  };

  /** The mail a record came from: its title, or how many when several. */
  const fromMail = async (
    sources: readonly string[],
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<EntryLink | undefined> => {
    const mails = sources
      .flatMap((source) => {
        const entry = localEntry(source, types);
        return entry ? [entry] : [];
      })
      .filter((entry) => entry.type === MAIL_ITEM);
    const [first] = mails;
    if (!first) return undefined;
    if (mails.length > 1) {
      return {
        label: `from ${mails.length} emails`,
        entityType: MAIL_ITEM,
        id: first.id,
      };
    }
    const title = await mailTitle(first.id, visibilityScope);
    return title
      ? { label: `from ${title}`, entityType: MAIL_ITEM, id: first.id }
      : undefined;
  };

  /** What a row says of a record, wherever the record stands. */
  const rowFacts = async (
    { id, metadata }: Record_,
    date: StatusDate | undefined,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Omit<AgendaRow, "status">> => {
    const from = await fromMail(metadata.sources, types, visibilityScope);
    const when = date ? rowWhen(date) : undefined;
    return {
      id,
      title: metadata.title,
      kind: metadata.kind,
      ...(metadata.organization ? { organization: metadata.organization } : {}),
      ...(metadata.amount ? { amount: metadata.amount } : {}),
      ...(metadata.nextStep ? { nextStep: metadata.nextStep } : {}),
      ...(when ? { when } : {}),
      ...(from ? { from } : {}),
    };
  };

  const row = async (
    { record, status, date }: Dated,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<AgendaRow> => ({
    ...(await rowFacts(record, date, types, visibilityScope)),
    status,
  });

  /** A record as the board and the list show it: of any status. */
  const listed = async (
    record: Record_,
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<ListedRow> => {
    const { status, passedReason } = record.metadata;
    return {
      ...(await rowFacts(
        record,
        statusDate(record.metadata, day, ACT_NOW_DAYS),
        types,
        visibilityScope,
      )),
      status,
      ...(status === "watch" ? rowSuggestion(record, readForm()) : {}),
      ...(status === "passed" && passedReason ? { reason: passedReason } : {}),
    };
  };

  /** Whether the record is of the status asked for and holds the words. */
  const matches = (record: Record_, { q, status }: ListQuery): boolean => {
    const { metadata } = record;
    if (status && metadata.status !== status) return false;
    if (!q) return true;
    const words = q.toLowerCase();
    return [
      metadata.title,
      metadata.organization,
      metadata.place,
      metadata.kind,
      metadata.amount,
      metadata.nextStep,
      metadata.passedReason,
      opportunityBody(record.content, readForm()),
    ].some((text) => text?.toLowerCase().includes(words));
  };

  const focus = async (
    record: Record_,
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Focus> => {
    const { metadata } = record;
    const date = statusDate(metadata, day, ACT_NOW_DAYS);
    const addresses = [...metadata.sources, ...metadata.applications];
    const linked = await Promise.all(
      addresses.flatMap((written) => {
        const entry = localEntry(written, types);
        if (!entry) return [];
        return [
          (async (): Promise<EntryLink> => ({
            label:
              (entry.type === MAIL_ITEM
                ? await mailTitle(entry.id, visibilityScope)
                : undefined) ?? written,
            entityType: entry.type,
            id: entry.id,
          }))(),
        ];
      }),
    );
    const form = readForm();
    const tone: "warn" | "error" | undefined = date?.overdue
      ? "error"
      : date?.soon
        ? "warn"
        : undefined;
    const written = date?.date ?? metadata.deadline;
    const facts: Focus["facts"] = [
      { label: "Status", value: statusLabel(metadata.status) },
      { label: "Kind", value: capitalize(metadata.kind) },
      ...(metadata.organization
        ? [{ label: "Organization", value: metadata.organization }]
        : []),
      ...(metadata.amount ? [{ label: "Amount", value: metadata.amount }] : []),
      ...(metadata.place ? [{ label: "Place", value: metadata.place }] : []),
      {
        label: date?.field === "decisionBy" ? "Decision by" : "Deadline",
        value: written
          ? `${longDate(written)}${date ? distance(date) : ""}`
          : "none written",
        ...(tone ? { tone } : {}),
      },
      ...(metadata.nextStep
        ? [{ label: "Next step", value: metadata.nextStep }]
        : []),
      ...(metadata.submittedAt
        ? [{ label: "Sent", value: longDate(metadata.submittedAt) }]
        : []),
      ...(metadata.status === "passed" && metadata.passedReason
        ? [{ label: "Passed because", value: metadata.passedReason }]
        : []),
      ...(metadata.url ? [{ label: "URL", value: metadata.url }] : []),
    ];
    const { suggestion } = currentSuggestion(record, form);
    return {
      id: record.id,
      title: metadata.title,
      status: metadata.status,
      text: opportunityBody(record.content, form),
      revision: record.contentHash,
      wordsRevision: opportunityWordsHash(record, form),
      // A call is only for what is still to decide.
      ...(suggestion && metadata.status === "watch" ? { suggestion } : {}),
      facts,
      linked,
      elsewhere: addresses.filter((written) => !localEntry(written, types)),
      ...(metadata.url ? { url: metadata.url } : {}),
    };
  };

  const list = async (
    status: OpportunityStatus,
    visibilityScope: Scope,
  ): Promise<Awaited<ReturnType<AgendaEntityService["listEntities"]>>> => {
    const filter = { metadata: { status }, visibilityScope };
    const records: Awaited<ReturnType<AgendaEntityService["listEntities"]>> =
      [];
    const seen = new Set<string>();
    for (;;) {
      const page = await service.listEntities({
        entityType: OPPORTUNITY,
        options: {
          filter,
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: STATUS_LIMIT,
          offset: records.length,
        },
      });
      for (const record of page) {
        if (seen.has(record.id))
          throw new Error("Opportunity selection changed. Refresh to retry.");
        seen.add(record.id);
        records.push(record);
      }
      if (page.length < STATUS_LIMIT) break;
    }
    if (
      records.length >= STATUS_LIMIT &&
      records.length !==
        (await service.countEntities({
          entityType: OPPORTUNITY,
          options: { filter },
        }))
    )
      throw new Error("Incomplete opportunity selection");
    return records;
  };

  /** The record asked for by id, whatever its status. */
  const openedRecord = async (
    id: string,
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Open> => {
    const entity = await service.getEntity({
      entityType: OPPORTUNITY,
      id,
      visibilityScope,
    });
    if (!entity) return { state: "gone" };
    const [faulty] = asFaulty(entity);
    if (faulty) return { state: "unreadable", ...faulty };
    const [record] = asRecord(entity);
    if (!record) return { state: "gone" };
    return {
      state: "record",
      record: await focus(record, day, types, visibilityScope),
    };
  };

  /** Where the walk stands for the record asked: it, the one after it once decided, or the end. */
  const walk = async (
    asked: string,
    watch: readonly Record_[],
    all: readonly Record_[],
    day: string,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<Triage> => {
    const [first] = watch;
    if (!first) return { state: "empty" };
    const index = watch.findIndex((record) => record.id === asked);
    const was = all.find((record) => record.id === asked);
    // Decided since: the walk goes on with the next older one.
    const at =
      index >= 0
        ? index
        : was
          ? watch.findIndex((record) => byNewest(was, record) < 0)
          : 0;
    const current = watch[at];
    if (at < 0 || !current) {
      return { state: "end", remaining: watch.length, first: first.id };
    }
    const after = watch[at + 1];
    return {
      state: "record",
      record: await focus(current, day, types, visibilityScope),
      position: at + 1,
      total: watch.length,
      ...(after ? { skipTo: after.id } : {}),
    };
  };

  const load = async (
    caller: OperatorCaller | null,
    asked: z.output<typeof agendaQuerySchema>,
  ): Promise<AgendaData> => {
    if (!caller) throw new Error("The agenda requires a signed-in admin");
    const visibilityScope = permissionToVisibilityScope(caller.permission);
    const day = today(now());
    const types = new Set(service.getEntityTypes());
    const scope = context
      ? await agendaScope(context, caller, asked.project)
      : undefined;
    const members = scope?.members;
    if (
      asked.project !== undefined &&
      (!members ||
        [asked.opportunity, asked.triage].some(
          (id) => id !== undefined && !members.has(id),
        ))
    )
      throw new Error("Opportunity outside this project");
    const entities = (
      await Promise.all(
        opportunityStatusSchema.options.map((status) =>
          list(status, visibilityScope),
        ),
      )
    )
      .flat()
      .filter((entity) => !members || members.has(entity.id));
    if (new Set(entities.map((e) => e.id)).size !== entities.length)
      throw new Error("Opportunity selection changed. Refresh to retry.");
    const all = entities.flatMap(asRecord);
    const lens = lensSchema.safeParse(asked.lens);
    const show = showSchema.safeParse(asked.show);
    const kindsOf = (value: Lens): readonly OpportunityKind[] =>
      LENSES.find((candidate) => candidate.value === value)?.kinds ?? [];
    const inLens = (from: readonly Record_[]): readonly Record_[] =>
      lens.success
        ? from.filter((record) =>
            kindsOf(lens.data).includes(record.metadata.kind),
          )
        : from;
    const records = inLens(all);
    const dated = (from: readonly Record_[]): Dated[] =>
      from.flatMap((record) => {
        const status = openStatusSchema.safeParse(record.metadata.status);
        const date = statusDate(record.metadata, day, ACT_NOW_DAYS);
        return status.success && date
          ? [{ record, status: status.data, date }]
          : [];
      });
    const open = dated(records);
    const isActNow = (entry: Dated): boolean =>
      entry.date.overdue || (entry.status !== "submitted" && entry.date.soon);
    const actNow = open.filter(isActNow).sort(byDate);
    const rest = open.filter((entry) => !isActNow(entry));
    const next = rest
      .filter((entry) => PURSUED_STATUSES.includes(entry.status))
      .sort((a, b) => byDate(a, b) || byAmount(a, b) || byTitle(a, b));
    const decide = rest
      .filter((entry) => entry.status === "watch")
      .sort((a, b) => byNewest(a.record, b.record));
    const waiting = rest
      .filter((entry) => entry.status === "submitted")
      .sort((a, b) => byDate(a, b) || byTitle(a, b));
    const limited = (
      entries: readonly Dated[],
      key: z.output<typeof showSchema>,
    ): readonly Dated[] =>
      show.success && show.data === key
        ? entries
        : entries.slice(0, SECTION_LIMIT);
    const rows = (entries: readonly Dated[]): Promise<AgendaRow[]> =>
      Promise.all(entries.map((entry) => row(entry, types, visibilityScope)));

    const withStatus = (status: OpportunityStatus): Record_[] =>
      records.filter((record) => record.metadata.status === status);
    const passedRecords = withStatus("passed").sort(byChanged);
    const pursued = open.filter(
      (entry) => entry.status === "in" || entry.status === "drafting",
    );
    const asList = listAsked(asked);
    // The lens is counted over what the page shows, before it narrows that.
    const beforeLens = asList
      ? all.filter((record) => matches(record, asList))
      : dated(all).map(({ record }) => record);
    const page = async (from: readonly Record_[]): Promise<ListedRow[]> =>
      Promise.all(
        from.map((record) => listed(record, day, types, visibilityScope)),
      );
    const shown = async (): Promise<AgendaData["shown"]> => {
      if (asList) {
        const found = [...inLens(beforeLens)].sort(byChanged);
        const ordered =
          asList.sort === "due"
            ? found
                .map((record) => ({
                  record,
                  date: statusDate(record.metadata, day, ACT_NOW_DAYS),
                }))
                .sort(byDate)
                .map(({ record }) => record)
            : found;
        return {
          rows: await page(
            ordered.slice(asked.offset, asked.offset + PAGE_LIMIT),
          ),
          counts: [],
          // Its kind and status may be the fault, so no such filter finds it.
          faulty:
            asked.offset > 0 || lens.success || asList.status
              ? []
              : entities
                  .flatMap(asFaulty)
                  .filter(({ title }) =>
                    title
                      .toLowerCase()
                      .includes((asList.q ?? "").toLowerCase()),
                  )
                  .slice(0, FAULTY_LIMIT),
          list: { ...asList, offset: asked.offset, total: found.length },
        };
      }
      if (asked.view !== "board") return undefined;
      const columns = BOARD_STATUSES.map((status) =>
        withStatus(status).sort(byChanged),
      );
      return {
        rows: await page(
          columns.flatMap((column) => column.slice(0, COLUMN_LIMIT)),
        ),
        counts: columns.map((column) => column.length),
        faulty: [],
      };
    };
    const amounts = sumAmounts(
      open.map((entry) => entry.record.metadata.amount),
    );
    const themes = passThemes(
      all.filter((record) => record.metadata.status === "passed"),
    )
      .themes.slice(0, PICKABLE_THEMES)
      .map(({ theme }) => theme);
    const shownThemes = passThemes(passedRecords);
    const watch = all
      .filter(
        (record) =>
          record.metadata.status === "watch" &&
          (!lens.success || kindsOf(lens.data).includes(record.metadata.kind)),
      )
      .sort(byNewest);

    return {
      today: day,
      ...(asked.project !== undefined && { project: asked.project }),
      ...(scope?.choices.length && { projectChoices: scope.choices }),
      ...(lens.success ? { lens: lens.data } : {}),
      ...(show.success ? { show: show.data } : {}),
      lensCounts: LENSES.map(({ value, kinds }) => ({
        value,
        count: beforeLens.filter((record) =>
          kinds.includes(record.metadata.kind),
        ).length,
      })),
      actNow: {
        rows: await rows(actNow),
        late: actNow.some((entry) => entry.date.overdue),
      },
      next: { total: next.length, rows: await rows(limited(next, "next")) },
      decide: {
        total: decide.length,
        // Only Decide shows the prepared call; the walk shows it in full.
        rows: await Promise.all(
          limited(decide, "decide").map(async (entry) => ({
            ...(await row(entry, types, visibilityScope)),
            ...rowSuggestion(entry.record, readForm()),
          })),
        ),
        ...(watch[0] ? { walkStart: watch[0].id } : {}),
      },
      waiting: {
        total: waiting.length,
        undated: waiting.filter((entry) => entry.date.date === undefined)
          .length,
        rows: await rows(limited(waiting, "waiting")),
      },
      shown: await shown(),
      ...(!asked.triage && asked.opportunity
        ? {
            asked: asked.opportunity,
            open: await openedRecord(
              asked.opportunity,
              day,
              types,
              visibilityScope,
            ),
          }
        : {}),
      ...(asked.triage
        ? {
            asked: asked.triage,
            triage: await walk(
              asked.triage,
              watch,
              all,
              day,
              types,
              visibilityScope,
            ),
          }
        : {}),
      overview: {
        counts: REACH.map(({ status }) => ({
          status,
          count: withStatus(status).length,
        })),
        lost: withStatus("lost").length,
        passed: passedRecords.length,
        pursuing: sumsOf(
          withStatus("in").map((record) => record.metadata.amount),
        ),
        out: sumsOf(
          withStatus("submitted").map((record) => record.metadata.amount),
        ),
        missing: amounts.missing,
        unclear: amounts.unclear,
        pursued: pursued.length,
        undatedPursued: pursued.filter((entry) => entry.date.date === undefined)
          .length,
        themes: [...shownThemes.themes],
        ungrouped: shownThemes.ungrouped,
      },
      themes,
    };
  };

  return load;
}
