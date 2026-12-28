import { SdkError } from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";

interface RecordText {
  id: string;
  entityType: string;
  updated: string;
  content: string;
  metadata?: Record<string, unknown>;
}
interface Selection {
  records: RecordText[];
  versions: Record<string, string>;
  total: number;
  clipped: boolean;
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
      "Project sources unavailable or changed. Check the linked opportunity and reopen the project.",
  });
}

/** Read every authorized page. Only the highest-scoring excerpts, not the entire collection, go to the model. */
export async function selectEvidence(
  load: (
    offset: number,
  ) => Promise<{ entities: readonly RecordText[]; total: number }>,
  request: {
    project: string;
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
  let pinned = false;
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
      const key = evidenceKey(row);
      if (Object.hasOwn(versions, key)) changed();
      versions[key] = evidenceVersion(row);
      const selected =
        row.entityType === "opportunity" && row.id === request.opportunity;
      pinned ||= selected;
      const lower = terms.length ? row.content.toLowerCase() : "";
      const hits = terms
        .map((term) => lower.indexOf(term))
        .filter((i) => i >= 0);
      const score = selected ? 100 : hits.length;
      if (ranked.length === 40 && score <= (ranked.at(-1)?.score ?? 0))
        continue;
      const limit = row.entityType === "opportunity" ? 12000 : 5000;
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
  if (request.opportunity && !pinned) changed();
  return {
    records: ranked.map((item) => item.row),
    versions,
    total,
    clipped: ranked.some((item) => item.clipped),
  };
}
