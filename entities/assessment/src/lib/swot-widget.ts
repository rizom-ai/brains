import {
  defineDashboardWidget,
  type EntityDashboardBindingContext,
  type EntityDashboardWidget,
  type EntityDefinition,
  type ProjectionRule,
} from "@brains/sdk/entities";
import {
  entityRuntime,
  type EntityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  swotFrontmatterSchema,
  type swotMetadataSchema,
} from "../schemas/swot";
import { parseSwotContent } from "./swot-content";

/** What the widget says while there is no SWOT to show. */
const WITHOUT_SWOT = {
  generating: {
    label: "Generating",
    text: "Generating the current SWOT assessment.",
    tone: "neutral",
  },
  none: {
    label: "None yet",
    text: "There is no SWOT to show yet.",
    tone: "neutral",
  },
  failed: {
    label: "Failed",
    text: "The last attempt to write the SWOT failed. The brain tries again by itself.",
    tone: "warn",
  },
  off: {
    label: "Off",
    text: "Writing a SWOT is switched off on this brain.",
    tone: "neutral",
  },
} as const;

const swotWidgetDataSchema = z.discriminatedUnion("status", [
  z.object({ status: z.enum(["generating", "none", "failed", "off"]) }),
  swotFrontmatterSchema.extend({ status: z.literal("ready") }),
]);

/** The brain's SWOT on the Dashboard, or why there is none. */
const swotWidget = defineDashboardWidget({
  id: "swot",
  title: "SWOT",
  group: "network",
  placement: "secondary",
  priority: 14,
  permission: "public",
  data: swotWidgetDataSchema,
  digest: ({ data }) => ({
    items: [
      {
        label: "SWOT",
        value:
          data.status === "ready" ? "Ready" : WITHOUT_SWOT[data.status].label,
        tone: data.status === "ready" ? "good" : "warn",
      },
    ],
  }),
  view: ({ data }) => {
    if (data.status !== "ready") {
      const { tone, text } = WITHOUT_SWOT[data.status];
      return { blocks: [{ type: "notice", tone, text }] };
    }
    return {
      blocks: [
        {
          type: "matrix",
          id: "swot-matrix",
          columns: 2,
          cells: [
            {
              id: "strengths",
              label: "Strengths",
              tone: "good",
              empty: "No strengths recorded.",
              items: data.strengths.map((item, index) => ({
                id: `strength-${index}`,
                title: item.title,
                ...(item.detail ? { description: item.detail } : {}),
              })),
            },
            {
              id: "weaknesses",
              label: "Weaknesses",
              tone: "warn",
              empty: "No weaknesses recorded.",
              items: data.weaknesses.map((item, index) => ({
                id: `weakness-${index}`,
                title: item.title,
                ...(item.detail ? { description: item.detail } : {}),
              })),
            },
            {
              id: "opportunities",
              label: "Opportunities",
              tone: "good",
              empty: "No opportunities recorded.",
              items: data.opportunities.map((item, index) => ({
                id: `opportunity-${index}`,
                title: item.title,
                ...(item.detail ? { description: item.detail } : {}),
              })),
            },
            {
              id: "threats",
              label: "Threats",
              tone: "error",
              empty: "No threats recorded.",
              items: data.threats.map((item, index) => ({
                id: `threat-${index}`,
                title: item.title,
                ...(item.detail ? { description: item.detail } : {}),
              })),
            },
          ],
        },
      ],
    };
  },
});

/** Why there is no SWOT. That deriving it failed is for an admin to know. */
async function withoutSwot(
  runtime: EntityRuntime,
  rule: ProjectionRule,
  isAdmin: boolean,
): Promise<keyof typeof WITHOUT_SWOT> {
  if (rule.sources.length === 0) return "off";
  const standing = await runtime.projectionRuleStanding(rule.id);
  if (standing === "running") return "generating";
  return standing === "failed" && isAdmin ? "failed" : "none";
}

/** The brain's SWOT, as the Dashboard shows it to the viewer. */
export function swotWidgetOf(
  context: EntityDashboardBindingContext,
  definition: EntityDefinition<"swot", typeof swotMetadataSchema>,
  rule: ProjectionRule,
): EntityDashboardWidget {
  const runtime = entityRuntime(context);
  return swotWidget.bind(context, async ({ caller, entities, signal }) => {
    signal.throwIfAborted();
    const stored = await entities.get(definition, "swot");
    signal.throwIfAborted();
    if (!stored)
      return {
        status: await withoutSwot(
          runtime,
          rule,
          caller?.permission === "admin",
        ),
      };
    return {
      status: "ready" as const,
      ...parseSwotContent(stored.content).frontmatter,
    };
  });
}
