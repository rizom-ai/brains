import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseInstanceOverrides, resolve } from "@brains/app";
import { isPackageDefinitionPlugin, type Plugin } from "@brains/plugins";
import {
  baseEntitySchema,
  createMockAuthBackend,
  createMockShell,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import { canonicalBrain } from "../../src/model/canonical-brain";

/** A mock shell with the identity types the shell registers before any plugin. */
export function shellWithIdentityTypes(
  servesHttp = false,
): ReturnType<typeof createMockShell> {
  // The site URL a brain's forms serve on, as the app's local runtime gives it.
  const shell = createMockShell({
    servesHttp,
    localSiteUrl: "http://localhost:8080",
  });
  for (const type of ["anchor-profile", "brain-character"]) {
    shell
      .getEntityRegistry()
      .registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type, { isSingleton: true }),
      );
  }
  return shell;
}

/**
 * A brain.yaml's plugins, with the routes the shell collects from them: a
 * declared service or interface builds its routes when it registers, so it
 * is registered on a mock shell first, among the app's other plugins and
 * serving HTTP where the app does, as the shell registers every plugin
 * before it collects routes.
 */
export async function resolveComposition(
  source: string,
  options: { skip?: readonly string[] } = {},
): Promise<Plugin[]> {
  const {
    brain: _brain,
    site: _site,
    ...overrides
  } = parseInstanceOverrides(source);
  const resolved = resolve(canonicalBrain, {}, overrides);
  const plugins = resolved.plugins ?? [];
  for (const plugin of plugins) {
    if (options.skip?.includes(plugin.id)) continue;
    if (isPackageDefinitionPlugin(plugin)) {
      const shell = shellWithIdentityTypes(resolved.http.enabled === true);
      for (const other of plugins) shell.addPlugin(other);
      // Each plugin here gets a separate shell, so the auth-service that
      // registered on its own shell cannot have bound MCP's backend.
      if (
        plugin.id === "mcp" &&
        plugins.some((other) => other.id === "auth-service")
      ) {
        shell.getAuthRegistry().bindBackend(createMockAuthBackend());
      }
      await plugin.register(shell);
    }
  }
  return plugins;
}

/** A test app's plugins, registered. */
export function resolveTestApp(name: string): Promise<Plugin[]> {
  const source = readFileSync(
    join(import.meta.dir, "..", "..", "test-apps", name, "brain.yaml"),
    "utf8",
  );
  // Directory sync serves no routes (its registration test pins that), and
  // registering it reaches the git broker a test app's Git sync names.
  return resolveComposition(source, { skip: ["directory-sync"] });
}
