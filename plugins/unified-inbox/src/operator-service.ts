import { SdkError } from "@brains/contracts";
import type {
  InboxAction,
  InboxSource,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { InboxActor } from "@brains/sdk/entities";
import { sourceMetadata, type InboxDataSource } from "./inbox-datasource";
import {
  normalizeInboxReadInput,
  normalizeInboxWorkspaceQuery,
  splitInboxRowId,
  type InboxActionOutcome,
  type InboxActionRequest,
  type InboxDashboardData,
  type InboxDetailOutcome,
  type InboxDetailRequest,
  type InboxRead,
  type InboxReadInput,
  type InboxProjection,
  type InboxSourceAvailability,
  type InboxWorkspaceQuery,
  type InboxWorkspaceSnapshot,
  inboxMemoryPlaceSchema,
} from "./schemas";
import type { z } from "@brains/utils/zod";
import { sha256Hex } from "@brains/utils/hash";

type InboxSourceRegistry = ServiceRuntime["inbox"];
type InboxFollowUpCatalog = ServiceRuntime["inboxFollowUps"];
type InboxProjectionReader = Pick<InboxDataSource, "getInboxData">;

interface SourceCounts {
  open: number;
  high: number;
}

export class InboxOperatorService {
  private readonly registry: InboxSourceRegistry;
  private readonly dataSource: InboxProjectionReader;
  private readonly followUps: InboxFollowUpCatalog;

  constructor(
    registry: InboxSourceRegistry,
    dataSource: InboxProjectionReader,
    followUps: InboxFollowUpCatalog,
  ) {
    this.registry = registry;
    this.dataSource = dataSource;
    this.followUps = followUps;
  }

  /** The Inbox as the agent reads it: counts, sources, and a page of items. */
  async read(input: InboxReadInput): Promise<InboxRead> {
    const projection = await this.dataSource.getInboxData();
    const counts = countBySource(projection.entries);
    const query = normalizeInboxReadInput(input, this.registry.listSources());
    const matching = filterEntries(projection, query);
    return {
      summary: summarizeProjection(projection, counts),
      sources: this.sourceAvailability(projection, counts).map(
        ({ source, ...availability }) => ({ ...source, ...availability }),
      ),
      items: matching
        .slice(query.offset, query.offset + query.limit)
        .map(toReadItem),
      errors: filterErrors(projection, query.sourceId),
      total: matching.length,
      offset: query.offset,
    };
  }

  async workspace(
    input: unknown,
    actor: InboxActor,
  ): Promise<InboxWorkspaceSnapshot> {
    const query: InboxWorkspaceQuery = normalizeInboxWorkspaceQuery(
      input,
      this.registry.listSources(),
    );
    const projection = await this.dataSource.getInboxData();
    const counts = countBySource(projection.entries);
    const matching = filterEntries(projection, query);
    const page = matching.slice(query.offset, query.offset + query.limit);
    const resolveEntry = async (
      entry: InboxProjection["entries"][number],
    ): Promise<InboxWorkspaceSnapshot["entries"][number]> => ({
      ...entry,
      detailAvailable:
        this.registry.getSource(entry.source.sourceId)?.resolveDetail !==
        undefined,
      followUps: await this.followUps.resolve({
        sourceId: entry.source.sourceId,
        item: entry.item,
        actor,
      }),
      ...memoryPlace(entry.item),
    });
    const entries = await Promise.all(page.map(resolveEntry));
    const selection = query.selected
      ? splitInboxRowId(query.selected)
      : undefined;
    const selectedProjectionEntry = selection
      ? projection.entries.find(
          (entry) =>
            entry.source.sourceId === selection.sourceId &&
            entry.item.id === selection.itemId,
        )
      : undefined;
    const selectedFromPage = selection
      ? entries.find(
          (entry) =>
            entry.source.sourceId === selection.sourceId &&
            entry.item.id === selection.itemId,
        )
      : undefined;
    const selectedEntry =
      selectedFromPage ??
      (selectedProjectionEntry
        ? await resolveEntry(selectedProjectionEntry)
        : undefined);
    return {
      summary: summarizeProjection(projection, counts),
      sources: this.sourceAvailability(projection, counts),
      entries,
      ...(selectedEntry ? { selectedEntry } : {}),
      errors: filterErrors(projection, query.sourceId),
      total: matching.length,
      offset: query.offset,
      limit: query.limit,
    };
  }

  async dashboard(): Promise<InboxDashboardData> {
    const projection = await this.dataSource.getInboxData();
    const counts = countBySource(projection.entries);
    const sources = this.sourceAvailability(projection, counts);
    const availableSources = sources.filter(
      (source) => source.available,
    ).length;
    return {
      summary: {
        ...summarizeProjection(projection, counts),
        availableSources,
        unavailableSources: sources.length - availableSources,
      },
      entries: projection.entries.slice(0, 5).map((entry) => ({
        sourceLabel: entry.source.displayName,
        urgency: entry.item.urgency,
        title: entry.item.title,
        receivedAt: entry.item.receivedAt,
      })),
    };
  }

  async badge(): Promise<number> {
    return (await this.dataSource.getInboxData()).entries.length;
  }

  async detail(
    request: InboxDetailRequest,
    actor: InboxActor,
    requestSignal?: AbortSignal,
  ): Promise<InboxDetailOutcome> {
    if (actor.permissionLevel !== "admin") {
      return detailUnavailable();
    }
    const source = this.registry.getSource(request.sourceId);
    if (!source?.resolveDetail) return detailUnavailable();

    try {
      const offered = (await source.list()).some(
        (candidate) => candidate.id === request.itemId,
      );
      if (!offered) return detailUnavailable();
      const timeout = AbortSignal.timeout(10_000);
      const signal = requestSignal
        ? AbortSignal.any([requestSignal, timeout])
        : timeout;
      if (signal.aborted) return detailUnavailable();
      const detail = await source.resolveDetail(request.itemId, actor, signal);
      return { kind: "detail", detail };
    } catch {
      // detailUnavailable() is deliberately detail-free, so a failure to
      // reach the source reveals nothing about what it holds.
      return detailUnavailable();
    }
  }

  async prepareAction(request: Omit<InboxActionRequest, "confirmed">): Promise<{
    summary: string;
    revision: string;
  }> {
    const source = this.registry.getSource(request.sourceId);
    const offered = source
      ? await findOfferedAction(source, request.itemId, request.actionId)
      : undefined;
    if (!source || !offered) {
      // Studio shows the operator a refusal by its code and public message.
      throw new SdkError("not_found", {
        publicMessage: "Inbox item or action not found",
      });
    }
    return {
      summary: confirmationOf(offered),
      revision: sha256Hex(
        JSON.stringify({
          sourceId: request.sourceId,
          itemId: request.itemId,
          actionId: offered.action.id,
          actionLabel: offered.action.label,
          confirm: offered.action.confirm === true,
          ...(offered.action.notice && { notice: offered.action.notice }),
          title: offered.title,
        }),
      ),
    };
  }

  async act(
    request: InboxActionRequest,
    actor: InboxActor,
  ): Promise<InboxActionOutcome> {
    const source = this.registry.getSource(request.sourceId);
    const offered = source
      ? await findOfferedAction(source, request.itemId, request.actionId)
      : undefined;
    if (!source || !offered) {
      throw new Error("Inbox item or action not found");
    }

    if (offered.action.confirm === true && !request.confirmed) {
      return {
        kind: "confirmation",
        summary: confirmationOf(offered),
      };
    }

    await source.act(request.itemId, request.actionId, actor);
    return { kind: "completed" };
  }

  private sourceAvailability(
    projection: InboxProjection,
    counts: Map<string, SourceCounts>,
  ): InboxSourceAvailability[] {
    const unavailable = new Set(
      projection.errors.map((error) => error.source.sourceId),
    );
    return this.registry.listSources().map((source) => ({
      source: {
        ...sourceMetadata(source),
        ...(source.facets ? { facets: source.facets } : {}),
      },
      ...(counts.get(source.sourceId) ?? { open: 0, high: 0 }),
      available: !unavailable.has(source.sourceId),
    }));
  }
}

/**
 * Where an item says its entries are in Memory: what it declared for the
 * open-in-memory follow-up, which the page turns into a typed link.
 */
function memoryPlace(item: {
  followUps?:
    | readonly { kind: string; context: Readonly<Record<string, string>> }[]
    | undefined;
}): { memory?: z.output<typeof inboxMemoryPlaceSchema> } {
  const declared = item.followUps?.find(
    (followUp) => followUp.kind === "open-in-memory",
  );
  const place = declared
    ? inboxMemoryPlaceSchema.safeParse(declared.context)
    : undefined;
  return place?.success ? { memory: place.data } : {};
}

function detailUnavailable(): InboxDetailOutcome {
  return {
    kind: "detail-unavailable",
    error: "Original content is unavailable",
  };
}

function countBySource(
  entries: InboxProjection["entries"],
): Map<string, SourceCounts> {
  return entries.reduce((counts, entry) => {
    const bucket = counts.get(entry.source.sourceId) ?? { open: 0, high: 0 };
    bucket.open += 1;
    if (entry.item.urgency === "high") bucket.high += 1;
    return counts.set(entry.source.sourceId, bucket);
  }, new Map<string, SourceCounts>());
}

function filterEntries(
  projection: InboxProjection,
  filter: {
    sourceId?: string | undefined;
    urgency?: string | undefined;
    facets?: Record<string, string> | undefined;
  },
): InboxProjection["entries"] {
  return projection.entries.filter(
    (entry) =>
      (filter.sourceId === undefined ||
        entry.source.sourceId === filter.sourceId) &&
      (filter.urgency === undefined || entry.item.urgency === filter.urgency) &&
      Object.entries(filter.facets ?? {}).every(
        ([key, value]) => entry.item.facets?.[key] === value,
      ),
  );
}

/** An item as the agent reads it; its follow-ups open Studio pages. */
function toReadItem(
  entry: InboxProjection["entries"][number],
): InboxRead["items"][number] {
  const { item } = entry;
  return {
    sourceId: entry.source.sourceId,
    itemId: item.id,
    title: item.title,
    ...(item.summary ? { summary: item.summary } : {}),
    ...(item.contact ? { contact: item.contact } : {}),
    receivedAt: item.receivedAt,
    urgency: item.urgency,
    ...(item.facets ? { facets: item.facets } : {}),
    actions: item.actions,
  };
}

function filterErrors(
  projection: InboxProjection,
  sourceId: string | undefined,
): InboxProjection["errors"] {
  return projection.errors.filter(
    (error) => sourceId === undefined || error.source.sourceId === sourceId,
  );
}

function summarizeProjection(
  projection: InboxProjection,
  counts: Map<string, SourceCounts>,
): { open: number; high: number } {
  return {
    open: projection.entries.length,
    high: [...counts.values()].reduce(
      (total, bucket) => total + bucket.high,
      0,
    ),
  };
}

interface OfferedAction {
  title: string;
  action: InboxAction;
}

/** What a person is asked before an action is taken, and told of it. */
function confirmationOf({ title, action }: OfferedAction): string {
  return [`${action.label} "${title}"?`, action.notice]
    .filter(Boolean)
    .join(" ");
}

async function findOfferedAction(
  source: InboxSource,
  itemId: string,
  actionId: string,
): Promise<OfferedAction | undefined> {
  const item = (await source.list()).find(
    (candidate) => candidate.id === itemId,
  );
  const action = item?.actions.find((candidate) => candidate.id === actionId);
  return item && action ? { title: item.title, action } : undefined;
}
