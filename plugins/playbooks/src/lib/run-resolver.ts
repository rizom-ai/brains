/**
 * Run Resolver
 *
 * Decides which run a turn, a write, a context request, a progress view or a
 * tool call belongs to. Every one of them asks here, so they agree on what a
 * conversation holds, on whom a guide is for, and on not guessing: a request
 * that fits several runs equally is answered with all of them, never with
 * the one the store happens to list first.
 */

import type { AgentContextPermissionLevel } from "@brains/contracts";
import { hasPermission } from "@brains/sdk/internal/service-runtime";
import type { PlaybookBody, PlaybookState } from "../entity";
import type { PlaybookRun, PlaybookRunStore } from "../run-store";
import {
  getState,
  playbookStepKey,
  proofMatchesWrite,
  type PlaybookWrite,
} from "./run-machine";

/** What everyone who reads the answer may see; in private, the asker's own. */
export type CallerLevel = AgentContextPermissionLevel;

/** The slice of a stored guide that decides who a run is for and what proves it. */
export interface RunGuide {
  version: string;
  body: PlaybookBody;
  entity: { metadata: { title: string; audience: CallerLevel } };
}

export interface ResolvedRun<TGuide extends RunGuide = RunGuide> {
  run: PlaybookRun;
  /** Absent when the guide was deleted or no longer parses. */
  guide: TGuide | undefined;
  /** The run's current step, unless the guide changed since it started. */
  state: PlaybookState | undefined;
  /** The guide changed, or is gone: this run can only be closed. */
  outdated: boolean;
}

export type RunResolution<TGuide extends RunGuide = RunGuide> =
  | { kind: "none" }
  | { kind: "one"; found: ResolvedRun<TGuide> }
  | { kind: "several"; found: ResolvedRun<TGuide>[] };

/** The runs a turn's successful guide calls named. */
export interface TurnTargets {
  started: ReadonlySet<string>;
  checked: ReadonlySet<string>;
}

export type RunRequest =
  /** A saved answer: only the run it names, or the only one there is. */
  | {
      kind: "reply";
      conversationId: string;
      level: CallerLevel;
      targets: TurnTargets;
    }
  /** A saved record: the run whose current step it proves. */
  | {
      kind: "write";
      level: CallerLevel;
      write: PlaybookWrite;
      conversationId?: string | undefined;
      runId?: string | undefined;
      /** The step a person chose on the approval. */
      step?: string | undefined;
    }
  /** Every open run the model should know of. */
  | { kind: "context"; conversationId: string; level: CallerLevel }
  /** The one guide to show: a review waits in the background. */
  | { kind: "progress"; conversationId: string; level: CallerLevel }
  /** An event: the named run, or the one waiting at the step it came from. */
  | {
      kind: "event";
      level: CallerLevel;
      conversationId?: string | undefined;
      runId?: string | undefined;
      fromState?: string | undefined;
    }
  | {
      kind: "status";
      level: CallerLevel;
      conversationId?: string | undefined;
      runId?: string | undefined;
      playbookId?: string | undefined;
      lifecycle?: string | undefined;
    };

/** What starting a guide has to know of its earlier runs in this place. */
export interface EarlierRuns<TGuide extends RunGuide = RunGuide> {
  open: ResolvedRun<TGuide> | undefined;
  completed: PlaybookRun | undefined;
  /** A run begun after the last completed one was closed before it finished. */
  abandonedSince: boolean;
}

interface RunResolverDeps<TGuide extends RunGuide> {
  store: Pick<PlaybookRunStore, "list" | "findById">;
  getPlaybook: (playbookId: string) => Promise<TGuide | undefined>;
  /** Whether a guide is a review, which waits until someone returns to it. */
  isReview: (playbookId: string) => boolean;
}

const isOpen = ({ run }: ResolvedRun): boolean =>
  run.status === "active" || run.status === "offered";

export class RunResolver<TGuide extends RunGuide = RunGuide> {
  private readonly deps: RunResolverDeps<TGuide>;

  constructor(deps: RunResolverDeps<TGuide>) {
    this.deps = deps;
  }

  /** A guide that cannot be read could be for anyone, so only admins see its runs. */
  allows(level: CallerLevel, guide: RunGuide | undefined): boolean {
    return hasPermission(level, guide?.entity.metadata.audience ?? "admin");
  }

  async resolve(request: RunRequest): Promise<RunResolution<TGuide>> {
    switch (request.kind) {
      case "reply":
        return this.forReply(request);
      case "write":
        return this.forWrite(request);
      case "context":
        return resolution(
          (await this.readable(request)).filter(isOpen).sort(newestFirst),
        );
      case "progress":
        return this.forProgress(request);
      case "event":
        return this.forEvent(request);
      case "status":
        return this.forStatus(request);
    }
  }

  /** The runs of one guide in one conversation, or outside every one. */
  async earlier(
    playbookId: string,
    conversationId: string | undefined,
    level: CallerLevel,
  ): Promise<EarlierRuns<TGuide>> {
    const runs = (await this.readable({ level })).filter(
      ({ run }) =>
        run.playbookId === playbookId && run.conversationId === conversationId,
    );
    const completed = latest(
      runs.filter(({ run }) => run.status === "completed"),
    )?.run;
    return {
      open: latest(runs.filter(isOpen)),
      completed,
      abandonedSince: runs.some(
        ({ run }) =>
          run.status === "dismissed" &&
          (run.startedAt ?? run.updatedAt) >= (completed?.completedAt ?? ""),
      ),
    };
  }

  /** The other runs a caller may hear of beside the one they asked about. */
  async others(
    conversationId: string | undefined,
    level: CallerLevel,
    except: string | undefined,
  ): Promise<PlaybookRun[]> {
    return (await this.readable({ conversationId, level }))
      .map(({ run }) => run)
      .filter(({ id }) => id !== except);
  }

  private async forReply(
    request: Extract<RunRequest, { kind: "reply" }>,
  ): Promise<RunResolution<TGuide>> {
    const live = (await this.readable(request)).filter(isLive);
    const { started, checked } = request.targets;
    // A start is authoritative; otherwise a named status read can identify a
    // resumption. With neither, only a sole live run can be meant.
    const named = started.size ? started : checked;
    if (named.size > 1) return { kind: "none" };
    return resolution(
      named.size ? live.filter(({ run }) => named.has(run.id)) : live,
    );
  }

  private async forWrite(
    request: Extract<RunRequest, { kind: "write" }>,
  ): Promise<RunResolution<TGuide>> {
    const { runId, conversationId, level, step, write } = request;
    if (!runId && !conversationId) return { kind: "none" };
    const live = (
      runId
        ? await this.named(runId, level)
        : await this.readable({ conversationId, level })
    ).filter(isLive);
    if (step)
      return resolution(
        live.filter(({ run }) => playbookStepKey(run) === step),
      );
    // Save only does not add the detour to the guide's history. A later step
    // must not treat that note as something the guide had saved.
    const open = live.filter(({ state }) => !state?.verifyWrite);
    const proven = open.filter(({ state }) =>
      state?.provenBy?.some((proof) => proofMatchesWrite(proof, write)),
    );
    if (proven.length) return resolution(proven);
    // A step that names no proof is judged on whatever the run records.
    const judged = open.filter(
      ({ state }) => state?.doneWhen.length && !state.provenBy,
    );
    if (judged.length) return resolution(judged);
    return live.length === 1 ? resolution(open) : { kind: "none" };
  }

  private async forProgress(
    request: Extract<RunRequest, { kind: "progress" }>,
  ): Promise<RunResolution<TGuide>> {
    const runs = await this.readable(request);
    const active = runs.filter(({ run }) => run.status === "active");
    if (!active.length) {
      const last = latest(runs);
      return resolution(
        last?.run.status === "completed" && !last.outdated ? [last] : [],
      );
    }
    const live = active.filter(isLive);
    const guides = live.filter(
      ({ run }) => !this.deps.isReview(run.playbookId),
    );
    return resolution(guides.length ? guides : live);
  }

  private async forEvent(
    request: Extract<RunRequest, { kind: "event" }>,
  ): Promise<RunResolution<TGuide>> {
    const { runId, conversationId, level, fromState } = request;
    if (runId) return resolution(await this.named(runId, level));
    if (!conversationId) return { kind: "none" };
    const open = (await this.readable({ conversationId, level })).filter(
      isOpen,
    );
    const waiting = open.filter(({ run }) => run.currentState === fromState);
    return resolution(waiting.length === 1 ? waiting : open);
  }

  /**
   * An explicit run id alone, or else the guide or lifecycle in the
   * conversation, then the same anywhere. Open runs go before closed ones.
   * An id no run has finds nothing, unless it is a guide's own name: that
   * can only mean the guide's latest run.
   */
  private async forStatus(
    request: Extract<RunRequest, { kind: "status" }>,
  ): Promise<RunResolution<TGuide>> {
    const { runId, conversationId, playbookId, lifecycle, level } = request;
    if (runId) {
      const named = await this.named(runId, level);
      if (named.length) return resolution(named);
      if (playbookId && playbookId !== runId) return { kind: "none" };
    }
    const guideId = playbookId ?? runId;
    if (!conversationId && !guideId && !lifecycle) return { kind: "none" };
    const matching = (await this.readable({ conversationId, level })).filter(
      ({ run }) =>
        (!guideId || run.playbookId === guideId) &&
        (!lifecycle || run.lifecycle === lifecycle),
    );
    const open = matching.filter(isOpen);
    // Nothing named, so nothing tells several open runs apart.
    if (!guideId && !lifecycle && open.length > 1) return resolution(open);
    const found = latest(open) ?? latest(matching);
    return resolution(found ? [found] : []);
  }

  private async named(
    runId: string,
    level: CallerLevel,
  ): Promise<ResolvedRun<TGuide>[]> {
    const run = await this.deps.store.findById(runId);
    return run ? this.withGuides([run], level) : [];
  }

  private async readable(scope: {
    level: CallerLevel;
    conversationId?: string | undefined;
  }): Promise<ResolvedRun<TGuide>[]> {
    const { conversationId, level } = scope;
    const runs = await this.deps.store.list();
    return this.withGuides(
      conversationId
        ? runs.filter((run) => run.conversationId === conversationId)
        : runs,
      level,
    );
  }

  private async withGuides(
    runs: PlaybookRun[],
    level: CallerLevel,
  ): Promise<ResolvedRun<TGuide>[]> {
    const ids = [...new Set(runs.map(({ playbookId }) => playbookId))];
    const guides = new Map(
      await Promise.all(
        ids.map(async (id) => [id, await this.deps.getPlaybook(id)] as const),
      ),
    );
    return runs.flatMap((run) => {
      const guide = guides.get(run.playbookId);
      if (!this.allows(level, guide)) return [];
      const outdated = guide?.version !== run.playbookVersion;
      return [
        {
          run,
          guide,
          state:
            guide && !outdated
              ? getState(guide.body, run.currentState)
              : undefined,
          outdated,
        },
      ];
    });
  }
}

/** A run that evidence can still move on. */
function isLive({ run, state }: ResolvedRun): boolean {
  return run.status === "active" && state !== undefined;
}

function resolution<TGuide extends RunGuide>(
  found: ResolvedRun<TGuide>[],
): RunResolution<TGuide> {
  const [only] = found;
  if (!only) return { kind: "none" };
  return found.length === 1
    ? { kind: "one", found: only }
    : { kind: "several", found };
}

function newestFirst(a: ResolvedRun, b: ResolvedRun): number {
  return (b.run.completedAt ?? b.run.updatedAt).localeCompare(
    a.run.completedAt ?? a.run.updatedAt,
  );
}

function latest<TGuide extends RunGuide>(
  runs: ResolvedRun<TGuide>[],
): ResolvedRun<TGuide> | undefined {
  return [...runs].sort(newestFirst)[0];
}
