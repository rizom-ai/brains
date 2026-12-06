/** @jsxImportSource react */
import { displayLinkLabel, resolveUrl } from "@brains/utils/string-utils";
import { endpointsWithoutInteraction } from "./doors";
import type { JSX } from "react";
import {
  OperatorSection,
  OperatorSectionHeading,
  OperatorPanel,
  OperatorColumns,
  OperatorFacts,
  OperatorStatusDot,
  OperatorStatusList,
  OperatorStatusSummary,
  OperatorStatusPill,
  OperatorReadiness,
  OperatorSteps,
  OperatorChecks,
  OperatorStats,
  OperatorPanelParagraph,
} from "@brains/operator-view-react";
import {
  READINESS_TONES,
  readinessState,
  type ReadinessState,
} from "./public-card-data";
import type { DashboardRenderInput } from "./types";

type Tone = "neutral" | "good" | "warn" | "error";

interface PublicSurface {
  key: string;
  label: string;
  priority: number;
  state: "online" | "soon" | "offline";
}

function formatUptime(seconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);

  if (days > 0) {
    return `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m`;
  }
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m`;
}

function formatRendered(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** One verdict that agrees with the surface count and the brain's readiness. */
function healthVerdict(
  readiness: ReadinessState,
  hasOfflineSurface: boolean,
): { tone: Tone; title: string; description: string; status: string } {
  if (readiness === "unknown")
    return {
      tone: "neutral",
      title: "The brain's health could not be read",
      description: "This page cannot say whether the brain is ready.",
      status: "Unknown",
    };
  if (readiness === "not ready")
    return {
      tone: "error",
      title: "The brain is not ready",
      description: "The brain reports that it cannot serve requests yet.",
      status: "Not ready",
    };
  if (readiness === "degraded")
    return {
      tone: "warn",
      title: "The brain reports degraded operation",
      description:
        "It is serving requests, but part of it is not working as it should.",
      status: "Degraded",
    };
  if (hasOfflineSurface)
    return {
      tone: "warn",
      title: "A public surface needs attention",
      description: "One or more advertised public surfaces are unavailable.",
      status: "Attention",
    };
  return {
    tone: "good",
    title: "All public systems operational",
    description: "No advertised public surface reports an outage.",
    status: "Healthy",
  };
}

function surfaceKey(href: string, baseUrl: string | undefined): string {
  try {
    const resolved = new URL(href, baseUrl);
    resolved.hash = "";
    return resolved.toString().replace(/\/$/, "");
  } catch {
    return href.replace(/\/$/, "");
  }
}

function publicSurfaces(input: DashboardRenderInput): PublicSurface[] {
  const dashboardPath = input.dashboardPath ?? "/dashboard";
  const candidates: PublicSurface[] = [
    {
      key: surfaceKey(dashboardPath, input.baseUrl),
      label: "Dashboard",
      priority: 0,
      state: "online",
    },
    ...input.appInfo.interactions.map((interaction): PublicSurface => ({
      key: surfaceKey(interaction.href, input.baseUrl),
      label: displayLinkLabel(interaction.label),
      priority: interaction.priority,
      state:
        interaction.status === "available"
          ? ("online" as const)
          : interaction.status === "coming-soon"
            ? ("soon" as const)
            : ("offline" as const),
    })),
    ...endpointsWithoutInteraction(input.appInfo).map(
      (endpoint): PublicSurface => ({
        key: surfaceKey(resolveUrl(endpoint.url, input.baseUrl), input.baseUrl),
        label: displayLinkLabel(endpoint.label),
        priority: endpoint.priority,
        state: "online",
      }),
    ),
  ];
  candidates.sort(
    (left, right) =>
      left.priority - right.priority || left.label.localeCompare(right.label),
  );

  const seen = new Set<string>();
  return candidates.filter((surface) => {
    if (seen.has(surface.key)) return false;
    seen.add(surface.key);
    return true;
  });
}

export function SystemPanel({
  input,
  now,
  knowledgeMapPoints,
  knowledgeMapZones,
  hasKnowledgeMap,
  hasNetworkMap,
  networkCount,
}: {
  input: DashboardRenderInput;
  now: Date;
  knowledgeMapPoints: number;
  knowledgeMapZones: number;
  hasKnowledgeMap: boolean;
  hasNetworkMap: boolean;
  networkCount: number;
}): JSX.Element {
  const surfaces = publicSurfaces(input);
  // A coming-soon surface is listed, but is not meant to be live yet.
  const liveCount = surfaces.filter(
    (surface) => surface.state !== "soon",
  ).length;
  const onlineCount = surfaces.filter(
    (surface) => surface.state === "online",
  ).length;
  const hasOfflineSurface = onlineCount < liveCount;
  const readiness = readinessState(input.readiness);
  const verdict = healthVerdict(readiness, hasOfflineSurface);

  return (
    <OperatorSection
      id="system"
      className="dashboard-tab-panel"
      data-dashboard-tab-panel
      data-dashboard-group="system"
      data-ui-panel="system"
      role="tabpanel"
      aria-labelledby="dashboard-tab-system"
    >
      <OperatorSectionHeading>System</OperatorSectionHeading>
      <OperatorColumns
        density="compact"
        presentation="panels"
        primary={
          <>
            <OperatorPanel
              className="card system-health-card"
              fullWidth
              heading="System health"
              source="public snapshot · just now"
              inset="flush-bottom"
            >
              <OperatorStatusSummary
                tone={verdict.tone}
                title={verdict.title}
                description={verdict.description}
                status={verdict.status}
              />
              <OperatorStats
                density="compact"
                presentation="band"
                items={[
                  {
                    label: "Public surfaces",
                    value: `${onlineCount} / ${liveCount}`,
                    caption: "online",
                    // A caption is green only while its value is.
                    captionTone: hasOfflineSurface ? "warn" : "good",
                  },
                  {
                    label: "Knowledge map",
                    value: hasKnowledgeMap ? "Current" : "Waiting",
                    caption: "projection",
                    captionTone: hasKnowledgeMap ? "good" : "warn",
                  },
                  {
                    label: "Network map",
                    value: hasNetworkMap ? "Current" : "Waiting",
                    caption: "directory",
                    captionTone: hasNetworkMap ? "good" : "warn",
                  },
                ]}
              />
            </OperatorPanel>

            <OperatorPanel
              className="card system-index-card"
              heading="Semantic index"
              source="public projection"
            >
              <OperatorReadiness
                tone={hasKnowledgeMap ? "good" : "neutral"}
                indicator={hasKnowledgeMap ? "Live" : "—"}
                indicatorLabel={
                  hasKnowledgeMap
                    ? "Public semantic projection is ready"
                    : "Public semantic projection is waiting for data"
                }
                title={hasKnowledgeMap ? "Ready" : "Awaiting data"}
                description={
                  hasKnowledgeMap
                    ? "The public knowledge projection is current."
                    : "The projection will appear when public topics are indexed."
                }
                facts={[
                  `${input.appInfo.entities} entities`,
                  `${knowledgeMapZones} territories`,
                  `${knowledgeMapPoints} points`,
                ]}
              />
            </OperatorPanel>

            <OperatorPanel
              className="card system-content-card"
              heading="Public content"
              source="dashboard render"
            >
              <OperatorFacts
                density="compact"
                presentation="reference"
                items={[
                  {
                    label: "Knowledge map",
                    value: (
                      <>
                        <OperatorStatusDot
                          tone={hasKnowledgeMap ? "good" : "warn"}
                        />
                        {hasKnowledgeMap ? "Current" : "Waiting"}
                      </>
                    ),
                  },
                  {
                    label: "Network map",
                    value: (
                      <>
                        <OperatorStatusDot
                          tone={hasNetworkMap ? "good" : "warn"}
                        />
                        {hasNetworkMap ? "Current" : "Waiting"}
                      </>
                    ),
                  },
                  { label: "Public entities", value: input.appInfo.entities },
                ]}
              />
              <OperatorSteps
                label="Public content pipeline"
                items={[
                  {
                    label: "entities",
                    complete: input.appInfo.entities > 0,
                  },
                  { label: "indexed", complete: hasKnowledgeMap },
                ]}
              />
            </OperatorPanel>

            <OperatorPanel
              className="card system-checks-card"
              fullWidth
              heading="Public system checks"
              source="this render"
            >
              <OperatorChecks
                label="Public system checks"
                headings={["Operation", "Updated", "Status"]}
                items={[
                  {
                    name: "runtime-readiness",
                    description: "brain · ready and operational",
                    updated: input.readiness ? (
                      <time dateTime={input.readiness.checkedAt}>
                        {formatRendered(new Date(input.readiness.checkedAt))}
                      </time>
                    ) : null,
                    status: readiness,
                    tone: READINESS_TONES[readiness],
                  },
                  {
                    name: "public-card-render",
                    description: `dashboard · ${input.appInfo.entities} public entities`,
                    updated: "now",
                    status: "current",
                    tone: "good",
                  },
                  {
                    // The map carries no time of its own.
                    name: "knowledge-map-refresh",
                    description: `topics · ${knowledgeMapZones} public territories`,
                    updated: null,
                    status: hasKnowledgeMap ? "current" : "waiting",
                    tone: hasKnowledgeMap ? "good" : "warn",
                  },
                  {
                    name: "agent-proximity-scan",
                    description: `agent-discovery · ${networkCount} public agents`,
                    updated: null,
                    status: hasNetworkMap ? "current" : "waiting",
                    tone: hasNetworkMap ? "good" : "warn",
                  },
                ]}
              />
            </OperatorPanel>
          </>
        }
        aside={
          <>
            <OperatorPanel
              className="card system-runtime-card"
              wash="neutral"
              heading="Runtime"
              source="public metadata"
            >
              <OperatorFacts
                density="compact"
                presentation="reference"
                items={[
                  { label: "Version", value: `v${input.appInfo.version}` },
                  {
                    label: "Uptime",
                    value: formatUptime(input.appInfo.uptime),
                  },
                  {
                    label: "Entities",
                    value: `${input.appInfo.entities} public`,
                  },
                  {
                    label: "Surfaces",
                    value: `${onlineCount}/${liveCount} online`,
                  },
                  {
                    label: "Rendered",
                    value: (
                      <time dateTime={now.toISOString()}>
                        {formatRendered(now)}
                      </time>
                    ),
                  },
                ]}
              />
            </OperatorPanel>

            <OperatorPanel
              className="card system-surfaces-card"
              heading="Public surfaces"
              source={<>{onlineCount} online</>}
            >
              <OperatorStatusList
                items={surfaces.slice(0, 5).map((surface) => ({
                  id: surface.key,
                  label: surface.label,
                  status:
                    surface.state === "online"
                      ? "Online"
                      : surface.state === "soon"
                        ? "Soon"
                        : "Offline",
                  tone:
                    surface.state === "online"
                      ? "good"
                      : surface.state === "soon"
                        ? "warn"
                        : "error",
                }))}
              />
            </OperatorPanel>

            <OperatorPanel
              className="card system-scope-card"
              wash="good"
              heading="Visibility"
              accessory={
                <OperatorStatusPill className="system-scope-mark" tone="good">
                  Public
                </OperatorStatusPill>
              }
            >
              <OperatorPanelParagraph presentation="note">
                This view reports public service health only. Private memory,
                internal paths, and operator activity remain in Studio.
              </OperatorPanelParagraph>
            </OperatorPanel>
          </>
        }
      />
    </OperatorSection>
  );
}
