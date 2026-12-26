import type { OperatorCaller } from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import {
  ACT_NOW_DAYS,
  opportunityStatusSchema,
  statusDate,
  today,
  type OpportunityKind,
  type OpportunityStatus,
} from "@brains/opportunity-pipeline";
import { capitalize } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import type { AgendaEntityService } from "./agenda-context";
import {
  LENSES,
  MAIL_ITEM,
  OPPORTUNITY,
  PICKABLE_THEMES,
  SECTION_LIMIT,
  STATUS_LIMIT,
  lensSchema,
  openStatusSchema,
  showSchema,
  statusLabel,
  type AgendaData,
  type AgendaRow,
  type EntryLink,
  type Focus,
  type Lens,
  type Open,
  type Triage,
  type agendaQuerySchema,
} from "./agenda-schemas";
import {
  asRecord,
  byAmount,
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

  const row = async (
    entry: Dated,
    types: ReadonlySet<string>,
    visibilityScope: Scope,
  ): Promise<AgendaRow> => {
    const { metadata } = entry.record;
    const from = await fromMail(metadata.sources, types, visibilityScope);
    const when = rowWhen(entry.date);
    return {
      id: entry.record.id,
      title: metadata.title,
      status: entry.status,
      kind: metadata.kind,
      ...(metadata.organization ? { organization: metadata.organization } : {}),
      ...(metadata.amount ? { amount: metadata.amount } : {}),
      ...(metadata.nextStep ? { nextStep: metadata.nextStep } : {}),
      ...(when ? { when } : {}),
      ...(from ? { from } : {}),
    };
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
  ): Promise<Record_[]> =>
    (
      await service.listEntities({
        entityType: OPPORTUNITY,
        options: {
          filter: { metadata: { status }, visibilityScope },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: STATUS_LIMIT,
        },
      })
    ).flatMap(asRecord);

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
    const [record] = asRecord(entity);
    if (!record) {
      const title = entity.metadata["title"];
      return {
        state: "unreadable",
        id,
        title: typeof title === "string" && title.length > 0 ? title : id,
      };
    }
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
    const all = (
      await Promise.all(
        opportunityStatusSchema.options.map((status) =>
          list(status, visibilityScope),
        ),
      )
    ).flat();
    const lens = lensSchema.safeParse(asked.lens);
    const show = showSchema.safeParse(asked.show);
    const kindsOf = (value: Lens): readonly OpportunityKind[] =>
      LENSES.find((candidate) => candidate.value === value)?.kinds ?? [];
    const records = lens.success
      ? all.filter((record) =>
          kindsOf(lens.data).includes(record.metadata.kind),
        )
      : all;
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
      .filter((entry) => entry.status === "in" || entry.status === "drafting")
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
    const passedRecords = withStatus("passed").sort((a, b) =>
      b.updated.localeCompare(a.updated),
    );
    const pursued = open.filter(
      (entry) => entry.status === "in" || entry.status === "drafting",
    );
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
      ...(lens.success ? { lens: lens.data } : {}),
      ...(show.success ? { show: show.data } : {}),
      lensCounts: LENSES.map(({ value, kinds }) => ({
        value,
        count: dated(all).filter((entry) =>
          kinds.includes(entry.record.metadata.kind),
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
      passed:
        show.success && show.data === "passed"
          ? passedRecords.map((record) => ({
              id: record.id,
              title: record.metadata.title,
              metadata: [
                record.metadata.kind,
                record.metadata.organization ?? "",
                record.metadata.amount ?? "",
              ].filter((segment) => segment.length > 0),
              reason: record.metadata.passedReason ?? "",
            }))
          : [],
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
