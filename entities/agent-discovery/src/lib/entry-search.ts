import type {
  EntrySearchAcrossBrainsResponse,
  EntrySearchResponse,
  entrySearchAcrossBrainsContract,
} from "@brains/contracts";
import { formatEntryAddress } from "@brains/utils/entry-address";
import type { z } from "@brains/utils/zod";

/**
 * Searching the brains this brain is connected with: which are asked, in
 * parallel, and what each answer comes to. Pure; the plugin supplies the
 * directory, the transport and the clock.
 */

/** How long one brain is given to answer a search, in milliseconds. */
export const ENTRY_SEARCH_TIMEOUT_MS = 5_000;

type SearchAcrossRequest = z.output<
  (typeof entrySearchAcrossBrainsContract)["schema"]
>;

/** What one brain is asked: only the words typed, and how many. */
interface BrainSearch {
  brain: string;
  query: string;
  limit?: number;
  publicOnly?: boolean;
}

export interface EntrySearchAcrossDeps {
  /** The approved, non-archived brains, by domain. */
  connected(): Promise<string[]>;
  /** One brain's answer, or undefined when nothing could ask it. */
  search(request: BrainSearch): Promise<EntrySearchResponse | undefined>;
  timeoutMs: number;
  /** Milliseconds since the epoch. */
  now(): number;
  /** Until when each brain that said busy is left alone, by domain. */
  busyUntil: Map<string, number>;
}

/** What one brain's search came to. */
type Outcome =
  | { kind: "answered"; brain: string; answer: EntrySearchAnswered }
  | { kind: "not-answering" | "busy" | "silent"; brain: string };

type EntrySearchAnswered = Extract<EntrySearchResponse, { status: "found" }>;

/** Refusals that mean the brain does not search, or not for this one. */
const SILENT_REFUSALS = new Set(["not_offered"]);

function normalized(domain: string): string {
  return domain.trim().toLowerCase();
}

/** One brain's answer, or nothing once its time is up. */
async function withinTime(
  deps: EntrySearchAcrossDeps,
  request: BrainSearch,
): Promise<EntrySearchResponse | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), deps.timeoutMs);
  });
  try {
    return await Promise.race([
      deps.search(request).catch(() => undefined),
      timedOut,
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function searchOne(
  deps: EntrySearchAcrossDeps,
  brain: string,
  request: SearchAcrossRequest,
): Promise<Outcome> {
  if ((deps.busyUntil.get(brain) ?? 0) > deps.now()) {
    return { kind: "busy", brain };
  }
  const answer = await withinTime(deps, {
    brain,
    query: request.query,
    ...(request.limit !== undefined && { limit: request.limit }),
    // What a brain shares with this one is for those who may see what it
    // shares; anyone else hears only what it shows anyone.
    ...(request.userPermissionLevel === "public" && { publicOnly: true }),
  });
  if (answer === undefined) return { kind: "not-answering", brain };
  if (answer.status === "found") return { kind: "answered", brain, answer };
  if (answer.status === "not-found") return { kind: "silent", brain };
  if (answer.code === "busy") {
    deps.busyUntil.set(
      brain,
      deps.now() + (answer.retryAfterSeconds ?? 3_600) * 1_000,
    );
    return { kind: "busy", brain };
  }
  return SILENT_REFUSALS.has(answer.code)
    ? { kind: "silent", brain }
    : { kind: "not-answering", brain };
}

/**
 * Search the connected brains for the words a person typed: every one, or
 * those of them named. Each answers with its own entries, named by their
 * address; one slow to answer or failing is named as not answering, one past
 * its limits as busy and left alone until its time is up, and one that does
 * not search is left out.
 */
export async function searchAcrossBrains(
  deps: EntrySearchAcrossDeps,
  request: SearchAcrossRequest,
): Promise<EntrySearchAcrossBrainsResponse> {
  const connected = (await deps.connected()).map(normalized);
  const named =
    request.brains === "all"
      ? connected
      : request.brains
          .map(normalized)
          .filter((brain) => connected.includes(brain));
  const outcomes = await Promise.all(
    [...new Set(named)].map((brain) => searchOne(deps, brain, request)),
  );
  return {
    others: outcomes
      .filter((outcome) => outcome.kind === "answered")
      .map(({ brain, answer }) => ({
        brain,
        results: answer.results.map((entry) => ({
          address: formatEntryAddress({
            brain,
            type: entry.entityType,
            id: entry.id,
          }),
          title: entry.title,
          ...(entry.excerpt !== undefined && { excerpt: entry.excerpt }),
          ...(entry.url !== undefined && { url: entry.url }),
          score: entry.score,
        })),
      })),
    notAnswering: outcomes
      .filter((outcome) => outcome.kind === "not-answering")
      .map(({ brain }) => brain),
    busy: outcomes
      .filter((outcome) => outcome.kind === "busy")
      .map(({ brain }) => brain),
  };
}
