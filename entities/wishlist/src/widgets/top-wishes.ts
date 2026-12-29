import {
  defineDashboardWidget,
  z,
  type DashboardWidgetDefinition,
} from "@brains/sdk/entities";
import { wishPrioritySchema, wishStatusSchema } from "../schemas/wish";

type WishWidgetDataSchema = z.ZodObject<{
  items: z.ZodArray<
    z.ZodObject<{
      id: z.ZodString;
      name: z.ZodString;
      count: z.ZodNumber;
      priority: z.ZodOptional<typeof wishPrioritySchema>;
      status: z.ZodOptional<typeof wishStatusSchema>;
    }>
  >;
}>;

export const wishWidgetDataSchema: WishWidgetDataSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      count: z.number().int().nonnegative(),
      // Left out for a viewer nobody signed in.
      priority: wishPrioritySchema.optional(),
      status: wishStatusSchema.optional(),
    }),
  ),
});

function priorityTone(
  priority: z.output<typeof wishPrioritySchema>,
): "error" | "warn" | "neutral" {
  if (priority === "critical") return "error";
  if (priority === "high") return "warn";
  return "neutral";
}

/** The most requested wishes the viewer may see, on the Dashboard. */
export const topWishesWidget: DashboardWidgetDefinition<
  "top-wishes",
  typeof wishWidgetDataSchema
> = defineDashboardWidget({
  id: "top-wishes",
  title: "Top Wishes",
  group: "knowledge",
  placement: "secondary",
  priority: 30,
  permission: "public",
  data: wishWidgetDataSchema,
  digest: ({ data }) => {
    const top = data.items[0];
    return {
      items: top
        ? [{ label: "Top wish", value: `${top.name} · ×${top.count}` }]
        : [{ label: "Wishes", value: "none yet" }],
    };
  },
  view: ({ data }) => ({
    blocks: [
      {
        type: "list",
        id: "wishes",
        empty: "No wishes yet.",
        items: data.items.map((wish) => ({
          id: wish.id,
          title: wish.name,
          count: wish.count,
          ...(wish.priority &&
            wish.status && {
              badges: [
                { label: wish.priority, tone: priorityTone(wish.priority) },
                {
                  label: wish.status,
                  tone: wish.status === "done" ? "good" : "neutral",
                },
              ],
            }),
        })),
      },
    ],
  }),
});
