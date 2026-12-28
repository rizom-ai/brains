import type {
  PlaybookProgress,
  AgentActionRequest,
  AgentContextItem,
  AgentResponse,
} from "@brains/contracts";
import type { z } from "@brains/sdk/services";
import type { Logger } from "@brains/utils/logger";
import { assertValidPlaybookBody } from "./entity";
import {
  completedReviewItems,
  confirmationItems,
  contextItem,
  runsOf,
} from "./lib/agent-context";
import type {
  ManageCaller,
  ManageResult,
  playbookManageInputSchema,
} from "./lib/manage-call";
import { runProgress } from "./lib/progress";
import { RunResolver, type CallerLevel } from "./lib/run-resolver";
import type { ReviewComparisonReader } from "./lib/review-comparison";
import { changedGuideGuidance, reviewDeliveryGuidance } from "./lib/render";
import { LifecycleStarterRegistry } from "./lib/lifecycle-starters";
import { RunEngine, errorMessage, type GoalCheck } from "./lib/run-engine";
import { RunEvents } from "./lib/run-events";
import { RunLocks } from "./lib/run-locks";
import { RunStatusReader, summarizeRun } from "./lib/run-status";
import type { ParsedPlaybook } from "./parsed-playbook";
import type { PlaybooksConfig } from "./playbooks-config";
import type { PlaybookRun, PlaybookRunStore } from "./run-store";

/** A guide's own reads and answers are for its audience, wherever it is asked for. */
const PRIVATE_GUIDE =
  "Nothing was done. This guide isn't for everyone who can read this conversation. Ask for it in a private chat with this brain instead.";
const NO_CONVERSATION =
  "Nothing started. A review gives its answer in a conversation, and this request came without one. Ask for it in a private chat with this brain instead.";

/** How long an untouched run still holds back its guide's update. */
const RUN_LEFT_MS = 7 * 24 * 60 * 60 * 1000;

/** What the operations read playbooks with, and where they keep runs. */
interface PlaybookOperationsDeps {
  readonly config: PlaybooksConfig;
  readonly reviews: ReviewComparisonReader;
  readonly store: PlaybookRunStore;
  readonly goalCheck: GoalCheck;
  readonly logger: Logger;
  /** One playbook, read at every visibility, as the runner reads its definition. */
  readonly readPlaybook: (
    playbookId: string,
  ) => Promise<ParsedPlaybook | undefined>;
  /** The public playbooks, as the class listed them. */
  readonly listPlaybooks: () => Promise<ParsedPlaybook[]>;
}

/**
 * Playbook runs: starting, resuming and advancing them, their status, the
 * agent's context and actions, the evidence that moves them on, and the
 * lifecycle starters that offer them. One per package, built once its
 * runtime is reached.
 */
export class PlaybookOperations {
  private readonly store: PlaybookRunStore;
  private readonly readPlaybook: PlaybookOperationsDeps["readPlaybook"];
  private readonly readPlaybooks: PlaybookOperationsDeps["listPlaybooks"];
  readonly goalCheck: GoalCheck;
  readonly runs: RunEngine;
  private readonly resolver: RunResolver<ParsedPlaybook>;
  readonly lifecycleStarters: LifecycleStarterRegistry;
  private readonly reviews: ReviewComparisonReader;
  private readonly status: RunStatusReader;
  private readonly events: RunEvents;
  private readonly locks = new RunLocks();

  constructor(deps: PlaybookOperationsDeps) {
    this.reviews = deps.reviews;
    this.store = deps.store;
    this.goalCheck = deps.goalCheck;
    this.readPlaybook = deps.readPlaybook;
    this.readPlaybooks = deps.listPlaybooks;
    this.resolver = new RunResolver<ParsedPlaybook>({
      store: deps.store,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      isReview: (playbookId): boolean =>
        deps.reviews.definitions.has(playbookId),
    });
    this.runs = new RunEngine({
      store: deps.store,
      resolver: this.resolver,
      reviews: deps.reviews,
      goalCheck: deps.goalCheck,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      withRunLock: <T>(
        runId: string,
        operation: () => Promise<T>,
      ): Promise<T> => this.locks.withRunLock(runId, operation),
    });
    this.status = new RunStatusReader({
      config: deps.config,
      resolver: this.resolver,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
    });
    this.events = new RunEvents({
      store: deps.store,
      resolver: this.resolver,
      runs: this.runs,
      locks: this.locks,
      status: this.status,
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
    });
    this.lifecycleStarters = new LifecycleStarterRegistry({
      logger: deps.logger,
      configuredLifecycle: deps.config.lifecycle,
      triggers: deps.config.triggers,
      findRunByLifecycle: (lifecycle): Promise<PlaybookRun | undefined> =>
        deps.store.findByLifecycle(lifecycle),
      getPlaybook: (playbookId): Promise<ParsedPlaybook | undefined> =>
        this.getPlaybook(playbookId),
      listPlaybooks: (): Promise<ParsedPlaybook[]> => this.listPlaybooks(),
    });
  }

  /** A parsed playbook_manage call, as the class's tool handler ran it. */
  async manage(
    input: z.output<typeof playbookManageInputSchema>,
    caller: ManageCaller,
  ): Promise<ManageResult> {
    if (input.action === "status") {
      return this.handleStatus(input, caller);
    }
    if (input.action === "start") {
      return this.handleStart(input, caller);
    }
    return this.events.handleSendEvent(input, caller);
  }

  /**
   * Whether someone is partway through this version of a guide. Replacing it
   * would end their run. One left for a week no longer counts.
   */
  async inProgress(playbookId: string, version: string): Promise<boolean> {
    const since = new Date(Date.now() - RUN_LEFT_MS).toISOString();
    return (await this.store.list()).some(
      (run) =>
        run.playbookId === playbookId &&
        run.playbookVersion === version &&
        run.status === "active" &&
        run.updatedAt >= since,
    );
  }

  async progress(
    conversationId: string,
    level: CallerLevel,
  ): Promise<PlaybookProgress | null> {
    const resolved = await this.resolver.resolve({
      kind: "progress",
      conversationId,
      level,
    });
    if (resolved.kind !== "one" || !resolved.found.guide) return null;
    const { run, guide } = resolved.found;
    return runProgress(run, guide.body, guide.entity.metadata.title);
  }

  /** Open guides take precedence over the last completed review. */
  async agentContext(
    conversationId: string,
    level: CallerLevel,
    phase?: "confirmation",
  ): Promise<AgentContextItem[]> {
    const open = runsOf(
      await this.resolver.resolve({ kind: "context", conversationId, level }),
    );
    if (phase === "confirmation") return confirmationItems(open);
    if (open.length)
      return open.flatMap((entry) => contextItem(entry, this.reviews) ?? []);
    return completedReviewItems(
      this.resolver,
      this.reviews,
      conversationId,
      level,
    );
  }

  /** Whether this conversation has a guide open that an event could advance. */
  async hasOpenRun(
    conversationId: string,
    level: CallerLevel,
  ): Promise<boolean> {
    const open = await this.resolver.resolve({
      kind: "context",
      conversationId,
      level,
    });
    return runsOf(open).length > 0;
  }

  /** An operator's action on a conversation's run, when it is an admin's. */
  async agentAction(
    request: AgentActionRequest,
  ): Promise<AgentResponse | null> {
    return (await this.events.handleAgentAction(request)) ?? null;
  }

  private async handleStatus(
    input: {
      runId?: string | undefined;
      playbookId?: string | undefined;
      lifecycle?: string | undefined;
    },
    { conversationId, level }: ManageCaller,
  ): Promise<ManageResult> {
    try {
      if (
        input.playbookId &&
        !this.resolver.allows(level, await this.getPlaybook(input.playbookId))
      )
        return denied(PRIVATE_GUIDE);
      const { data, outdated } = await this.status.getStatus({
        ...input,
        conversationId,
        level,
      });
      const run = data.activeRun;
      const id = run?.playbookId ?? data.playbook?.id;
      const review = id && this.reviews.definitions.get(id);
      if (outdated) {
        data.guidance = changedGuideGuidance;
      } else if (review) {
        if (run?.status === "completed") {
          data.guidance =
            "If asked only whether the review is complete, say yes and name the review. Stop there. If asked to finish it or advise on outstanding work, answer from live records without starting another review. Give technical details only on explicit request.";
        } else if (run?.status === "active") {
          data.guidance = `For progress only: adapt “${review.progressExample}” to actual progress in the person's language, naming the concrete next action and why. For a recap, say where you left off from the conversation alone. No step titles, new research or recommendations for either.
To finish or resume: this supersedes a previous pause on this review. Refresh ${review.listTool}. Answer any accompanying question as part of currentState.doneWhen, even when edits are off limits. ${reviewDeliveryGuidance}`;
        } else if (!run && conversationId && !input.runId && !input.lifecycle) {
          data.guidance =
            "There is no record of this review in this conversation. If asked about progress, say just that. The definition and its starting point do not mean a review is underway.";
        }
      }
      return { success: true, data };
    } catch (error) {
      return { success: false, error: errorMessage(error) };
    }
  }

  private async handleStart(
    input: Extract<
      z.output<typeof playbookManageInputSchema>,
      { action: "start" }
    >,
    { conversationId, level }: ManageCaller,
  ): Promise<ManageResult> {
    const isReview = this.reviews.definitions.has(input.playbookId);
    if (isReview && !conversationId)
      return { success: false, code: "invalid_input", error: NO_CONVERSATION };
    // Serialize rather than sharing a pending result: a repeat and a plain
    // start for the same conversation carry different intent.
    const lockKey = JSON.stringify(["start", conversationId, input.playbookId]);
    return this.locks.withRunLock(lockKey, async (): Promise<ManageResult> => {
      const playbook = await this.getPlaybook(input.playbookId);
      if (!this.resolver.allows(level, playbook)) return denied(PRIVATE_GUIDE);
      if (!playbook) throw new Error(`Playbook not found: ${input.playbookId}`);
      assertValidPlaybookBody(playbook.body);
      const { open, completed, abandonedSince } = await this.resolver.earlier(
        input.playbookId,
        conversationId,
        level,
      );
      const resumed = open?.outdated ? undefined : open?.run;
      const last = isReview && !resumed ? completed : undefined;
      // The review's own name can only mean its last completed run here.
      const repeatAfter =
        input.repeatAfter === input.playbookId ? last?.id : input.repeatAfter;
      if (repeatAfter && repeatAfter !== last?.id) {
        return {
          success: false,
          code: "invalid_input",
          error: last
            ? `Nothing started. The last completed run of this review here is ${last.id}. Pass exactly that as repeatAfter if a fresh review was requested.`
            : "Nothing started. There is no completed run to repeat here. Leave out repeatAfter to start or continue this one.",
        };
      }
      if (last && !repeatAfter && !open && !abandonedSince) {
        // No currentState: its closing prompt would stop the tool loop and
        // replay the old ending instead of answering the new question.
        return {
          success: true,
          data: {
            completedReview: summarizeRun(last),
            guidance:
              "No new review was started. For “again”, “another” or a fresh review, call start now with repeatAfter set to completedReview.id, then read the live records and answer in chat. To finish the existing review or answer a follow-up, use the record tools directly without repeatAfter.",
          },
        };
      }
      // Its evidence belongs to steps the guide may no longer have.
      if (open?.outdated) await this.dismissOpenRun(open.run.id);
      const underway =
        resumed?.status === "active" &&
        !!conversationId &&
        resumed.conversationId === conversationId;
      const run = resumed
        ? await this.activateRun(resumed, conversationId)
        : await this.runs.createStartedRun({
            playbookId: input.playbookId,
            playbookVersion: playbook.version,
            body: playbook.body,
            lifecycle: playbook.entity.metadata.lifecycle ?? input.lifecycle,
            conversationId,
          });
      // Other runs are this conversation's own, as status reports them.
      const { data } = await this.status.getStatus({
        runId: run.id,
        conversationId,
        level,
      });
      // A step's question ends the turn word for word. Asked here before, it
      // would come back in place of a reply to the person's answer.
      const asked = underway ? data.currentState?.prompt : undefined;
      if (data.currentState && asked) delete data.currentState.prompt;
      const comparison = last && (await this.reviews.compare(last));
      if (comparison) data.sinceLastReview = comparison;
      const guidance = [
        asked &&
          `This guide was already open here and has asked: “${asked}” Treat the person's latest message as their answer and continue this step. Ask again only if they haven't answered.`,
        open?.outdated &&
          "The guide changed since the last run began, so this is a fresh start with the guide as it is now. Mention that briefly.",
        comparison
          ? this.reviews.guidance(comparison)
          : isReview &&
            "Never send an event to record a read or a recommendation. If asked for only a count, list or fact, give just that and wait. Name the item and distinguish advice from decisions already made.",
        isReview && reviewDeliveryGuidance,
      ]
        .filter(Boolean)
        .join(" ");
      if (guidance) data.guidance = guidance;
      return { success: true, data };
    });
  }

  /** Pick an open run back up; one that was only offered starts now. */
  private async activateRun(
    run: PlaybookRun,
    conversationId: string | undefined,
  ): Promise<PlaybookRun> {
    return this.locks.withRunLock(run.id, async () => {
      const current = (await this.store.findById(run.id)) ?? run;
      if (current.status !== "offered") return current;
      return this.store.upsert({
        ...current,
        status: "active",
        ...(conversationId ? { conversationId } : {}),
        ...(current.startedAt ? {} : { startedAt: new Date().toISOString() }),
      });
    });
  }

  private async dismissOpenRun(runId: string): Promise<void> {
    await this.locks.withRunLock(runId, async () => {
      const run = await this.store.findById(runId);
      if (run?.status === "active" || run?.status === "offered")
        await this.store.upsert({ ...run, status: "dismissed" });
    });
  }

  private async listPlaybooks(): Promise<ParsedPlaybook[]> {
    return this.readPlaybooks();
  }

  private async getPlaybook(
    playbookId: string,
  ): Promise<ParsedPlaybook | undefined> {
    return this.readPlaybook(playbookId);
  }
}

function denied(error: string): ManageResult {
  return { success: false, code: "permission_denied", error };
}
