import type { RelatedAnswer } from "@brains/vault-sync";

/**
 * Related across brains: what the brains yours is connected with hold near
 * the open note. Nothing is asked while the option is off; when it is on,
 * only after 2 s on the note, and once until the note is saved. Your brain
 * asks them with the note's title and opening, never the whole note.
 */

/** How long a note is open before other brains are asked about it. */
export const OTHER_BRAINS_DWELL_MS = 2_000;

/** Another brain's entry near the note, opened by its address. */
export interface OtherBrainEntry {
  brain: string;
  /** `@brain/type/id`. */
  address: string;
  title: string;
}

/** What the other brains section shows. */
export type OtherBrainsShown =
  | {
      kind: "listed";
      entries: OtherBrainEntry[];
      /** The brains past their limits: not asked again for now. */
      busy: string[];
      /** The brains that did not answer in time. */
      notAnswering: string[];
    }
  | { kind: "says"; text: string };

/**
 * What the section shows for the brain's answer: nothing when the brain
 * could not be asked, which this brain's part of the panel already says.
 */
export function otherBrainsShown(
  answer: RelatedAnswer | undefined,
): OtherBrainsShown | undefined {
  if (answer?.status !== "ok" && answer?.status !== "no-index") {
    return undefined;
  }
  // A brain from before it could ask other brains says nothing of them.
  if (answer.others === undefined) {
    return {
      kind: "says",
      text: "Your brain is from before it could ask other brains. Update it to use this.",
    };
  }
  return {
    kind: "listed",
    entries: answer.others.flatMap((other) =>
      other.results.map((entry) => ({
        brain: other.brain,
        address: entry.address,
        title: entry.title,
      })),
    ),
    busy: answer.busy ?? [],
    notAnswering: answer.notAnswering ?? [],
  };
}

export interface OtherBrainsDeps {
  /** Whether Related across brains is on. */
  enabled(): boolean;
  /** Ask the brain about a note, across the brains it is connected with. */
  ask(path: string): Promise<RelatedAnswer | undefined>;
  /** Wait so long, in milliseconds. */
  wait(ms: number): Promise<void>;
}

interface Kept {
  /** The note's modification time when it was asked about. */
  mtime: number;
  shown: OtherBrainsShown;
}

/** Asks other brains about notes, frugally, and keeps what they answered. */
export class OtherBrainsAsking {
  private readonly deps: OtherBrainsDeps;
  private readonly kept = new Map<string, Kept>();

  constructor(deps: OtherBrainsDeps) {
    this.deps = deps;
  }

  /** Whether Related across brains is on. */
  enabled(): boolean {
    return this.deps.enabled();
  }

  /**
   * What the other brains hold near a note: what was kept while the note
   * is unsaved since, else asked once it has been open 2 s. Nothing while
   * the option is off, or when the note is no longer the one open
   * (`stillOpen`) once the wait is over.
   */
  async forNote(
    path: string,
    mtime: number,
    stillOpen: () => boolean,
  ): Promise<OtherBrainsShown | undefined> {
    if (!this.deps.enabled()) return undefined;
    const kept = this.kept.get(path);
    if (kept?.mtime === mtime) return kept.shown;
    await this.deps.wait(OTHER_BRAINS_DWELL_MS);
    if (!stillOpen() || !this.deps.enabled()) return undefined;
    const answer = await this.deps.ask(path);
    const shown = otherBrainsShown(answer);
    // Only what came from the brain is kept: one out of reach is asked again.
    if (shown) this.kept.set(path, { mtime, shown });
    return shown;
  }
}
