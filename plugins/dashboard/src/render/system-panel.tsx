/** @jsxImportSource react */
import { displayLinkLabel, resolveUrl } from "@brains/utils/string-utils";
import { endpointsWithoutInteraction } from "./doors";
import type { JSX } from "react";
import {
  OperatorSection,
  OperatorPanel,
  OperatorColumns,
  OperatorFacts,
  OperatorStatusList,
  OperatorStatusSummary,
  OperatorStatusPill,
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
  /** Off is switched off by its owner: listed, but no outage. */
  state: "online" | "soon" | "off";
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

const pad = (value: number): string => String(value).padStart(2, "0");

function formatRendered(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${formatClock(date)}`;
}

/** A check's time, short like its neighbors' "now"; the full time is in dateTime. */
function formatClock(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * One verdict, from the brain's readiness. No advertised surface reports an
 * outage: a surface is open, coming soon, or switched off by its owner.
 */
function healthVerdict(readiness: ReadinessState): {
  tone: Tone;
  title: string;
  description: string;
  status: string;
} {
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
            : ("off" as const),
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
  knowledgeMapZones,
  hasKnowledgeMap,
  hasNetworkMap,
}: {
  input: DashboardRenderInput;
  now: Date;
  knowledgeMapZones: number;
  hasKnowledgeMap: boolean;
  hasNetworkMap: boolean;
}): JSX.Element {
  const surfaces = publicSurfaces(input);
  // Coming-soon and switched-off surfaces are listed, but not counted online.
  const onlineCount = surfaces.filter(
    (surface) => surface.state === "online",
  ).length;
  const readiness = readinessState(input.readiness);
  const verdict = healthVerdict(readiness);

  return (
    <details className="brain-health">
      <summary id="health-heading">System status</summary>
      <OperatorSection
        id="system"
        data-dashboard-group="system"
        aria-labelledby="health-heading"
      >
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
                      value: onlineCount,
                      caption: "online",
                      captionTone: "good",
                    },
                    // An empty map is a state, not a fault: it reads plainly.
                    {
                      label: "Knowledge map",
                      value: hasKnowledgeMap ? "Up to date" : "Empty",
                      ...(hasKnowledgeMap
                        ? {
                            caption: `${knowledgeMapZones} ${knowledgeMapZones === 1 ? "topic" : "topics"}`,
                          }
                        : {}),
                    },
                    {
                      label: "Network map",
                      value: hasNetworkMap ? "Up to date" : "No agents yet",
                    },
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
                      description: "brain · readiness and operation",
                      updated: input.readiness ? (
                        <time dateTime={input.readiness.checkedAt}>
                          {formatClock(new Date(input.readiness.checkedAt))}
                        </time>
                      ) : null,
                      status: readiness,
                      tone: READINESS_TONES[readiness],
                    },
                    {
                      name: "public-card-render",
                      description: "dashboard · this page",
                      updated: "now",
                      status: "current",
                      tone: "good",
                    },
                    {
                      // The map carries no time of its own.
                      name: "knowledge-map-refresh",
                      description: "knowledge map",
                      updated: null,
                      status: hasKnowledgeMap ? "current" : "empty",
                      tone: hasKnowledgeMap ? "good" : "neutral",
                    },
                    {
                      name: "agent-proximity-scan",
                      description: "network map",
                      updated: null,
                      status: hasNetworkMap ? "current" : "no agents yet",
                      tone: hasNetworkMap ? "good" : "neutral",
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
                source={input.runtime ? "seen by an admin" : "public metadata"}
              >
                <OperatorFacts
                  density="compact"
                  presentation="reference"
                  items={[
                    ...(input.runtime
                      ? [
                          {
                            label: "Version",
                            value: `v${input.runtime.version}`,
                          },
                          {
                            label: "Uptime",
                            value: formatUptime(input.runtime.uptime),
                          },
                        ]
                      : []),
                    {
                      label: "Entities",
                      value: `${input.appInfo.entities} public`,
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
                          : "Off",
                    tone:
                      surface.state === "online"
                        ? "good"
                        : surface.state === "soon"
                          ? "warn"
                          : "neutral",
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
    </details>
  );
}
