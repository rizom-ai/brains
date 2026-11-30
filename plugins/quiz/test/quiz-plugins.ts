import {
  instantiatePluginPackageDefinition,
  type Plugin,
  type WebRouteDefinition,
} from "@brains/plugins";
import { QUIZ_DEPENDENCIES } from "../src";
import type { QuizPluginConfig } from "../src/config";
import { createQuizPackage } from "../src/plugin";
import packageJson from "../package.json";

const metadata = { name: packageJson.name, version: packageJson.version };

/**
 * The quiz package's plugins, as the canonical brain composes it under
 * its class's plugin id and dependencies: the quiz-result and quiz-report
 * types' plugins, then the quiz service.
 */
export function createQuizPlugins(config: QuizPluginConfig = {}): Plugin[] {
  return instantiatePluginPackageDefinition(
    createQuizPackage(),
    config,
    metadata,
    { pluginId: "quiz", dependencies: QUIZ_DEPENDENCIES },
  );
}

/** The quiz-result type's plugin alone, as the package installs it. */
export function createQuizResultPlugin(): Plugin {
  const [plugin] = createQuizPlugins();
  if (!plugin) throw new Error("The package installs no quiz-result plugin");
  return plugin;
}

/** The quiz service as a test drives it: its routes and its lifecycle. */
export type QuizService = Plugin & {
  getWebRoutes(): WebRouteDefinition[];
  ready(): Promise<void>;
  shutdown(): Promise<void>;
};

function asService(plugin: Plugin | undefined): QuizService {
  if (!plugin?.getWebRoutes || !plugin.ready || !plugin.shutdown)
    throw new Error("The package installs no service plugin");
  const { getWebRoutes, ready, shutdown } = plugin;
  return Object.assign(plugin, {
    getWebRoutes: (): WebRouteDefinition[] => getWebRoutes.call(plugin),
    ready: (): Promise<void> => ready.call(plugin),
    shutdown: (): Promise<void> => shutdown.call(plugin),
  });
}

/** The quiz service alone, as the package installs it. */
export function createQuizPlugin(config: QuizPluginConfig = {}): QuizService {
  return asService(createQuizPlugins(config).at(-1));
}

/** The package's types' plugins, and its service as a test drives it. */
export function createQuizPluginPair(
  config: QuizPluginConfig = {},
): [Plugin[], QuizService] {
  const plugins = createQuizPlugins(config);
  return [plugins.slice(0, -1), asService(plugins.at(-1))];
}
