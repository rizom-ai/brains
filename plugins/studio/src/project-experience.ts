import { SdkError } from "@brains/contracts";
import { getTypeCapabilities } from "./editor-access";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { readMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { z } from "@brains/utils/zod";
import type { StudioContext } from "./studio-context";
import type {
  StudioRequestAccess,
  EditorRouteOptions,
} from "./editor-contracts";
import { projectSources } from "./project-selection";
import { entityDisplayTitle } from "./entity-display-title";
import { studioEntityPath } from "./studio-paths";

type Mode = "experience" | "contributors";
interface Member {
  id: string;
  name: string;
}
interface Work {
  entityType: string;
  id: string;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
}
/**
 * How close a record must be in the brain's own search to count. Measured on
 * English and Dutch questions: records about the subject score above it,
 * records that only share everyday words below.
 */
const RELATED = 0.455;
/** The closest records of the whole brain; the project's own are taken from these. */
const CLOSEST = 300;
const keyOf = (row: { entityType: string; id: string }): string =>
  JSON.stringify([row.entityType, row.id]);
const roles: Record<string, { status: string; field: string; label: string }> =
  {
    "action-item": {
      status: "done",
      field: "assignedTo",
      label: "Completed task",
    },
    assignment: {
      status: "completed",
      field: "owner",
      label: "Completed assignment",
    },
    decision: { status: "active", field: "decidedBy", label: "Decision maker" },
    milestone: {
      status: "reached",
      field: "owner",
      label: "Reached milestone",
    },
  };
const attribution = z.union([
  z.string(),
  z.object({ id: z.string() }),
  z.object({
    identity: z.object({ kind: z.literal("user"), userId: z.string() }),
  }),
]);
export function contributors(
  type: string,
  metadata: Record<string, unknown>,
  members: readonly Member[],
): string[] {
  const role = Object.hasOwn(roles, type) ? roles[type] : undefined;
  if (!role || metadata["status"] !== role.status || metadata["supersededBy"])
    return [];
  const people = metadata[role.field];
  if (!Array.isArray(people)) return [];
  const ids = new Set(
    people.flatMap((raw) => {
      const person = attribution.safeParse(raw);
      if (!person.success) return [];
      const ref = person.data;
      return [
        typeof ref === "string"
          ? ref
          : "id" in ref
            ? ref.id
            : `user:${ref.identity.userId}`,
      ];
    }),
  );
  return members
    .filter(
      (m) =>
        ids.has(`user:${m.id}`) &&
        m.name.trim() &&
        members.filter(
          (n) => n.name.trim().toLowerCase() === m.name.trim().toLowerCase(),
        ).length === 1,
    )
    .map((m) => m.name);
}
/** What makes a record an example for this question, or null when it is none. */
export function exampleOf(
  mode: Mode,
  { entityType: type, metadata }: Pick<Work, "entityType" | "metadata">,
  members: readonly Member[],
): string | null {
  if (metadata["supersededBy"]) return null;
  const status = metadata["status"];
  if (mode === "contributors") {
    const people = contributors(type, metadata, members);
    return people.length
      ? `${roles[type]?.label} · ${people.slice(0, 5).join(", ")}`
      : null;
  }
  if (
    type === "opportunity" &&
    typeof status === "string" &&
    ["won", "lost", "submitted", "passed"].includes(status)
  )
    return `Opportunity · ${status}`;
  if (type === "review" && status === "reviewed")
    return metadata["kind"] === "retrospective"
      ? "Retrospective"
      : "Reviewed record";
  if (type === "decision" && status === "active") return "Earlier decision";
  return null;
}
/** The part of a record that names what was asked, else how it begins. */
export function passageOf(
  row: Pick<Work, "title" | "content">,
  focus: string,
): string {
  const body = readMarkdownFrontmatter(row.content).content.trim();
  const lower = body.toLowerCase();
  const position = (focus.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [])
    .map((word) => lower.indexOf(word))
    .find((at) => at >= 0);
  const start = Math.max(0, (position ?? 0) - 100);
  return body.slice(start, start + 450).trim() || row.title.slice(0, 450);
}
interface Source {
  entityType: string;
  id: string;
  updated: string;
  number: number;
  href: string;
  title: string;
  provenance: "application" | "precedent";
}
interface Finding {
  reason: string;
  quote: string;
  score: number;
  row: Pick<Work, "id" | "entityType" | "title"> & { updated: string };
  project: string;
  links: string[];
}
interface Findings {
  sources: Source[];
  points: { text: string; evidence: { source: number; quote: string }[] }[];
  notice: string;
  total: number;
}
function unavailable(): never {
  throw new SdkError("invalid_input", {
    publicMessage:
      "The project or the records changed. Please check the project and ask again.",
  });
}
interface Origin {
  access: StudioRequestAccess;
  project: string;
  opportunity: string | undefined;
  personId: string;
  userId: string;
  sources: readonly {
    entityType: string;
    id: string;
    title: string;
    text: string;
  }[];
}

export async function relatedProjects(
  context: StudioContext,
  definitions: EditorRouteOptions["getGroupingDefinitions"],
  route: string,
  mode: Mode,
  options: { acrossProjects?: boolean | undefined; focus?: string | undefined },
  before: Origin,
  read: () => Promise<Origin>,
  signal: AbortSignal,
): Promise<Findings> {
  const target = before.sources.find(
    (s) => s.entityType === "opportunity" && s.id === before.opportunity,
  );
  const focus =
    options.focus ??
    (target &&
      `${target.title} ${readMarkdownFrontmatter(target.text).content.slice(0, 500)}`);
  if (!focus?.trim())
    throw new SdkError("invalid_input", {
      publicMessage: "Give a topic or a linked opportunity to compare.",
    });
  // Asked once: the two lookups below must differ only when a record does.
  const closest = await context.entityService.search({
    query: focus,
    options: {
      types:
        mode === "contributors"
          ? Object.keys(roles)
          : ["review", "decision", "opportunity"],
      visibilityScope: before.access.visibilityScope,
      includeHistory: true,
      minScore: RELATED,
      limit: CLOSEST,
    },
  });
  const scores = new Map(
    closest.map(({ entity, score }) => [keyOf(entity), score]),
  );
  const lookup = (snapshot: Origin): Promise<Findings> =>
    examples(
      context,
      definitions,
      route,
      mode,
      !!options.acrossProjects,
      snapshot,
      { focus, scores },
      signal,
    );
  const found = await lookup(before);
  const fresh = await read();
  if (
    fresh.project !== before.project ||
    fresh.personId !== before.personId ||
    fresh.userId !== before.userId ||
    fresh.opportunity !== before.opportunity ||
    JSON.stringify(found) !== JSON.stringify(await lookup(fresh))
  )
    unavailable();
  return found;
}
/** A bounded search for examples, not a directory or an assessment of anyone. */
async function examples(
  context: StudioContext,
  definitions: EditorRouteOptions["getGroupingDefinitions"],
  route: string,
  mode: Mode,
  across: boolean,
  origin: Origin,
  { focus, scores }: { focus: string; scores: ReadonlyMap<string, number> },
  signal: AbortSignal,
): Promise<Findings> {
  const { visibilityScope } = origin.access;
  const canReadNotes =
    mode === "experience" &&
    (await getTypeCapabilities(context, "note", origin.access))?.canRead;
  const briefs = across
    ? await context.entityService.listEntities({
        entityType: "project",
        options: {
          filter: { visibilityScope },
          sortFields: [{ field: "updated", direction: "desc" }],
          limit: 13,
        },
      })
    : [];
  const projects = [
    origin.project,
    ...briefs
      .filter(
        (b) => b.metadata["phase"] !== "archived" && b.id !== origin.project,
      )
      .map((b) => b.id)
      .slice(0, 12),
  ];
  const members: Member[] = [];
  if (mode === "contributors") {
    const accounts = await context.auth()?.listUsers();
    if (!accounts) unavailable();
    const active = new Set(
      accounts
        .filter((p) => p.status === "active" && p.personId !== origin.personId)
        .map((p) => p.userId),
    );
    const directory = await context.assignableMembers();
    for (const member of directory) {
      if (
        active.has(member.id) &&
        directory.filter(
          (other) =>
            other.name.trim().toLowerCase() ===
            member.name.trim().toLowerCase(),
        ).length === 1
      )
        members.push(member);
    }
  }
  const best: Finding[] = [];
  const seen = new Set<string>();
  let scanned = 0;
  for (const id of projects) {
    signal.throwIfAborted();
    const scope = await projectSources(
      context,
      origin.access,
      definitions,
      { visibilityScope },
      id,
    );
    if (scope instanceof Response) {
      if (id === origin.project || scope.status === 503) unavailable();
      continue;
    }
    const entityTypes = scope.types.filter((t) =>
      mode === "contributors"
        ? Object.hasOwn(roles, t)
        : ["review", "decision", "opportunity"].includes(t),
    );
    if (!entityTypes.length) continue;
    let offset = 0;
    let count: number | undefined;
    const local = new Set<string>();
    do {
      signal.throwIfAborted();
      const page = await context.entityService.queryGroupingMembers({
        visibilityScope,
        grouping: scope.grouping,
        value: scope.value,
        entityTypes,
        source: true,
        sort: "updated-desc",
        offset,
        limit: 100,
        signal,
      });
      count ??= page.total;
      if (
        count !== page.total ||
        offset + page.entities.length > count ||
        (!page.entities.length && offset < count)
      )
        unavailable();
      for (const entity of page.entities) {
        const key = keyOf(entity);
        if (local.has(key)) unavailable();
        local.add(key);
        if (
          seen.has(key) ||
          (entity.entityType === "opportunity" &&
            entity.id === origin.opportunity)
        )
          continue;
        seen.add(key);
        const score = scores.get(key);
        if (score === undefined) continue;
        const reason = exampleOf(mode, entity, members);
        if (!reason) continue;
        const title = entityDisplayTitle(context, entity) ?? entity.id;
        const links = entity.metadata["applications"];
        best.push({
          reason,
          score,
          quote: passageOf({ ...entity, title }, focus),
          project:
            scope.value === scope.title
              ? scope.title
              : `${scope.title} · ${scope.value}`,
          row: {
            entityType: entity.entityType,
            id: entity.id,
            title,
            updated: entity.updated,
          },
          links:
            canReadNotes &&
            entity.entityType === "opportunity" &&
            Array.isArray(links)
              ? links
                  .filter((v): v is string => typeof v === "string")
                  .slice(0, 3)
              : [],
        });
        best.sort(
          (a, b) =>
            b.score - a.score ||
            b.row.updated.localeCompare(a.row.updated) ||
            a.row.id.localeCompare(b.row.id),
        );
        if (best.length > 8) best.pop();
      }
      offset += page.entities.length;
      scanned += page.entities.length;
    } while (offset < count && scanned < 3000);
    if (scanned >= 3000) break;
  }
  const sources: Source[] = [];
  const points: Findings["points"] = [];
  for (const { row, project, reason, quote, links } of best) {
    const number = sources.length + 1;
    sources.push({
      ...row,
      number,
      href: studioEntityPath(route, row.entityType, row.id),
      provenance: "precedent",
    });
    const evidence = [{ source: number, quote }];
    for (const link of links) {
      signal.throwIfAborted();
      const ref = parseEntryAddress(link);
      if (!ref || ref.brain || ref.type !== "note") continue;
      const note = await context.entityService.getEntity({
        entityType: "note",
        id: ref.id,
        visibilityScope,
        source: true,
      });
      if (note?.entityType !== "note" || note.id !== ref.id) continue;
      const passage = readMarkdownFrontmatter(note.content)
        .content.trim()
        .slice(0, 450);
      if (!passage) continue;
      const n = sources.length + 1;
      sources.push({
        entityType: "note",
        id: note.id,
        title: entityDisplayTitle(context, note) ?? note.id,
        updated: note.updated,
        number: n,
        href: studioEntityPath(route, "note", note.id),
        provenance: "application",
      });
      evidence.push({ source: n, quote: passage });
    }
    points.push({
      text: `${reason} — ${row.title} (${project}).`.slice(0, 1200),
      evidence,
    });
  }
  return {
    sources,
    points,
    total: sources.length,
    notice: `Examples only, found by what they are about: ${across ? "this and up to twelve recent readable projects" : "this project only"}, at most 3,000 membership rows and eight matching records. Total counts returned sources only. Completed work names recorded owners, not necessarily authors. Do not infer skill, availability, commitment or present eligibility. Applications are proposals, not proof. No messages sent.`,
  };
}
