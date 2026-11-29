import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  SYSTEM_CHANNELS,
  serviceRuntime,
  withJobHandlers,
} from "@brains/sdk/internal/service-runtime";
import { summaryConfigSchema } from "./schemas/summary-config";
import { summary } from "./summary-entity";
import { actionItem, decision, insight } from "./memory-entities";
import { summaryListTemplate } from "./templates/summary-list";
import { summaryDetailTemplate } from "./templates/summary-detail";
import { channelActionItemsTemplate } from "./templates/channel-action-items";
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
  registerMemoryWorkspace,
} from "./lib/studio/memory-workspace";
import { SUMMARY_PLUGIN_ID } from "./lib/constants";

/**
 * Conversation memory: summaries, decisions and action items, read into
 * the agent's context for its turn, shown on the Dashboard and rendered by
 * the summary templates; and action items picked up from the brain's
 * configured chat spaces, announced in the space and taken back on Undo.
 * Installed under the conversation-memory class's plugin id, so its
 * templates, data source, job, evals, widgets and runtime state keep their
 * conversation-memory names.
 */
export const conversationMemoryPackage: ServicePackageDefinition<
  typeof summaryConfigSchema
> = withJobHandlers(
  defineServicePlugin({
    id: SUMMARY_PLUGIN_ID,
    config: summaryConfigSchema,
    entities: [summary, decision, insight, actionItem],
    setup: (setupContext): Record<never, never> => {
      const runtime = serviceRuntime(setupContext);
      const context = memoryContextOf(runtime);
      for (const [name, template] of Object.entries({
        "summary-list": summaryListTemplate,
        "summary-detail": summaryDetailTemplate,
        "channel-action-items": channelActionItemsTemplate,
        "channel-decisions": channelDecisionsTemplate,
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
        visibility: setupContext.config.memoryVisibility,
        captureInsights: setupContext.config.captureInsights,
      });

      registerActionItemsWidget(runtime, context);
      registerDecisionsWidget(runtime, context);
      registerInsightsWidget(runtime, context);
      registerRecentConversationMemoryWidget(runtime, context);

      registerConversationMemoryAgentContext(runtime, context);

      registerMemoryEvalHandlers(runtime, context);

      // Studio runs in the web process, which alone has a ready phase.
      let memoryPage = false;
      runtime.ready(async () => {
        memoryPage =
          (await registerMemoryWorkspace(runtime, context)) !== undefined;
      });
      setupContext.lifecycle.onCleanup(async () => {
        if (!memoryPage) return;
        await runtime.studio.unregister(MEMORY_WORKSPACE_ID);
        memoryPage = false;
      });
      return {};
    },
  }),
  (slotContext) => {
    const runtime = serviceRuntime(slotContext);
    return [
      channelPickupJobHandler(runtime, memoryContextOf(runtime), {
        visibility: slotContext.config.memoryVisibility,
        captureInsights: slotContext.config.captureInsights,
      }),
    ];
  },
);

export default conversationMemoryPackage;
