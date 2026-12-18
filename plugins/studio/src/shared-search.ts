import { z } from "@brains/utils/zod";
import type { StudioRequestAccess } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import {
  shareableTypes,
  sharedText,
  sharedSummary,
  type SharedRecord,
} from "./record-sharing";
import type { StudioContext } from "./studio-context";

export interface SharedSearch {
  query: string;
  mode: "keyword" | "semantic";
}
const searchSchema: z.ZodType<SharedSearch> = z.strictObject({
  query: z.string().max(200).trim().min(1),
  mode: z.enum(["keyword", "semantic"]),
});
export interface SharedHit extends SharedRecord {
  snippet: string;
}

interface Candidate {
  record: SharedRecord;
  contentHash: string;
  text: string;
}

/** All words must occur in the visible title or body. Prefer the phrase. */
function keywordScore({ record, text }: Candidate, query: string): number {
  const title = record.title.toLowerCase();
  if (title === query) return 4;
  if (title.includes(query)) return 3;
  const body = text.toLowerCase();
  if (body.includes(query)) return 2;
  return query
    .split(" ")
    .every((word) => title.includes(word) || body.includes(word))
    ? 1
    : 0;
}

function snippet(text: string, query: string): string {
  const lower = text.toLowerCase();
  const phrase = lower.indexOf(query);
  const position =
    phrase >= 0
      ? phrase
      : (query
          .split(" ")
          .map((word) => lower.indexOf(word))
          .find((index) => index >= 0) ?? 0);
  const start = Math.max(0, position - 55);
  const end = start + 220;
  return `${start ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}

/** No general search, FTS statistics or role-visible candidates. Even the
 * embedding provider sees only projections this person can already read. */
export async function searchSharedRecords(
  context: StudioContext,
  request: Request,
  access: StudioRequestAccess,
  requireAccess: (request: Request) => Promise<StudioRequestAccess | Response>,
): Promise<Response> {
  const input = searchSchema.safeParse(await request.json().catch(() => null));
  if (!input.success || new URL(request.url).search)
    return jsonResponse({ error: "Invalid shared search" }, 400);
  const { mode } = input.data;
  const query = input.data.query.replace(/\s+/g, " ");
  const needle = query.toLowerCase();
  const { userId } = access.principal;
  try {
    const sharing = context.entitySharing();
    const granted = await sharing.received(access.principal, shareableTypes);
    const extracted: Candidate[] = [];
    for (const { entity, grantId } of granted) {
      request.signal.throwIfAborted();
      const record = sharedSummary(context, entity, grantId);
      if (!record) continue;
      const body = await sharedText(context, entity);
      extracted.push({
        record,
        contentHash: entity.contentHash,
        text: body.replace(/\s+/g, " ").trim(),
      });
    }
    if (!extracted.length) return jsonResponse({ userId, records: [] });
    // Extraction and scoring can each outlive the session, the original
    // grant or the file. Check before provider input and before disclosure.
    const recheck = async (): Promise<
      ((value: Candidate) => boolean) | Response
    > => {
      request.signal.throwIfAborted();
      const fresh = await requireAccess(request);
      if (fresh instanceof Response) return fresh;
      if (
        fresh.principal.userId !== userId ||
        fresh.principal.personId !== access.principal.personId
      )
        return jsonResponse({ error: "Session changed" }, 401);
      const current = new Map(
        (await sharing.received(fresh.principal, shareableTypes)).map(
          ({ grantId, entity }) => [grantId, entity],
        ),
      );
      return ({ record, contentHash }) => {
        const entity = current.get(record.grantId);
        return (
          entity?.contentHash === contentHash &&
          entity.updated === record.updated
        );
      };
    };
    let candidates = extracted;
    if (mode === "semantic") {
      const authorized = await recheck();
      if (authorized instanceof Response) return authorized;
      candidates = extracted.filter(authorized);
      if (!candidates.length) return jsonResponse({ userId, records: [] });
    }
    const scores =
      mode === "keyword"
        ? candidates.map((candidate) => keywordScore(candidate, needle))
        : await sharing.textSimilarity(
            query,
            candidates.map(({ record, text }) =>
              text
                ? { title: record.title, content: text }
                : { content: record.title },
            ),
            request.signal,
            async () => {
              const current = await recheck();
              return (
                !(current instanceof Response) && candidates.every(current)
              );
            },
          );
    if (!scores)
      return jsonResponse(
        { error: "Search by meaning is unavailable. Try keywords." },
        503,
      );

    const authorized = await recheck();
    if (authorized instanceof Response) return authorized;
    const records = candidates
      .flatMap((candidate, index) => {
        const score = scores[index] ?? 0;
        if (!(score > 0) || !authorized(candidate)) return [];
        return [{ ...candidate, score }];
      })
      .sort(
        (a, b) =>
          b.score - a.score || b.record.updated.localeCompare(a.record.updated),
      )
      .map(({ record, text }): SharedHit => ({
        ...record,
        snippet: snippet(text, needle),
      }));
    return jsonResponse({ userId, records });
  } catch {
    // Extraction and embedding errors may quote the query or private source text.
    return jsonResponse(
      { error: "Shared search is unavailable. Try again." },
      503,
    );
  }
}
