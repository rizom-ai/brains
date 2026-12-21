import { z } from "@brains/utils/zod";
import { skillEntitySchema } from "../schemas/skill";
import { SKILL_ENTITY_TYPE, SKILLS_WIDGET_ID } from "./constants";
import type {
  ContentVisibility,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { defineDashboardWidget } from "@brains/sdk/services";
import type { AgentContext } from "./agent-context";

type SkillsWidgetDataSchema = z.ZodObject<{
  items: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      name: z.ZodString;
      description: z.ZodString;
      tags: z.ZodArray<z.ZodString>;
      examples: z.ZodArray<z.ZodString>;
    }>
  >;
}>;

const skillsWidgetDataSchema: SkillsWidgetDataSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      description: z.string(),
      tags: z.array(z.string()),
      examples: z.array(z.string()),
    }),
  ),
});

/** The skills the caller may see, for the dashboard. */
export async function buildSkillsWidgetData(
  context: {
    readonly entityService: Pick<AgentContext["entityService"], "listEntities">;
  },
  visibilityScope: ContentVisibility,
): Promise<z.input<typeof skillsWidgetDataSchema>> {
  const skills = await context.entityService.listEntities(
    {
      entityType: SKILL_ENTITY_TYPE,
      options: { limit: 200, filter: { visibilityScope } },
    },
    skillEntitySchema,
  );
  return {
    items: skills.map((skill) => ({
      id: skill.id,
      name: skill.metadata.name.slice(0, 500),
      description: skill.metadata.description.slice(0, 4000),
      tags: skill.metadata.tags,
      // Only complete, authored examples that fit the list metadata contract.
      examples: skill.metadata.examples
        .filter((text) => text.trim() && text.length <= 500)
        .slice(0, 3),
    })),
  };
}

const skillsWidget = defineDashboardWidget({
  id: SKILLS_WIDGET_ID,
  title: "Skills",
  group: "network",
  placement: "sidebar",
  priority: 20,
  permission: "public",
  data: skillsWidgetDataSchema,
  view: ({ data }) => ({
    blocks: [
      {
        type: "list",
        id: "skills",
        empty: "No skills advertised yet.",
        items: data.items.map((skill) => ({
          id: skill.id,
          title: skill.name,
          description: skill.description,
          tags: skill.tags,
          metadata: skill.examples,
        })),
      },
    ],
  }),
});

/**
 * The brain's skills on the Dashboard, as the skill class's built-in widget
 * drew them. Skills are the brain's A2A-advertised capabilities, so they
 * sit alongside Character (persona) in the sidebar rather than in the main
 * corpus column. Carry their public descriptions into the explorer.
 */
export function registerSkillsDashboardWidget(
  runtime: Pick<ServiceRuntime, "dashboardWidget">,
): void {
  runtime.dashboardWidget({
    definition: skillsWidget,
    load: async ({ corpus, visibilityScope, signal }) => {
      signal.throwIfAborted();
      return buildSkillsWidgetData({ entityService: corpus }, visibilityScope);
    },
  });
}
