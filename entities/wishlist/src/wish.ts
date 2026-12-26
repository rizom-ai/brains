import {
  withFrontmatterSchema,
  withUnpublishedDashboardReads,
} from "@brains/sdk/internal/entity-runtime";
import {
  defineEntity,
  type EntityDashboardBindingContext,
  type EntityDashboardWidget,
  type EntityDefinition,
} from "@brains/sdk/entities";
import { slugify } from "@brains/utils/string-utils";
import { WISHLIST_INSTRUCTIONS } from "./instructions";
import { wishFrontmatterSchema, wishMetadataSchema } from "./schemas/wish";
import { topWishesWidget } from "./widgets/top-wishes";

const TOP_WISHES = 10;

/**
 * The wishes asked for most, of those the viewer may see, the latest updated
 * first among equals. A viewer nobody signed in chooses from every public
 * wish but a declined one, and sees its title and count: wishes
 * are the exception to the public Dashboard showing published work only
 * (`withUnpublishedDashboardReads` below), since a wish has no publish
 * lifecycle and this widget shows only a fixed projection of each.
 */
function topWishes(
  context: EntityDashboardBindingContext,
): EntityDashboardWidget {
  return topWishesWidget.bind(context, async ({ caller, entities, signal }) => {
    signal.throwIfAborted();
    const ranked = await entities.list(wish, {
      sort: [
        { field: "requested", direction: "desc" },
        { field: "updated", direction: "desc" },
      ],
    });
    // Declined wishes go before the ten are taken, so they use up no place.
    const wishes = caller
      ? ranked
      : ranked.filter((entry) => entry.metadata.status !== "declined");
    return {
      items: wishes.slice(0, TOP_WISHES).map((entry) => ({
        id: entry.id,
        name: entry.metadata.title,
        count: entry.metadata.requested,
        ...(caller && {
          priority: entry.metadata.priority,
          status: entry.metadata.status,
        }),
      })),
    };
  });
}

/**
 * A wish: a demand record for a capability or outcome the brain was asked
 * for and no installed tool could fulfill. Its frontmatter is its metadata,
 * with the slug derived from the title; the body describes what was asked.
 * It records unmet demand, not knowledge, so it is no projection source.
 * Creating one goes through the package's configured create routes. No
 * status counts as published, so no public reader but the Dashboard's Top
 * Wishes ever sees a wish.
 */
export const wish: EntityDefinition<"wish", typeof wishMetadataSchema> =
  withUnpublishedDashboardReads(
    withFrontmatterSchema(
      defineEntity({
        type: "wish",
        purpose:
          "A demand record the assistant proactively creates when a user requests a capability or outcome no installed tool can fulfill, unless the user declines.",
        reader: { exclude: "Records what people asked the brain for in chat." },
        metadata: wishMetadataSchema,
        markdown: {
          decode: ({ content, frontmatter }) => {
            const parsed = wishFrontmatterSchema.parse(frontmatter);
            return {
              content,
              metadata: {
                title: parsed.title,
                status: parsed.status,
                priority: parsed.priority,
                requested: parsed.requested,
                slug: slugify(parsed.title),
                ...(parsed.declinedReason !== undefined && {
                  declinedReason: parsed.declinedReason,
                }),
              },
            };
          },
          // The slug is derived from the title, so it is not written back.
          encode: ({ content, metadata }) => ({
            content,
            frontmatter: {
              title: metadata.title,
              status: metadata.status,
              priority: metadata.priority,
              requested: metadata.requested,
              ...(metadata.declinedReason !== undefined && {
                declinedReason: metadata.declinedReason,
              }),
            },
          }),
        },
        config: { projectionSource: false, projectionSourceRole: "excluded" },
        instructions: WISHLIST_INSTRUCTIONS,
        dashboardWidgets: (context) => [topWishes(context)],
      }),
      wishFrontmatterSchema,
    ),
  );
