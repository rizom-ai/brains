import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  serviceRuntime,
  withJobHandlers,
  withWebRoutes,
  ownerCapability,
  type OwnerCapability,
} from "@brains/sdk/internal/service-runtime";
import { summaryConfigSchema } from "./schemas/summary-config";
import { summary } from "./summary-entity";
import { actionItem, decision, insight } from "./memory-entities";
import { summaryListTemplate } from "./templates/summary-list";
import { summaryDetailTemplate } from "./templates/summary-detail";
import { channelActionItemsTemplate } from "./templates/channel-action-items";
import { channelCommentsTemplate } from "./templates/channel-comments";
import { channelDecisionsTemplate } from "./templates/channel-decisions";
import { summaryDataSource } from "./datasources/summary-datasource";
import { registerActionItemsWidget } from "./lib/widgets/action-items";
import { registerDecisionsWidget } from "./lib/widgets/decisions";
import { registerInsightsWidget } from "./lib/widgets/insights";
import { registerRecentConversationMemoryWidget } from "./lib/widgets/recent-memory-register";
import { registerConversationMemoryAgentContext } from "./lib/agent-context-provider";
import { registerMemoryEvalHandlers } from "./lib/eval-handlers";
import { flattenMemoryIds } from "./lib/flat-memory-ids";
import {
  channelPickupJobHandler,
  registerChannelActionItems,
} from "./lib/channel-pickup/register";
import { memoryContextOf } from "./lib/memory-context";
import {
  MEMORY_WORKSPACE_ID,
  memoryList,
  readMemory,
  registerMemoryWorkspace,
} from "./lib/studio/memory-workspace";
import { SUMMARY_PLUGIN_ID } from "./lib/constants";
import { OPEN_IN_MEMORY } from "./lib/channel-pickup/notice-inbox";
import { commentRoomsContract } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/**
 * Conversation memory: summaries, decisions and action items, read into
 * the agent's context for its turn, shown on the Dashboard and rendered by
 * the summary templates; and action items picked up from the brain's
 * configured chat spaces, announced in the space and taken back on Undo.
 * Installed under the conversation-memory class's plugin id, so its
 * templates, data source, job, evals, widgets and runtime state keep their
 * conversation-memory names.
 */
const memoryService = withJobHandlers<
  typeof summaryConfigSchema,
  OwnerCapability
>(
  defineServicePlugin(
    {
      id: SUMMARY_PLUGIN_ID,
      config: summaryConfigSchema,
      entities: [summary, decision, insight, actionItem],
      setup: (setupContext): OwnerCapability => {
        const runtime = serviceRuntime(setupContext);
        const { ownerAutomation, memoryVisibility, captureInsights } =
          setupContext.config;
        const gate = ownerCapability(runtime, {
          surface: {
            kind: "capability",
            id: "channel-pickup",
            title: "Shared space memory",
            group: "Memory",
            description:
              "Pick up decisions and action items from shared conversations.",
            resume:
              "Chat recording and pending notices continue while paused. The next message or catch-up can include messages from the pause.",
          },
          policy: ownerAutomation,
          scope: `New items are ${memoryVisibility}. ${captureInsights ? "Includes insights." : "Insights are off."}`,
        });
        const context = memoryContextOf(runtime);
        for (const [name, template] of Object.entries({
          "summary-list": summaryListTemplate,
          "summary-detail": summaryDetailTemplate,
          "channel-action-items": channelActionItemsTemplate,
          "channel-decisions": channelDecisionsTemplate,
          "channel-comments": channelCommentsTemplate,
        })) {
          runtime.template(name, template);
        }
        runtime.dataSource(
          summaryDataSource(runtime.logger.child("SummaryDataSource")),
        );

        // Moved once the startup import has every stored file's entity in place.
        runtime.listen(SYSTEM_CHANNELS.startupContentSettled, async () => {
          const moved = await flattenMemoryIds(context.entityService);
          if (moved > 0) {
            runtime.logger.info(
              `Moved ${moved} action items and decisions to flat ids`,
            );
          }
        });

        registerChannelActionItems(runtime, context, {
          enabled: gate.enabled,
          visibility: setupContext.config.memoryVisibility,
          captureInsights: setupContext.config.captureInsights,
        });

        // A room about an entry is read only by a brain that proposes comments.
        runtime.answer(commentRoomsContract, async () => ({
          read:
            setupContext.config.captureComments === true &&
            (await gate.enabled()),
        }));

        registerActionItemsWidget(runtime, context);
        registerDecisionsWidget(runtime);
        registerInsightsWidget(runtime);
        registerRecentConversationMemoryWidget(runtime);

        registerConversationMemoryAgentContext(runtime, context);

        registerMemoryEvalHandlers(runtime, context);

        // Studio runs in the web process, which alone has a ready phase.
        let memoryPage = false;
        /** Set once Studio has Memory; an untold notice's item links to it. */
        let memoryUrl: string | undefined;
        if (!runtime.executionOnly) {
          runtime.inboxFollowUpKind({
            kind: OPEN_IN_MEMORY,
            label: "Open in Memory",
            priority: 12,
            mode: "declared",
            permissionLevel: "trusted",
            contextSchema: z.object({
              channel: z.string().min(1),
              selected: z.string().min(1),
            }),
            applies: () => memoryUrl !== undefined,
            resolve: ({ context: place }) =>
              memoryUrl && place
                ? {
                    href: `${memoryUrl}?${new URLSearchParams(place).toString()}`,
                  }
                : undefined,
          });
        }
        runtime.ready(async () => {
          memoryUrl = await registerMemoryWorkspace(runtime, context);
          memoryPage = memoryUrl !== undefined;
        });
        setupContext.lifecycle.onCleanup(async () => {
          if (!memoryPage) return;
          await runtime.studio.unregister(MEMORY_WORKSPACE_ID);
          memoryPage = false;
          memoryUrl = undefined;
        });
        return gate;
      },
    },
    {
      // Memory, as Studio's page reads it.
      operations: (context) => {
        const memory = memoryContextOf(serviceRuntime(context));
        return [
          memoryList.bind(context, ({ caller, input }) =>
            readMemory(memory, caller, input),
          ),
        ];
      },
    },
  ),
  (slotContext) => {
    const runtime = serviceRuntime(slotContext);
    return [
      channelPickupJobHandler(runtime, memoryContextOf(runtime), {
        enabled: slotContext.state.enabled,
        visibility: slotContext.config.memoryVisibility,
        captureInsights: slotContext.config.captureInsights,
        captureComments: slotContext.config.captureComments,
      }),
    ];
  },
);
export const conversationMemoryPackage: ServicePackageDefinition<
  typeof summaryConfigSchema
> = withWebRoutes<typeof summaryConfigSchema, OwnerCapability>(
  memoryService,
  ({ state }) => state.routes(),
);

export default conversationMemoryPackage;
