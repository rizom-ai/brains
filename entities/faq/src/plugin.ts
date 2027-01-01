import {
  askedBeforeContract,
  publishedQuestionsContract,
} from "@brains/contracts";
import { automationPolicySchema } from "@brains/contracts/owner-capability";
import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  conversationGuestMessageAddedChannel,
  conversationMessageAddedChannel,
  embeddingReadyChannel,
  entityRenamedChannel,
  serviceRuntime,
  withJobHandlers,
  withWebRoutes,
  ownerCapability,
  type OwnerCapability,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { groupRecordsOf } from "@brains/sdk/internal/interface-runtime";
import { faq } from "./faq-entity";
import { faqDataSource, fetchFaqSection } from "./datasources/faq-datasource";
import {
  faqCaptureJob,
  type FaqCaptureDeps,
  type FaqCaptureJobData,
} from "./handlers/faq-capture-handler";
import {
  faqReconcileJob,
  type FaqReconcileJobData,
} from "./handlers/faq-reconcile-handler";
import { SAME_QUESTION_DISTANCE } from "./lib/faq-store";
import { answerAskedBefore } from "./lib/asked-before";
import { capturedReplyStore } from "./lib/captured-replies";
import { registerFaqEvalHandlers } from "./lib/eval-handlers";
import { followSourceRename } from "./lib/source-rename";
import { getTemplates } from "./templates/faq-section";

export const faqConfigSchema: z.ZodObject<{
  ownerAutomation: z.ZodOptional<typeof automationPolicySchema>;
  enabled: z.ZodDefault<z.ZodBoolean>;
  sameQuestionDistance: z.ZodDefault<z.ZodNumber>;
}> = z.object({
  ownerAutomation: automationPolicySchema.optional(),
  /** Capture Q&A from chats. Off: no subscription, no jobs, no AI calls. */
  enabled: z.boolean().default(true),
  /** Largest cosine distance at which two FAQs ask the same question. */
  sameQuestionDistance: z
    .number()
    .min(0)
    .max(1)
    .default(SAME_QUESTION_DISTANCE),
});

export type FaqConfig = z.output<typeof faqConfigSchema>;
export type FaqConfigInput = z.input<typeof faqConfigSchema>;

/** The capture deps over the package's runtime, as the class built them. */
function captureDeps(
  runtime: ServiceRuntime,
  config: FaqConfig,
): FaqCaptureDeps {
  return {
    entityService: {
      getEntity: runtime.entityReads.getEntity,
      updateEntity: runtime.entityWrites.updateEntity,
      getEntityMutationReceipt:
        runtime.entityMutations.getEntityMutationReceipt,
      getEntityWriteSnapshot: runtime.entityMutations.getEntityWriteSnapshot,
      applyEntityMutationOnce: runtime.entityMutations.applyEntityMutationOnce,
    },
    replies: capturedReplyStore(runtime.classRuntimeState),
    searchWithDistances: runtime.entityReads.searchWithDistances,
    sameQuestionDistance: config.sameQuestionDistance,
    conversations: runtime.conversations,
    ai: runtime.ai,
    logger: runtime.logger,
  };
}

/** What a reply's subscriptions do, enabled, in the processes the class heard them. */
function listenForReplies(
  runtime: ServiceRuntime,
  gate: OwnerCapability,
): void {
  // A refused enqueue is retried until the queue admits it (retries):
  // these events are not delivered again, so a dropped job is never made.

  // A FAQ becomes findable by meaning once its embedding exists; that is
  // when a duplicate captured moments earlier can be folded away. The
  // embedding is made where the job runs, so that process queues the fold.
  runtime.listen(
    embeddingReadyChannel,
    async ({ payload: ready }) => {
      if (ready.entityType !== faq.type) return;
      // A quiet rewrite restated the FAQ: it was findable before, and was
      // folded or kept then.
      if (ready.restated) return;
      const data: FaqReconcileJobData = { entityId: ready.entityId };
      await runtime.retries.run(
        () => runtime.jobs.enqueue({ type: "faq-reconcile", data }),
        "queue a FAQ fold",
      );
    },
    { mode: "execution" },
  );
  if (runtime.executionOnly) return;

  // Only public turns are captured: an operator asking about their own
  // brain is not a question a FAQ answers. Replies without a recorded
  // permission level have no known visibility and are never captured. In a
  // public channel the turn is public, but the asker may still be an operator.
  // An answer to a guest from what is kept for their group stays the group's.
  runtime.listen(
    conversationMessageAddedChannel,
    async ({ payload: reply }) => {
      if (
        reply.role !== "assistant" ||
        reply.metadata?.["userPermissionLevel"] !== "public" ||
        (reply.metadata["actorPermissionLevel"] ?? "public") !== "public" ||
        groupRecordsOf(reply).length > 0 ||
        !(await gate.enabled())
      )
        return;
      // The reply is the newest message now, so the count is its position.
      const position = await runtime.conversations.countMessages(
        reply.conversationId,
      );
      const data: FaqCaptureJobData = {
        conversationId: reply.conversationId,
        messageId: reply.messageId,
        userPermissionLevel: "public",
        position,
      };
      await runtime.retries.run(
        () => runtime.jobs.enqueue({ type: "faq-capture", data }),
        "queue a FAQ capture",
      );
    },
  );

  // A site visitor's reply answered a public turn, so its FAQ is a public
  // draft the owner reviews before anything is published.
  runtime.listen(
    conversationGuestMessageAddedChannel,
    async ({ payload: reply }) => {
      if (reply.role !== "assistant" || !(await gate.enabled())) return;
      const data: FaqCaptureJobData = {
        conversationId: reply.conversationId,
        messageId: reply.messageId,
        userPermissionLevel: "public",
        position: reply.position,
      };
      await runtime.retries.run(
        () => runtime.jobs.enqueue({ type: "faq-capture", data }),
        "queue a FAQ capture",
      );
    },
  );
}

/**
 * FAQs captured from chats: a public turn's reusable question and answer
 * becomes a draft the owner publishes from the Inbox, a repeated question
 * counts against the FAQ that asks it, and a duplicate drafted moments
 * apart folds into it once both can be found by meaning. A guest's
 * question a published FAQ answers is answered from it. Installed under
 * the faq class's plugin id, so its jobs, template and data source keep
 * their faq: names.
 */
const faqService: ServicePackageDefinition<typeof faqConfigSchema> =
  withJobHandlers<typeof faqConfigSchema, OwnerCapability>(
    defineServicePlugin({
      id: "faqs",
      config: faqConfigSchema,
      entities: [faq],
      setup: (context): OwnerCapability => {
        const runtime = serviceRuntime(context);
        const { config } = context;
        const gate = ownerCapability(runtime, {
          surface: {
            kind: "capability",
            id: "faq-capture",
            title: "FAQ drafts",
            group: "Knowledge",
            description: "Turn reusable answers from public chats into drafts.",
            resume:
              "Only new replies trigger capture. Published answers and duplicate checks stay available while paused.",
          },
          policy: config.ownerAutomation,
          allowed: config.enabled,
          scope: "Review each public draft in the Inbox before publishing.",
        });
        for (const [name, template] of Object.entries(getTemplates())) {
          runtime.template(name, template);
        }
        runtime.dataSource(faqDataSource);
        if (!runtime.executionOnly) {
          runtime.answer(publishedQuestionsContract, () =>
            fetchFaqSection(
              { query: { limit: 12 } },
              {
                entityService: runtime.entityReads,
                publishedOnly: true,
              },
            ),
          );
        }
        registerFaqEvalHandlers({
          context: runtime,
          sameQuestionDistance: config.sameQuestionDistance,
        });
        // A FAQ keeps citing an entry that was renamed, captured or not.
        // Execution listeners run once, in the process that made the change.
        runtime.listen(
          entityRenamedChannel,
          async ({ payload }) => {
            await followSourceRename(
              {
                entityService: {
                  listEntities: runtime.entityReads.listEntities,
                  getEntity: runtime.entityReads.getEntity,
                  updateEntity: runtime.entityWrites.updateEntity,
                },
                logger: runtime.logger,
              },
              payload,
            );
          },
          { mode: "execution" },
        );
        if (!config.enabled) return gate;
        // A visitor's question a published FAQ already answers is answered
        // from it before the model is asked; the web process answers.
        if (!runtime.executionOnly) {
          const deps = captureDeps(runtime, config);
          runtime.answer(askedBeforeContract, ({ request }) =>
            answerAskedBefore(deps, request),
          );
        }
        listenForReplies(runtime, gate);
        return gate;
      },
    }),
    (context) => {
      const runtime = serviceRuntime(context);
      const deps = captureDeps(runtime, context.config);
      return [
        faqCaptureJob(deps, context.state.enabled),
        faqReconcileJob({
          entityService: {
            getEntity: runtime.entityReads.getEntity,
            updateEntity: runtime.entityWrites.updateEntity,
            getEntityWriteSnapshot:
              runtime.entityMutations.getEntityWriteSnapshot,
            foldEntity: runtime.entityMutations.foldEntity,
          },
          searchWithDistances: runtime.entityReads.searchWithDistances,
          sameQuestionDistance: context.config.sameQuestionDistance,
          ai: runtime.ai,
        }),
      ];
    },
  );
export const faqPackage: ServicePackageDefinition<typeof faqConfigSchema> =
  withWebRoutes<typeof faqConfigSchema, OwnerCapability>(
    faqService,
    ({ state }) => state.routes(),
  );

export default faqPackage;
