import {
  siteBuilderRouteRegisterContract,
  siteBuilderRoutesContract,
  type RouteDefinition,
} from "@brains/site-composition";
import {
  sitePageTextsContract,
  siteSectionOfTextContract,
} from "@brains/contracts";
import type { RouteRegistry } from "@brains/site-engine";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import { registerConfigRoutes } from "./route-helpers";
import { pageTexts, sectionOfText } from "./section-of-text";

/**
 * Answer the route contracts: plugins declare their pages, and plugins that
 * fill pages list them.
 */
// Answered in every process: the site builds in the worker, which takes no
// ordinary subscriptions, and its registry has to hear the pages plugins
// declare.
export function setupRouteHandlers(
  context: Pick<ServiceRuntime, "answer">,
  routeRegistry: RouteRegistry,
  logger: Logger,
  languages?: readonly string[],
  /** Pages no one visits whose sections are texts, as the layout's words. */
  textPages: RouteDefinition[] = [],
): void {
  context.answer(
    siteBuilderRouteRegisterContract,
    async ({ request: { routes, pluginId } }) => {
      try {
        registerConfigRoutes(routes, pluginId, routeRegistry);
      } catch (error) {
        logger.error("Failed to register routes", { error });
        throw new Error("Failed to register routes", { cause: error });
      }
    },
    { everyProcess: true },
  );

  // Handler for site-content plugin to discover all routes
  context.answer(siteBuilderRoutesContract, async () => routeRegistry.list(), {
    everyProcess: true,
  });

  // Studio edits a site text as the fields of the section it is the copy of.
  context.answer(siteSectionOfTextContract, async ({ request: { id } }) =>
    sectionOfText([...routeRegistry.list(), ...textPages], languages, id),
  );
  // Studio counts the texts a page still lacks in a language.
  context.answer(sitePageTextsContract, async ({ request: { page } }) =>
    pageTexts([...routeRegistry.list(), ...textPages], languages, page),
  );
}
