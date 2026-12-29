import { parseEntryAddress } from "@brains/utils/entry-address";
import { SdkError } from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";

interface RecordText {
  id: string;
  entityType: string;
  updated: string;
  content: string;
  /** As people read it. */
  title?: string | undefined;
  metadata?: Record<string, unknown>;
  incomplete?: boolean | undefined;
}
interface Selection {
  applications: Set<string>;
  linked: string[];
  records: RecordText[];
  versions: Record<string, string>;
  total: number;
  clipped: boolean;
  /** The id of the opportunity asked about, however it was named. */
  opportunity?: string | undefined;
}
export function evidenceKey(
  row: Pick<RecordText, "entityType" | "id">,
): string {
  return sha256Hex(JSON.stringify([row.entityType, row.id]));
}
export function evidenceVersion(row: RecordText): string {
  return sha256Hex(
    JSON.stringify([row.updated, row.content, row.metadata?.["status"]]),
  );
}
function changed(): never {
  throw new SdkError("invalid_input", {
    publicMessage:
      "The records of this project are changing right now. Ask again in a moment.",
  });
}
/** Whether two titles are the same to a person. */
export function sameTitle(one: string | undefined, other: string): boolean {
  const said = (title: string): string =>
    title.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return one !== undefined && said(one) === said(other);
}
interface Named {
  id: string;
  title: string;
}
/** The one they mean: by its id, or by a title only one has. */
export function oneNamed(
  asked: string,
  known: readonly Named[],
  refusal: { none: string; other: string; several: string },
): string {
  const exact = known.find(({ id }) => id === asked);
  if (exact) return exact.id;
  const same = known.filter(({ title }) => sameTitle(title, asked));
  const [only] = same;
  if (only && same.length === 1) return only.id;
  const listed = (rows: readonly Named[]): string =>
    rows
      .slice(0, 20)
      .map(({ id, title }) => `"${title.slice(0, 160)}" (${id})`)
      .join(", ");
  throw new SdkError("invalid_input", {
    publicMessage: same.length
      ? `${refusal.several} ${listed(same)}`
      : known.length
        ? `${refusal.other} ${listed(known)}`
        : refusal.none,
  });
}

/** Read every authorized page. Only the highest-scoring excerpts, not the entire collection, go to the model. */
export async function selectEvidence(
  load: (
    offset: number,
  ) => Promise<{ entities: readonly RecordText[]; total: number }>,
  request: {
    mode?: string;
    targetType?: string | undefined;
    /** By its id or its title. */
    opportunity?: string | undefined;
    focus?: string | undefined;
  },
  signal: AbortSignal,
): Promise<Selection> {
  const terms = [
    ...new Set(request.focus?.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []),
  ].slice(0, 12);
  const ranked: Array<{ row: RecordText; score: number; clipped: boolean }> =
    [];
  const versions: Record<string, string> = {};
  let total: number | undefined;
  let offset = 0;
  const calls: Named[] = [];
  let incomplete = false;
  const targetType = request.targetType ?? "opportunity";
  const applications = new Set<string>();
  const linked = new Set<string>();
  do {
    signal.throwIfAborted();
    const page = await load(offset);
    total ??= page.total;
    if (
      total !== page.total ||
      page.entities.length > 100 ||
      offset + page.entities.length > total ||
      (!page.entities.length && offset < total)
    )
      changed();
    for (const row of page.entities) {
      if (row.incomplete) incomplete = true;
      const key = evidenceKey(row);
      if (Object.hasOwn(versions, key)) changed();
      versions[key] = evidenceVersion(row);
      const links = row.metadata?.["applications"];
      if (row.entityType === "opportunity" && Array.isArray(links))
        for (const link of links) {
          const ref =
            typeof link === "string" ? parseEntryAddress(link) : undefined;
          if (ref && !ref.brain) {
            applications.add(evidenceKey({ entityType: ref.type, id: ref.id }));
            if (ref.type === "note" && linked.size < 12) linked.add(ref.id);
          }
        }
      if (
        request.mode === "precedent" &&
        !["review", "decision", "insight", "opportunity", "playbook"].includes(
          row.entityType,
        )
      )
        continue;
      const title =
        row.entityType === targetType ? (row.title ?? row.id) : undefined;
      if (title !== undefined) calls.push({ id: row.id, title });
      const selected =
        title !== undefined &&
        request.opportunity !== undefined &&
        (row.id === request.opportunity ||
          sameTitle(title, request.opportunity));
      const lower = terms.length ? row.content.toLowerCase() : "";
      const hits = terms
        .map((term) => lower.indexOf(term))
        .filter((i) => i >= 0);
      const score = selected
        ? row.id === request.opportunity
          ? 101
          : 100
        : hits.length;
      if (ranked.length === 40 && score <= (ranked.at(-1)?.score ?? 0))
        continue;
      const limit = selected || row.entityType === "opportunity" ? 12000 : 5000;
      const start =
        hits.length && row.content.length > limit
          ? Math.max(
              0,
              Math.min(row.content.length - limit, Math.min(...hits) - 500),
            )
          : 0;
      const content = row.content.slice(start, start + limit);
      ranked.push({
        row: { ...row, content },
        score,
        clipped: content !== row.content,
      });
      ranked.sort((a, b) => b.score - a.score);
      if (ranked.length > 40) ranked.pop();
    }
    offset += page.entities.length;
  } while (offset < total);
  const opportunity =
    request.opportunity === undefined
      ? undefined
      : oneNamed(request.opportunity, calls, {
          none: `No ${targetType} you can read is linked to this project.`,
          other: `No linked ${targetType} has that name. Linked to this project are:`,
          several: `More than one linked ${targetType} is called that:`,
        });
  return {
    opportunity,
    applications,
    linked: [...linked],
    records: ranked.map((item) => item.row),
    versions,
    total,
    clipped: incomplete || ranked.some((item) => item.clipped),
  };
}
