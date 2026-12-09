import type {
  EntrySearchAcrossBrainsResponse,
  EntrySearchResponse,
  EntrySearchVector,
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

/**
 * What one brain is asked: only the words typed, and how many, with the
 * vector of exactly those words when this brain could make one.
 */
interface BrainSearch {
  brain: string;
  query: string;
  limit?: number;
  publicOnly?: boolean;
  vector?: EntrySearchVector;
}

export interface EntrySearchAcrossDeps {
  /** The approved, non-archived brains, by domain. */
  connected(): Promise<string[]>;
  /** One brain's answer, or undefined when nothing could ask it. */
  search(request: BrainSearch): Promise<EntrySearchResponse | undefined>;
  /**
   * The vector of exactly these words, as this brain's search embeds them;
   * none when it indexes no meaning.
   */
  embed(query: string): Promise<EntrySearchVector | undefined>;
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

/** What a call comes to, or nothing if it fails or its time is up. */
async function withinTime<T>(
  timeoutMs: number,
  call: () => Promise<T | undefined>,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), timeoutMs);
  });
  try {
    return await Promise.race([call().catch(() => undefined), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether a brain that said busy is still left alone. */
function leftAlone(deps: EntrySearchAcrossDeps, brain: string): boolean {
  return (deps.busyUntil.get(brain) ?? 0) > deps.now();
}

async function searchOne(
  deps: EntrySearchAcrossDeps,
  brain: string,
  request: SearchAcrossRequest,
  vector: EntrySearchVector | undefined,
): Promise<Outcome> {
  if (leftAlone(deps, brain)) return { kind: "busy", brain };
  const answer = await withinTime(deps.timeoutMs, () =>
    deps.search({
      brain,
      query: request.query,
      ...(request.limit !== undefined && { limit: request.limit }),
      // What a brain shares with this one is for those who may see what it
      // shares; anyone else hears only what it shows anyone.
      ...(request.userPermissionLevel === "public" && { publicOnly: true }),
      ...(vector && { vector }),
    }),
  );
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
 *
 * When any brain is to be asked, the words are embedded once, here, and the
 * vector goes to every brain beside them, so a brain on the same model
 * embeds nothing. It is the vector of exactly the words sent, never of a
 * note. When embedding fails or is slow, the words go alone.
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
  const brains = [...new Set(named)];
  const vector = brains.some((brain) => !leftAlone(deps, brain))
    ? await withinTime(deps.timeoutMs, () => deps.embed(request.query))
    : undefined;
  const outcomes = await Promise.all(
    brains.map((brain) => searchOne(deps, brain, request, vector)),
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
