import {
  clipPublicMessage,
  agentActionContract,
  agentContextContract,
  replyDraftContract,
  lifecycleStarterRegistrationContract,
  playbookSeedContract,
  type PlaybookSeed,
  type PlaybookSeedResult,
  playbookProgressContract,
} from "@brains/contracts";
import {
  SdkError,
  defineServicePlugin,
  z,
  type EntityReader,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  entityCreatedChannel,
  entityUpdatedChannel,
  firstPartyTool,
  internalFullScope,
  serviceRuntime,
  type ServiceRuntime,
  conversationMessageAddedChannel,
} from "@brains/sdk/internal/service-runtime";
import { parseMarkdown } from "@brains/utils/markdown";
import { playbookEntity, playbookFrontmatterSchema } from "./entity";
import { buildInstructions } from "./lib/render";
import { ReviewComparisonReader } from "./lib/review-comparison";
import { playbookStatusResponseSchema } from "./lib/status";
import { errorMessage, type GoalCheck } from "./lib/run-engine";
import { createJudgeGoalCheck } from "./judge-goal-check";
import { lifecycleStartersContract } from "./lifecycle-starters-contract";
import { parsedPlaybook, type ParsedPlaybook } from "./parsed-playbook";
import {
  PlaybookOperations,
  playbookManageInputSchema,
  type ManageResult,
} from "./playbook-operations";
import { playbooksConfigSchema } from "./playbooks-config";
import inboxReview from "../content/playbook/inbox-review.md" with { type: "text" };
import opportunityReview from "../content/playbook/opportunity-review.md" with { type: "text" };
import boardReview from "../content/playbook/board-review.md" with { type: "text" };

const reviews = [
  {
    plugin: "unified-inbox",
    id: "inbox-review",
    listTool: "unified-inbox_list",
    record: "action-item",
    markdown: inboxReview,
    progressExample:
      "Not yet. We still need to check what's urgent and what can wait.",
    intent: "prioritize what deserves attention now and what can wait",
  },
  {
    plugin: "opportunity",
    id: "opportunity-review",
    listTool: "opportunity-agenda_list",
    record: "opportunity",
    markdown: opportunityReview,
    progressExample:
      "Not yet. We still need to weigh how well each opportunity fits against the time it would take to apply.",
    intent:
      "choose which opportunities, grants or applications are worth pursuing or investing more time in. In means already pursuing, not committed to drafting or submitted",
  },
  {
    plugin: "action-board",
    id: "board-review",
    listTool: "action-board_list",
    record: "action-item",
    markdown: boardReview,
    progressExample:
      "Not yet. We still need to check what's blocked and decide what to tackle first.",
    intent:
      "assess whether the team will deliver on commitments and what is at risk",
  },
] as const;

export type {
  LifecyclePlaybookConfig,
  LifecyclePlaybookConfigInput,
  LifecycleStartersResponse,
  PlaybookStarter,
} from "./lib/lifecycle-starters";
export type {
  GoalCheck,
  GoalCheckInput,
  GoalCheckResult,
} from "./lib/run-engine";
import {
  PlaybookRunStore,
  playbookRunEvidenceSchema,
  playbookRunSchema,
} from "./run-store";

const manageInputSchema = {
  action: z.enum(["status", "start", "send-event"]),
  runId: z.string().min(1).optional(),
  repeatAfter: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Only for an explicit request to run a completed review again. Copy the completed run ID from status. Omit for first starts and all follow-ups.",
    ),
  playbookId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "The playbook's stable slug/id. REQUIRED for action=start. For action=status, this field is REQUIRED whenever the user's request names a specific playbook; omit only when the user asks for conversation-wide status without naming one.",
    ),
  lifecycle: z.string().min(1).optional(),
  event: z
    .string()
    .min(1)
    .optional()
    .describe(
      "For send-event, copy a listed valid event or operator action. A review answer needs no event.",
    ),
  fromState: z.string().min(1).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
};

/**
 * A readable answer for input the action union rejects, so the model can
 * correct its call instead of reading a raw Zod issue list.
 */
function formatManageInputError(input: unknown, error: z.ZodError): string {
  const provided = z.looseObject({ action: z.string() }).safeParse(input);
  const issues = error.issues.map((issue) => {
    const field = issue.path.join(".");
    const [key] = issue.path;
    if (
      provided.success &&
      issue.path.length === 1 &&
      typeof key === "string" &&
      provided.data[key] === undefined
    ) {
      return `${field} is required for action=${provided.data.action}`;
    }
    return field ? `${field}: ${issue.message}` : issue.message;
  });
  return `Invalid playbook_manage input: ${issues.join("; ")}.`;
}

export type { PlaybookStatusResponse } from "./lib/status";

const goalCheckTransitionSchema = z
  .object({
    event: z.string().min(1),
    target: z.string().min(1),
    operatorAction: z.boolean().optional(),
    label: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    operatorDescription: z.string().min(1).optional(),
  })
  .strict();

const goalCheckStateSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    instructions: z.array(z.string().min(1)),
    requiredDetails: z.array(z.string().min(1)).default([]),
    doneWhen: z.array(z.string().min(1)).default([]),
    transitions: z.array(goalCheckTransitionSchema).default([]),
  })
  .passthrough();

const goalCheckInputSchema = z
  .object({
    run: playbookRunSchema,
    state: goalCheckStateSchema,
    goal: z.array(z.string().min(1)),
    evidence: z.array(playbookRunEvidenceSchema).default([]),
  })
  .strict();

/** What a test hands the package in place of the brain's judge. */
export interface PlaybooksPackageDeps {
  goalCheck?: GoalCheck | undefined;
}

/** With no guide open there is nothing to advance, so no event is offered. */
const {
  event: _event,
  fromState: _fromState,
  context: _context,
  ...startInputSchema
} = manageInputSchema;
const turnInputSchema = {
  ...startInputSchema,
  action: z.enum(["status", "start"]),
};

const PLAYBOOK_MANAGE_DESCRIPTION =
  "Named status rule: action=status MUST include playbookId whenever the user's request names a specific playbook; for example, an onboarding playbook status request requires playbookId=onboarding. Omit playbookId only for a conversation-wide status request that names no playbook. Manage playbook runs with an action discriminator: status gets compact lifecycle/run state, start starts or resumes a run. Use action=status whenever the user asks for a playbook's status, lifecycle, run state, current step, or valid events, even if you believe no run is active or the playbook is unavailable; use the tool to verify instead of answering from memory. After meaningful tool actions, use the reported current state as source of truth. Reply checks advance automatically: deliver the work in chat. Say it is finished only when activeRun.status is completed; otherwise say what is left to do. For the full authored workflow, use system_get with entityType=playbook and the returned playbook.id.";

const PLAYBOOK_EVENT_DESCRIPTION =
  " send-event advances an open run with a valid event. Never send one to record a read or finish a reply. Do not send an extra NEXT after runtime evidence already advanced the run. Always pass fromState set to the current state id you are acting on.";

/**
 * The playbooks package: the playbook type, which it stewards, and the
 * runs that walk one, through the playbook_manage tool, the agent's
 * context and actions, and the evidence the conversation and the brain's
 * entities give. A test may hand it a goal check in place of the brain's
 * judge.
 */
export function createPlaybooksPackage(
  deps: PlaybooksPackageDeps = {},
): ServicePackageDefinition<typeof playbooksConfigSchema> {
  return defineServicePlugin(
    {
      id: "playbooks",
      config: playbooksConfigSchema,
      entities: [playbookEntity],
      // One set of runs and locks per package, built once its runtime is
      // reached: every slot shares it.
      setup: ({ config }) => {
        let operations: PlaybookOperations | undefined;
        return {
          operations: (
            runtime: ServiceRuntime,
            entities: EntityReader,
          ): PlaybookOperations => {
            operations ??= new PlaybookOperations({
              config,
              store: new PlaybookRunStore(runtime.classRuntimeState),
              reviews: new ReviewComparisonReader(
                runtime,
                new Map(reviews.map((review) => [review.id, review])),
              ),
              goalCheck: deps.goalCheck ?? createJudgeGoalCheck(runtime),
              logger: runtime.logger,
              readPlaybook: async (
                playbookId,
              ): Promise<ParsedPlaybook | undefined> => {
                const record = await entities.get(playbookEntity, playbookId);
                return record ? parsedPlaybook(record) : undefined;
              },
              // The public playbooks: the ones anyone may read.
              listPlaybooks: async (): Promise<ParsedPlaybook[]> => {
                const open = new Set(
                  (
                    await runtime.entityReads.listEntities({
                      entityType: "playbook",
                      options: { filter: { visibilityScope: "public" } },
                    })
                  ).map(({ id }) => id),
                );
                return (await entities.list(playbookEntity)).flatMap(
                  (record) => {
                    if (!open.has(record.id)) return [];
                    const playbook = parsedPlaybook(record);
                    return playbook ? [playbook] : [];
                  },
                );
              },
            });
            return operations;
          },
        };
      },
    },
    {
      instructions: ({ config }) => buildInstructions(config.lifecycle),
      subscriptions: (context) => {
        const runtime = serviceRuntime(context);
        const { entities } = context;
        const playbooks = context.state.operations(runtime, entities);

        runtime.evalHandler("goalCheck", async (input) =>
          playbooks.goalCheck.evaluate(goalCheckInputSchema.parse(input)),
        );

        // Built-in and contributed guides share the same no-overwrite rule.
        const seed = async (
          request: PlaybookSeed,
        ): Promise<PlaybookSeedResult> => {
          // Any stored record with the id, as the class looked: one whose
          // metadata no longer validates is still the owner's.
          const existing = await runtime.entityReads.getEntity({
            entityType: playbookEntity.type,
            id: request.id,
            visibilityScope: internalFullScope(
              "bundled playbook seed existence check",
            ),
          });
          if (existing) return { created: false };
          // Handed in whole, as an import hands a file: the record states
          // what the bundled file states, its defaults included, in its order.
          const document = parseMarkdown(request.markdown);
          await entities.create(playbookEntity, {
            id: request.id,
            content: request.markdown,
            contentForm: "document",
            metadata: playbookFrontmatterSchema.parse(document.frontmatter),
          });
          return { created: true };
        };
        runtime.answer(playbookSeedContract, ({ request }) => seed(request));
        runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
          for (const review of reviews) {
            if (runtime.hasPlugin(review.plugin)) await seed(review);
          }
        });
        runtime.answer(
          lifecycleStarterRegistrationContract,
          async ({ request, sender }) =>
            playbooks.lifecycleStarters.register(request, sender),
        );
        runtime.answer(lifecycleStartersContract, async ({ request }) => ({
          starters: await playbooks.lifecycleStarters.resolveStarters(request),
        }));
        runtime.answer(agentContextContract, async ({ request }) => ({
          items: await playbooks.agentContext(
            request.conversationId,
            request.userPermissionLevel,
            request.phase,
          ),
        }));
        runtime.answer(replyDraftContract, async ({ request }) => ({
          missing:
            (await playbooks.runs.missingFromDraft({
              conversationId: request.conversationId,
              level: request.userPermissionLevel,
              turn: request.turn,
              content: request.reply,
              asked: {
                request: request.question,
                precedingMessage: request.precedingMessage,
              },
            })) ?? null,
        }));
        runtime.answer(playbookProgressContract, async ({ request }) =>
          request.userPermissionLevel === "admin"
            ? playbooks.progress(
                request.conversationId,
                request.userPermissionLevel,
              )
            : null,
        );
        runtime.answer(agentActionContract, async ({ request }) =>
          playbooks.agentAction(request),
        );

        runtime.listen(
          conversationMessageAddedChannel,
          async ({ payload, sender }) => {
            await playbooks.runs.recordAssistantReplyEvidence(sender, payload);
          },
        );
        // Observed: an entity the worker writes for a run is evidence too.
        runtime.listen(
          entityCreatedChannel,
          async ({ payload }) => {
            await playbooks.runs.recordEntityEventEvidence("created", payload);
          },
          { mode: "observe" },
        );
        runtime.listen(
          entityUpdatedChannel,
          async ({ payload }) => {
            await playbooks.runs.recordEntityEventEvidence("updated", payload);
          },
          { mode: "observe" },
        );
        return [];
      },
      tools: (context) => {
        const runtime = serviceRuntime(context);
        const playbooks = context.state.operations(runtime, context.entities);
        const reviewNames = reviews
          .filter(({ plugin }) => runtime.hasPlugin(plugin))
          .map(
            ({ id, intent }) =>
              `${id.replaceAll("-", " ")} → playbookId=${id}: ${intent}`,
          );
        const reviewStarts = reviewNames.length
          ? `To finish or resume a review, or explain how it works, use action=status with its playbookId, never action=start. For a new review of the person's own live work records, call action=start first. These judgments can request one implicitly: ${reviewNames.join("; ")}. Follow the guide and open the individual records it calls for, not just summaries. Don't start for lists, counts, facts or when the user declines. For general advice, a separate question or another person's choices, answer directly without review tools or record lookups. Acting on advice is NOT a new review: for edits, decisions and corrections use the record's own tools directly, even after the review completes. `
          : "";
        return [
          firstPartyTool(
            {
              name: "playbook_manage",
              description:
                reviewStarts +
                PLAYBOOK_MANAGE_DESCRIPTION +
                PLAYBOOK_EVENT_DESCRIPTION,
              input: z.object(manageInputSchema),
              output: playbookStatusResponseSchema,
              permission: "admin",
              sideEffects: "writes",
              execute: async ({ input }) => {
                const parsed = playbookManageInputSchema.safeParse(input);
                if (!parsed.success) {
                  throw new SdkError("invalid_input", {
                    publicMessage: clipPublicMessage(
                      formatManageInputError(input, parsed.error),
                    ),
                  });
                }
                const call = runtime.toolCall();
                const result = await playbooks
                  .manage(parsed.data, {
                    conversationId: call?.conversationId,
                    level: call?.userPermissionLevel ?? "public",
                  })
                  .catch((error: unknown): ManageResult => ({
                    success: false,
                    error: errorMessage(error),
                  }));
                if (!result.success) {
                  // The class answered the reason, which the agent acts on.
                  throw new SdkError(result.code ?? "handler_failed", {
                    publicMessage: clipPublicMessage(result.error),
                  });
                }
                return result.data;
              },
            },
            {
              bareName: true,
              // In a shared place it answers at the place's own level, so it
              // can say why a guide does not run there.
              keepsToPlace: true,
              turnView: async ({ conversationId, callerLevel }) =>
                (await playbooks.hasOpenRun(conversationId, callerLevel))
                  ? undefined
                  : {
                      description: reviewStarts + PLAYBOOK_MANAGE_DESCRIPTION,
                      inputSchema: turnInputSchema,
                    },
              agentRequest: ({ action, playbookId, repeatAfter }) => {
                if (action !== "start" || !repeatAfter) return undefined;
                const review = reviews.find(({ id }) => id === playbookId);
                if (!review) return undefined;
                const target = review.id.replace("-", " ");
                return `Is the person asking to perform another ${target} now? Accept a request to repeat it in any language, including “run it again from scratch” without naming it, or a plain yes to an offer to repeat it. If reviews are named, consider only the clause about the ${target}; a quote asking to repeat a different review is invalid. Return met=false for finishing or resuming the existing one, asking whether to repeat it, hypothetical changes, progress checks or further advice.`;
              },
            },
          ),
        ];
      },
    },
  );
}

const playbooksPackage: ServicePackageDefinition<typeof playbooksConfigSchema> =
  createPlaybooksPackage();

export default playbooksPackage;
