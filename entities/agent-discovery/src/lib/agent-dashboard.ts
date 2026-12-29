import { z } from "@brains/utils/zod";
import {
  AGENT_NETWORK_KINDS,
  agentNetworkWidgetDataSchema,
  buildAgentNetworkWidgetData,
} from "./agent-network-widget";
import { selectSkillFilterValues } from "./agent-network-rows";
import { buildProximityMapData } from "./proximity-map-data";
import {
  proximityCenterLabel,
  proximityMapDataSchema,
} from "./proximity-map-schema";
import {
  AgentProximityWidget,
  askNetworkScript,
  askNetworkStyles,
} from "../widgets/proximity-map";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  defineDashboardWidget,
  type DashboardOperatorViewBlock,
} from "@brains/sdk/services";
import type { AgentContext } from "./agent-context";

const agentNetworkDashboardDataSchema = agentNetworkWidgetDataSchema.extend({
  canInvite: z.boolean(),
});

const agentNetworkWidget = defineDashboardWidget({
  id: AGENT_NETWORK_WIDGET_ID,
  title: "Agent Network",
  group: "network",
  placement: "secondary",
  priority: 15,
  permission: "public",
  data: agentNetworkDashboardDataSchema,
  digest: ({ data }) => ({
    items: [
      { label: "Agents", value: String(data.counts.agents) },
      { label: "Skills", value: String(data.counts.skills) },
    ],
  }),
  view: ({ data }) => ({
    blocks: [
      {
        type: "tabs",
        id: "network-views",
        label: "Browse the agent network",
        defaultTab: "agents",
        tabs: [
          {
            id: "agents",
            label: "Agents",
            count: data.counts.agents,
            blocks: [
              {
                type: "list",
                id: "agents",
                empty: "Nothing to show yet.",
                filter: {
                  label: "Filter agents by kind",
                  defaultValue: "all",
                  options: AGENT_NETWORK_KINDS.map((kind) => ({
                    value: kind,
                    label: kind,
                    count: data.agents[kind].length,
                  })),
                },
                items: data.agents.all.map((agent) => ({
                  id: agent.id,
                  title: agent.name,
                  description: agent.description,
                  ...(agent.home &&
                    agent.status === "approved" && {
                      link: { external: agent.home },
                    }),
                  tags: agent.tags,
                  filterValues: [agent.kind],
                  ...(agent.status === "discovered"
                    ? { badges: [{ label: "review", tone: "warn" }] }
                    : agent.status === "approved"
                      ? { badges: [{ label: "approved", tone: "good" }] }
                      : { badges: [{ label: "archived", tone: "neutral" }] }),
                  ...(data.canInvite && agent.status === "approved"
                    ? {
                        links: [
                          {
                            label: "Invite person",
                            target: {
                              launch: {
                                target: "admin-peer-invite",
                                peerId: agent.id,
                                displayName:
                                  agent.name.split(" · ", 1)[0] ?? agent.name,
                              },
                            },
                          },
                        ],
                      }
                    : {}),
                })),
              },
            ],
          },
          {
            id: "skills",
            label: "Skills",
            count: data.counts.skills,
            blocks: [
              {
                type: "list",
                id: "network-skills",
                empty: "Nothing to show yet.",
                filter: {
                  label: "Filter skills by tag",
                  defaultValue: "all",
                  options: [
                    {
                      value: "all",
                      label: "all",
                      count: data.counts.skills,
                    },
                    ...data.skillFilters.map(
                      (
                        filter,
                      ): {
                        value: string;
                        label: string;
                        count: number;
                        emphasis?: "gap" | undefined;
                      } => ({
                        value: filter.tag,
                        label: filter.tag,
                        count: filter.count,
                        ...(filter.variant === "gap"
                          ? { emphasis: "gap" }
                          : {}),
                      }),
                    ),
                  ],
                },
                items: data.skills.map((skill) => ({
                  id: skill.id,
                  title: skill.name,
                  description: skill.description,
                  tags: skill.tags,
                  filterValues: selectSkillFilterValues(
                    skill.tags,
                    data.skillFilters,
                  ),
                  badges: [
                    {
                      label: skill.sourceLabel,
                      tone: skill.sourceType === "brain" ? "good" : "neutral",
                    },
                  ],
                })),
              },
            ],
          },
        ],
      },
    ],
  }),
});
import {
  AGENT_NETWORK_WIDGET_ID,
  AGENT_PROXIMITY_WIDGET_ID,
} from "./constants";

function proximityTone(
  status: "approved" | "archived" | "discovered",
): "good" | "warn" | "neutral" {
  if (status === "approved") return "good";
  if (status === "discovered") return "warn";
  return "neutral";
}

function pendingProximityBlocks(count: number): DashboardOperatorViewBlock[] {
  return count > 0
    ? [
        {
          type: "notice",
          tone: "neutral",
          text: `${count} agent(s) are pending semantic indexing.`,
        },
      ]
    : [];
}

const agentProximityWidget = defineDashboardWidget({
  id: AGENT_PROXIMITY_WIDGET_ID,
  title: "Agent Proximity",
  group: "network",
  placement: "primary",
  priority: 35,
  permission: "public",
  data: proximityMapDataSchema,
  digest: ({ data }) => ({
    items: [
      { label: "Agents", value: String(data.nodes.length) },
      { label: "Clusters", value: String(data.clusters.length) },
      { label: "Pending", value: String(data.pendingCount) },
    ],
  }),
  view: ({ data }) => {
    const relationships = [
      ...data.clusters.flatMap((cluster) =>
        cluster.links.map(
          (
            link,
          ): {
            sourceId: string;
            targetId: string;
            tone: "good";
          } => ({
            sourceId: link.sourceId,
            targetId: link.targetId,
            tone: "good",
          }),
        ),
      ),
      ...data.sightings.flatMap((sighting) =>
        sighting.viaIds.map(
          (
            viaId,
          ): {
            sourceId: string;
            targetId: string;
            tone: "warn";
          } => ({
            sourceId: viaId,
            targetId: sighting.id,
            tone: "warn",
          }),
        ),
      ),
    ];
    return {
      blocks: [
        {
          type: "spatial",
          layout: "radial",
          id: "agent-proximity",
          label: "Agent proximity map",
          description:
            data.center.kind === "identity"
              ? "Agents placed by how close their work is to this brain's."
              : "Agents placed around the middle of the network until this brain's own place is indexed.",
          centerLabel: proximityCenterLabel(data.center),
          centerKind: data.center.kind,
          points: [
            ...data.nodes.map((node) => {
              const clusterPeers = data.clusters
                .filter((cluster) => cluster.memberIds.includes(node.id))
                .flatMap((cluster) => cluster.memberIds)
                .filter((id) => id !== node.id);
              const introduced = data.sightings
                .filter((sighting) => sighting.viaIds.includes(node.id))
                .map((sighting) => sighting.id);
              return {
                id: node.id,
                label: node.name,
                kind: node.kind,
                status: node.status,
                tags: node.tags,
                distance: node.distance,
                bearing: node.bearing,
                relatedIds: [...new Set([...clusterPeers, ...introduced])],
                tone: proximityTone(node.status),
              };
            }),
            ...data.sightings.map((sighting) => ({
              id: sighting.id,
              label: sighting.name,
              kind: "sighting",
              status: "reported",
              tags: sighting.tags,
              distance: sighting.distance,
              bearing: sighting.bearing,
              relatedIds: sighting.viaIds,
              tone: proximityTone("discovered"),
              details: [`Introduced by ${sighting.viaIds.length} agent(s)`],
            })),
          ],
          clusters: data.clusters.map((cluster, index) => ({
            id: `cluster-${index}`,
            label: cluster.label,
            memberIds: cluster.memberIds,
          })),
          relationships,
          strata: [
            { id: "near", label: "Near", maxDistance: 0.33 },
            { id: "mid", label: "Mid-range", maxDistance: 0.66 },
            { id: "far", label: "Far", maxDistance: 1 },
          ],
          legend: [
            { label: "Approved", tone: "good" },
            { label: "Pending review", tone: "warn" },
            { label: "Archived", tone: "neutral" },
            { label: "Seen through a peer", tone: "warn" },
          ],
        },
        ...pendingProximityBlocks(data.pendingCount),
      ],
    };
  },
});

/**
 * The agent network and its proximity map on the Dashboard, as the
 * agent-discovery class's built-in widgets drew them: the invite offered to
 * an admin only, and the map drawn by its own component. Both read the
 * viewer's corpus, so a viewer nobody signed in sees approved contacts only.
 */
export function registerAgentNetworkDashboardWidget(
  runtime: Pick<ServiceRuntime, "dashboardWidget">,
  context: Pick<AgentContext, "runtimeState">,
): void {
  runtime.dashboardWidget({
    definition: agentNetworkWidget,
    load: async ({ caller, corpus, visibilityScope, signal }) => {
      signal.throwIfAborted();
      const data = await buildAgentNetworkWidgetData(
        { entityService: corpus, runtimeState: context.runtimeState },
        visibilityScope,
      );
      signal.throwIfAborted();
      return { ...data, canInvite: caller?.permission === "admin" };
    },
  });

  runtime.dashboardWidget({
    definition: agentProximityWidget,
    // The console grows the proximity organism itself; the declarative
    // view above stays as the map's text detail and digest.
    render: {
      component: AgentProximityWidget,
      clientStyles: askNetworkStyles,
      clientScript: askNetworkScript,
    },
    load: async ({ corpus, visibilityScope, signal }) => {
      signal.throwIfAborted();
      const data = await buildProximityMapData(
        {
          entityService: corpus,
          semantic: {
            project: (request) => corpus.projectSemanticSpace(request),
          },
        },
        visibilityScope,
      );
      signal.throwIfAborted();
      return data;
    },
  });
}
