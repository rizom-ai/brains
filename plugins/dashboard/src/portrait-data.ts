import { publishedQuestionsContract } from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { entityPageUrl } from "@brains/site-composition";
import { z } from "@brains/utils/zod";
import type { DashboardDataSource } from "./dashboard-datasource";
import type { DashboardWidgetRegistry } from "./widget-registry";
import { resolveWidgetsForRender } from "./render/resolve-widgets";
import type { DashboardRenderInput, PublishedWork } from "./render/types";

const publication = z.object({
  status: z.literal("published"),
  title: z.string().trim().min(1),
  slug: z
    .string()
    .min(1)
    .regex(/^[\p{L}\p{N}_-]+$/u),
  publishedAt: z.string().optional(),
  year: z.number().int().optional(),
});

/** Read only types with a public detail route. No content, drafts or private URLs. */
export async function publishedWorks(
  runtime: Pick<ServiceRuntime, "entityDisplay" | "siteUrl"> & {
    entityReads: Pick<
      ServiceRuntime["entityReads"],
      "hasEntityType" | "listEntities"
    >;
  },
): Promise<PublishedWork[]> {
  const works = await Promise.all(
    ["post", "deck", "project"].map(async (entityType) => {
      const display = runtime.entityDisplay?.[entityType];
      if (
        !runtime.siteUrl ||
        !display ||
        display.pages === false ||
        !runtime.entityReads.hasEntityType(entityType)
      )
        return [];
      const entities = await runtime.entityReads.listEntities({
        entityType,
        options: {
          filter: { visibilityScope: "public" },
          publishedOnly: true,
          limit: 200,
          sortFields: [{ field: "updated", direction: "desc" }],
        },
      });
      return entities.flatMap((entity): PublishedWork[] => {
        const parsed = publication.safeParse(entity.metadata);
        if (!parsed.success || entity.visibility !== "public") return [];
        const { title, year, publishedAt } = parsed.data;
        const url = entityPageUrl(
          runtime.entityDisplay,
          runtime.siteUrl,
          entity,
        );
        if (!url || !/^https?:\/\//.test(url)) return [];
        const date = year ?? new Date(publishedAt ?? "").getUTCFullYear();
        return [
          {
            id: `${entityType}:${entity.id}`,
            title,
            url,
            type: display.label,
            ...(Number.isFinite(date) && { year: date }),
          },
        ];
      });
    }),
  );
  return works.flat().sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}

export type PortraitData = Pick<
  DashboardRenderInput,
  "widgets" | "widgetStyles" | "widgetScripts" | "questions" | "works"
>;

/** Public page and admin picker use exactly the same anonymous projections. */
export async function loadPortrait(
  runtime: ServiceRuntime,
  registry: DashboardWidgetRegistry,
  datasource: DashboardDataSource,
  signal: AbortSignal,
): Promise<PortraitData> {
  const [dashboard, questions, works] = await Promise.all([
    datasource.getDashboardData({
      permissionLevel: "public",
      widgets: registry.list({ permissionLevel: "public" }),
      providerContext: { caller: null, signal },
    }),
    runtime.messaging.request(publishedQuestionsContract, {}),
    publishedWorks(runtime).catch((error: unknown) => {
      runtime.logger.warn("Published works unavailable", { error });
      return [];
    }),
  ]);
  return {
    ...resolveWidgetsForRender(dashboard.widgets, registry),
    questions: questions.status === "answered" ? questions.data.faqs : [],
    works,
  };
}
