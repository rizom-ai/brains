import { defineDashboardWidget } from "@brains/sdk/services";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  getPublicationPipelineSnapshot,
  publicationPipelineSnapshotSchema,
  type PublicationPipelineSnapshot,
} from "../pipeline-snapshot";
import type { ProviderRegistry } from "../provider-registry";
import type { QueueManager } from "../queue-manager";
import type { RetryTracker } from "../retry-tracker";
import type { PipelineContext } from "./pipeline-context";

export type PipelineWidgetData = PublicationPipelineSnapshot;

export interface RegisterDashboardWidgetDeps {
  providerRegistry: ProviderRegistry;
  queueManager: QueueManager;
  retryTracker: RetryTracker;
}

const publicationPipelineWidget = defineDashboardWidget({
  id: "publication-pipeline",
  title: "Publication Pipeline",
  group: "publishing",
  placement: "primary",
  priority: 100,
  permission: "admin",
  data: publicationPipelineSnapshotSchema,
  digest: ({ data }) => {
    const inFlight = data.summary.queued + data.summary.generating;
    const pipelineValue =
      inFlight === 0
        ? "idle"
        : `${data.summary.queued} queued · ${data.summary.generating} generating`;
    const reviewValue = [
      `${data.summary.draft} drafts`,
      ...(data.summary.failed > 0 ? [`${data.summary.failed} failed`] : []),
      ...(data.summary.unconfirmed > 0
        ? [`${data.summary.unconfirmed} may have gone out`]
        : []),
    ].join(" · ");
    return {
      items: [
        {
          label: "Pipeline",
          value: pipelineValue,
          ...(inFlight > 0 ? { tone: "warn" } : {}),
        },
        {
          label: "Awaiting review",
          value: reviewValue,
          ...(data.summary.needsOperator > 0 ? { tone: "warn" } : {}),
        },
        {
          label: "Published",
          value: String(data.summary.published),
          tone: "good",
        },
      ],
      attention: data.summary.needsOperator,
    };
  },
  view: ({ data }) => ({
    blocks: [
      {
        type: "stats",
        items: [
          { label: "Queued", value: data.summary.queued },
          { label: "Generating", value: data.summary.generating },
          {
            label: "Awaiting review",
            value: data.summary.needsOperator,
            tone: data.summary.needsOperator > 0 ? "warn" : "neutral",
          },
          { label: "Published", value: data.summary.published, tone: "good" },
        ],
      },
      {
        type: "list",
        id: "publication-failures",
        empty: "No publication failures.",
        items: data.failures.slice(0, 3).map((failure) => ({
          id: `${failure.entityType}:${failure.entityId}`,
          title: failure.title,
          description: failure.error,
          badges: [
            {
              label: `${failure.retryCount} retries`,
              tone: "error",
            },
          ],
        })),
      },
      {
        type: "links",
        items: [
          {
            label: "Open queue",
            target: { launch: { target: "publishing" } },
          },
        ],
      },
    ],
  }),
});

/**
 * The Publishing tab's pipeline widget, drawn from the canonical snapshot
 * at the viewer's scope; the runtime registers it once every plugin has,
 * never in a worker.
 */
export function registerDashboardWidget(
  runtime: Pick<ServiceRuntime, "dashboardWidget">,
  context: PipelineContext,
  deps: RegisterDashboardWidgetDeps,
): void {
  runtime.dashboardWidget({
    definition: publicationPipelineWidget,
    load: ({ visibilityScope, signal }) => {
      signal.throwIfAborted();
      return getPublicationPipelineSnapshot(
        context,
        deps.providerRegistry,
        deps.queueManager,
        deps.retryTracker,
        { visibilityScope },
      );
    },
  });
}
