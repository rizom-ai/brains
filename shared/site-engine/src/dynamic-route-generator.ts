import type {
  EntityDisplayEntry,
  NavigationSlot,
  RouteDefinitionInput,
} from "@brains/site-composition";
import type {
  BaseEntity,
  IEntityService,
} from "@brains/sdk/internal/entity-runtime";
import { entityTitle } from "@brains/sdk/internal/entity-runtime";
import type {
  ContentVisibility,
  ListEntitiesRequest,
} from "@brains/sdk/internal/service-runtime";
import { isVisibleWithinScope } from "@brains/sdk/internal/service-runtime";
import { readString } from "@brains/utils/record-fields";
import { type Logger } from "@brains/utils/logger";
import { pluralize } from "@brains/utils/string-utils";
import type { RouteRegistry } from "./route-registry";

export type DynamicRouteEntity = Pick<
  BaseEntity,
  "id" | "metadata" | "visibility" | "content"
>;

export interface DynamicRouteEntityService extends Pick<
  IEntityService,
  "getEntityTypes"
> {
  listEntities(request: ListEntitiesRequest): Promise<DynamicRouteEntity[]>;
}

export interface DynamicRouteGeneratorServices {
  logger: Logger;
  entityService: DynamicRouteEntityService;
  listViewTemplateNames: () => string[];
}

export interface DynamicRouteGeneratorOptions {
  /**
   * Visibility scope applied to entity listings used for route generation.
   * Production site builds pass "public" so detail routes are never created
   * for non-public entities. Undefined leaves filtering to the entity service
   * default (fail-closed to "public" at the chokepoint).
   */
  visibilityScope?: ContentVisibility;
  /**
   * Filter route source entities to lifecycle-eligible published content.
   * Production site builds pass true so public drafts do not get static routes.
   */
  publishedOnly?: boolean;
}

const ROUTE_LISTING_PAGE_SIZE = 1000;

export type DynamicRouteEntityDisplayMap = Record<string, EntityDisplayEntry>;

/** A type's index in the menu: shown or not, its label, slot and place. */
/** The index page's own title and description, as a site names them. */
interface IndexNaming {
  title?: string | undefined;
  description?: string | undefined;
}

interface IndexNavigation {
  show: boolean;
  label: string;
  slot: NavigationSlot;
  priority: number;
}

/**
 * Generates dynamic routes for entity types that have matching templates
 */
export class DynamicRouteGenerator {
  private readonly services: DynamicRouteGeneratorServices;
  private readonly routeRegistry: RouteRegistry;
  private readonly entityDisplay: DynamicRouteEntityDisplayMap | undefined;
  private readonly options: DynamicRouteGeneratorOptions;
  constructor(
    services: DynamicRouteGeneratorServices,
    routeRegistry: RouteRegistry,
    entityDisplay?: DynamicRouteEntityDisplayMap,
    options: DynamicRouteGeneratorOptions = {},
  ) {
    this.services = services;
    this.routeRegistry = routeRegistry;
    this.entityDisplay = entityDisplay;
    this.options = options;
  }

  private listOptions(
    extra: Omit<NonNullable<ListEntitiesRequest["options"]>, "filter"> &
      Partial<Pick<NonNullable<ListEntitiesRequest["options"]>, "filter">> = {},
  ): NonNullable<ListEntitiesRequest["options"]> {
    const scope = this.options.visibilityScope;
    const filter = extra.filter;
    return {
      ...extra,
      ...(this.options.publishedOnly && { publishedOnly: true }),
      ...(scope && {
        filter: { ...filter, visibilityScope: scope },
      }),
    };
  }

  /**
   * Visit every visible entity of a type, one listing page at a time, so
   * static generation covers types larger than a single page while holding
   * only one page: a book brain lists tens of thousands of sections, each with
   * its text. Id order keeps pages stable. Resolves to the entities visited.
   */
  private async forEachEntityPage(
    entityType: string,
    visit: (entities: DynamicRouteEntity[]) => void,
    offset = 0,
    visited = 0,
  ): Promise<number> {
    const page = await this.services.entityService.listEntities({
      entityType,
      options: this.listOptions({
        limit: ROUTE_LISTING_PAGE_SIZE,
        offset,
        sortFields: [{ field: "id", direction: "asc" }],
        // As stored, so a title is read from a header, never from a body.
        source: true,
      }),
    });
    const visible = this.filterVisibleEntities(page, entityType);
    visit(visible);
    const total = visited + visible.length;
    return page.length < ROUTE_LISTING_PAGE_SIZE
      ? total
      : this.forEachEntityPage(entityType, visit, offset + page.length, total);
  }

  /** How many visible entities a type has, counted a page at a time. */
  private countVisibleEntities(entityType: string): Promise<number> {
    return this.forEachEntityPage(entityType, () => undefined);
  }

  /**
   * Defensively drop entities the entity service returned that fall outside the
   * configured visibility scope. The service chokepoint is the primary filter;
   * this second pass keeps a service bug from ever emitting a static route for
   * non-public content, and logs when it fires rather than dropping silently.
   */
  private filterVisibleEntities(
    entities: DynamicRouteEntity[],
    entityType: string,
  ): DynamicRouteEntity[] {
    const scope = this.options.visibilityScope;
    if (!scope) return entities;

    const visible = entities.filter((entity) =>
      isVisibleWithinScope(entity.visibility, scope),
    );
    const dropped = entities.length - visible.length;
    if (dropped > 0) {
      this.services.logger.warn(
        `Dropped ${dropped} ${entityType} ${dropped === 1 ? "entity" : "entities"} above "${scope}" visibility scope before route generation`,
      );
    }
    return visible;
  }

  /**
   * Generate routes for all entity types that have matching list/detail templates
   */
  async generateEntityRoutes(): Promise<void> {
    const logger = this.services.logger;

    // STEP 1: Clear all previously generated dynamic routes
    // This prevents accumulation of routes for deleted entities
    const allRoutes = this.routeRegistry.list();
    let clearedCount = 0;
    for (const route of allRoutes) {
      if (route.sourceEntityType) {
        // Dynamic routes have this marker
        this.routeRegistry.unregister(route.path);
        clearedCount++;
      }
    }

    if (clearedCount > 0) {
      logger.debug(
        `Cleared ${clearedCount} dynamic routes before regeneration`,
      );
    }

    // STEP 2: Regenerate routes from current entity state
    const entityTypes = this.services.entityService.getEntityTypes();
    logger.debug(`Found ${entityTypes.length} entity types`, { entityTypes });

    for (const entityType of entityTypes) {
      await this.generateRoutesForEntityType(entityType);
    }
  }

  /**
   * Generate routes for a specific entity type
   */
  private async generateRoutesForEntityType(entityType: string): Promise<void> {
    const logger = this.services.logger;
    // A site with no place for the type publishes none of its pages.
    if (this.entityDisplay?.[entityType]?.pages === false) return;

    // Try to find matching templates from any plugin
    const found = this.findTemplatesForEntityType(entityType);
    const listTemplateName = found.listTemplateName;
    // A site can render a type's pages with a template of its choosing.
    const detailTemplateName =
      this.entityDisplay?.[entityType]?.detailTemplate ??
      found.detailTemplateName;

    if (!listTemplateName && !detailTemplateName) {
      logger.debug(
        `No matching templates found for entity type: ${entityType}`,
      );
      return;
    }

    logger.debug(`Generating routes for entity type: ${entityType}`, {
      listTemplate: listTemplateName,
      detailTemplate: detailTemplateName,
    });

    // Register index route if we have a list template
    if (listTemplateName) {
      const {
        pluralName,
        label,
        layout,
        paginate,
        pageSize,
        navigation,
        index,
      } = this.getEntityDisplayConfig(entityType);

      if (paginate) {
        // Generate paginated routes
        await this.generatePaginatedRoutes(
          entityType,
          listTemplateName,
          pluralName,
          label,
          layout,
          pageSize,
          navigation,
          logger,
          index,
        );
      } else {
        // A single index route lists every entity: one page, however many.
        const total = await this.countVisibleEntities(entityType);
        const indexRoute: RouteDefinitionInput = {
          id: `${entityType}-index`,
          path: `/${pluralName}`,
          title: index.title ?? label,
          pageLabel: label,
          description: index.description ?? `Browse all ${pluralName}`,
          ...(layout && { layout }),
          navigation,
          sections: [
            {
              id: "list",
              template: listTemplateName,
              dataQuery: {
                entityType,
                // A list query needs a positive limit, even for no entities.
                query: { limit: Math.max(total, 1) },
              },
            },
          ],
          sourceEntityType: entityType,
        };

        const existingRoute = this.routeRegistry.get(indexRoute.path);
        if (existingRoute && !existingRoute.sourceEntityType) {
          logger.debug(
            `Skipping generated index route for ${entityType}; explicit route already exists`,
            {
              path: indexRoute.path,
            },
          );
        } else {
          try {
            this.routeRegistry.register(indexRoute);
            logger.debug(`Registered index route for ${entityType}`, {
              path: indexRoute.path,
            });
          } catch (error) {
            logger.warn(`Failed to register index route for ${entityType}`, {
              error,
            });
          }
        }
      }
    }

    // Get all entities of this type and create detail routes if we have a detail template
    if (detailTemplateName) {
      try {
        // Get display config for entity type
        const { pluralName, layout } = this.getEntityDisplayConfig(entityType);

        const count = await this.forEachEntityPage(entityType, (entities) =>
          entities.forEach((entity) =>
            this.registerDetailRoute(
              entityType,
              entity,
              detailTemplateName,
              pluralName,
              layout,
            ),
          ),
        );

        logger.debug(
          `Found ${count} ${entityType} entities to generate routes for`,
        );
        const routeCount = listTemplateName ? count + 1 : count;
        logger.debug(
          `Successfully registered ${routeCount} routes for ${entityType}`,
        );
      } catch (error) {
        logger.error(`Failed to list entities for type: ${entityType}`, {
          error,
        });
      }
    }
  }

  /** Register one entity's detail page. */
  private registerDetailRoute(
    entityType: string,
    entity: DynamicRouteEntity,
    detailTemplateName: string,
    pluralName: string,
    layout: string | undefined,
  ): void {
    // Use slug for URL if available (e.g., blog posts), otherwise use entity ID
    const urlSlug = readString(entity.metadata, "slug") ?? entity.id;

    const detailRoute: RouteDefinitionInput = {
      id: `${entityType}-${entity.id}`,
      path: `/${pluralName}/${urlSlug}`,
      // An entry can name its page; otherwise its title, then the type and slug.
      title:
        readString(entity.metadata, "pageTitle") ??
        entityTitle(entity, "document") ??
        `${this.capitalize(entityType)}: ${urlSlug}`,
      // An entry describes its own page; otherwise a line naming its type.
      description:
        readString(entity.metadata, "description") ??
        `View ${entityType} details`,
      ...(layout && { layout }),
      sections: [
        {
          id: "detail",
          template: detailTemplateName,
          dataQuery: {
            entityType,
            query: { id: urlSlug }, // Pass slug for datasource lookup
          },
        },
      ],
      sourceEntityType: entityType,
      sourceEntityId: entity.id,
    };

    try {
      this.routeRegistry.register(detailRoute);
    } catch (error) {
      this.services.logger.warn(
        `Failed to register detail route for ${entityType}/${entity.id}`,
        { error },
      );
    }
  }

  /**
   * Generate paginated list routes for an entity type
   */
  private async generatePaginatedRoutes(
    entityType: string,
    listTemplateName: string,
    pluralName: string,
    label: string,
    layout: string | undefined,
    pageSize: number,
    navigation: IndexNavigation,
    logger: Logger,
    index: IndexNaming = {},
  ): Promise<void> {
    const title = index.title ?? label;
    const description = index.description ?? `Browse all ${pluralName}`;
    const totalItems = await this.countVisibleEntities(entityType);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    logger.debug(
      `Generating ${totalPages} paginated routes for ${entityType}`,
      {
        totalItems,
        pageSize,
      },
    );

    // Generate route for each page
    for (let page = 1; page <= totalPages; page++) {
      const isFirstPage = page === 1;
      const path = isFirstPage
        ? `/${pluralName}`
        : `/${pluralName}/page/${page}`;

      const pageRoute: RouteDefinitionInput = {
        id: `${entityType}-index${isFirstPage ? "" : `-page-${page}`}`,
        path,
        title: isFirstPage ? title : `${title} - Page ${page}`,
        pageLabel: label,
        description: `${description}${isFirstPage ? "" : ` - Page ${page}`}`,
        ...(layout && { layout }),
        navigation: isFirstPage ? navigation : undefined,
        sections: [
          {
            id: "list",
            template: listTemplateName,
            dataQuery: {
              entityType,
              query: {
                page,
                pageSize,
                baseUrl: `/${pluralName}`,
              },
            },
          },
        ],
        sourceEntityType: entityType,
      };

      const existingRoute = this.routeRegistry.get(pageRoute.path);
      if (existingRoute && !existingRoute.sourceEntityType) {
        logger.debug(
          `Skipping generated paginated route for ${entityType}; explicit route already exists`,
          { path: pageRoute.path, page },
        );
        continue;
      }

      try {
        this.routeRegistry.register(pageRoute);
        logger.debug(`Registered paginated route for ${entityType}`, {
          path: pageRoute.path,
          page,
        });
      } catch (error) {
        logger.warn(
          `Failed to register paginated route for ${entityType} page ${page}`,
          { error },
        );
      }
    }
  }

  /**
   * Find matching list and detail templates for an entity type
   */
  private findTemplatesForEntityType(entityType: string): {
    listTemplateName?: string;
    detailTemplateName?: string;
  } {
    // Get list of all templates to search through
    const allTemplateNames = this.services.listViewTemplateNames();

    // Look for templates matching the pattern [entityType]-list/detail
    // Must match exactly after namespace separator (":") to avoid
    // "social-post-list" matching entity type "post"
    let listTemplateName: string | undefined;
    let detailTemplateName: string | undefined;

    const listSuffix = `${entityType}-list`;
    const detailSuffix = `${entityType}-detail`;

    for (const templateName of allTemplateNames) {
      // Check for list template - must be exact match after ":" or at start
      if (templateName.endsWith(listSuffix)) {
        const prefix = templateName.slice(0, -listSuffix.length);
        // Valid if no prefix, or prefix ends with ":" (namespace separator)
        if (prefix === "" || prefix.endsWith(":")) {
          listTemplateName = templateName;
        }
      }

      // Check for detail template - must be exact match after ":" or at start
      if (templateName.endsWith(detailSuffix)) {
        const prefix = templateName.slice(0, -detailSuffix.length);
        // Valid if no prefix, or prefix ends with ":" (namespace separator)
        if (prefix === "" || prefix.endsWith(":")) {
          detailTemplateName = templateName;
        }
      }
    }

    // Return found templates (allow list-only or detail-only)
    const result: {
      listTemplateName?: string;
      detailTemplateName?: string;
    } = {};

    if (listTemplateName) {
      result.listTemplateName = listTemplateName;
    }
    if (detailTemplateName) {
      result.detailTemplateName = detailTemplateName;
    }

    return result;
  }

  /**
   * Get display configuration for an entity type
   * Checks custom config first, falls back to auto-generation
   * Pagination is enabled by default for all entity types with list templates
   */
  private getEntityDisplayConfig(entityType: string): {
    pluralName: string;
    label: string;
    layout?: string;
    paginate: boolean;
    pageSize: number;
    navigation: IndexNavigation;
    index: IndexNaming;
  } {
    const config = this.entityDisplay?.[entityType];
    const DEFAULT_PAGE_SIZE = 10;
    const DEFAULT_PAGINATE = true; // Enable pagination by default
    const DEFAULT_NAV_SHOW = true;
    const DEFAULT_NAV_SLOT: NavigationSlot = "primary";
    const DEFAULT_NAV_PRIORITY = 40;

    if (config) {
      // Use custom config
      // pluralName is for URL paths (uses explicit value or pluralized label)
      // displayLabel titles the index, and names it in the menu unless the
      // site's navigation label does
      const pluralName =
        config.pluralName ?? pluralize(config.label.toLowerCase());
      const displayLabel = this.capitalize(
        pluralize(config.label.toLowerCase()),
      );
      return {
        pluralName,
        label: displayLabel,
        ...(config.layout && { layout: config.layout }),
        paginate: config.paginate ?? DEFAULT_PAGINATE,
        pageSize: config.pageSize ?? DEFAULT_PAGE_SIZE,
        navigation: {
          show: config.navigation?.show ?? DEFAULT_NAV_SHOW,
          label: config.navigation?.label ?? displayLabel,
          slot: config.navigation?.slot ?? DEFAULT_NAV_SLOT,
          priority: config.navigation?.priority ?? DEFAULT_NAV_PRIORITY,
        },
        index: config.index ?? {},
      };
    }

    // Fall back to auto-generation with pagination enabled
    const pluralName = pluralize(entityType);
    const label = this.capitalize(pluralName);
    return {
      pluralName,
      label,
      paginate: DEFAULT_PAGINATE,
      pageSize: DEFAULT_PAGE_SIZE,
      navigation: {
        show: DEFAULT_NAV_SHOW,
        label,
        slot: DEFAULT_NAV_SLOT,
        priority: DEFAULT_NAV_PRIORITY,
      },
      index: {},
    };
  }

  /**
   * Capitalize first letter of each word
   */
  private capitalize(str: string): string {
    return str
      .split(" ")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }
}
