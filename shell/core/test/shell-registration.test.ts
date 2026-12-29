import { describe, expect, it } from "bun:test";
import { EntityRegistry } from "@brains/entity-service";
import {
  FatalPluginConfigurationError,
  PluginManager,
  type Plugin,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import {
  initializeConfiguredPlugins,
  registerBrainCharacterSupport,
} from "../src/initialization/shell-registration";

describe("shell entity registration", () => {
  it("registers brain-character as excluded from derived projections", () => {
    const registry = EntityRegistry.createFresh(createSilentLogger());

    registerBrainCharacterSupport(registry, createSilentLogger());

    expect(registry.getEntityTypeConfig("brain-character")).toMatchObject({
      projectionSource: false,
      projectionSourceRole: "excluded",
    });
  });

  it("registers brain-character as always public, the brain's public identity", () => {
    const registry = EntityRegistry.createFresh(createSilentLogger());

    registerBrainCharacterSupport(registry, createSilentLogger());

    expect(
      registry.getEntityTypeConfig("brain-character").fixedVisibility,
    ).toBe("public");
  });
});

describe("configured plugin initialization", () => {
  function failingInterface(error: Error): Plugin {
    return {
      id: "failing-interface",
      packageName: "@test/failing-interface",
      version: "1.0.0",
      type: "interface",
      requiresDaemonStartup: () => false,
      register: async (): Promise<never> => {
        throw error;
      },
    };
  }

  async function initialize(plugin: Plugin): Promise<PluginManager> {
    const shell = createMockShell({ logger: createSilentLogger() });
    const pluginManager = PluginManager.createFresh(
      createSilentLogger(),
      shell.getDaemonRegistry(),
    );
    pluginManager.setShell(shell);
    await initializeConfiguredPlugins({
      plugins: [plugin],
      pluginManager,
      logger: createSilentLogger(),
      initOptions: undefined,
    });
    return pluginManager;
  }

  it("answers that an interface is installed while the worker registers, though it runs none", async () => {
    const seen: boolean[] = [];
    const reader: Plugin = {
      id: "reader",
      packageName: "@test/reader",
      version: "1.0.0",
      type: "service",
      register: async (shell) => {
        seen.push(shell.hasPlugin("chat"), shell.hasPlugin("absent"));
        return { tools: [], resources: [] };
      },
    };
    const chat: Plugin = {
      id: "chat",
      packageName: "@test/chat",
      version: "1.0.0",
      type: "interface",
      register: async (): Promise<never> => {
        throw new Error("the worker runs no interface");
      },
    };
    const shell = createMockShell({ logger: createSilentLogger() });
    const pluginManager = PluginManager.createFresh(
      createSilentLogger(),
      shell.getDaemonRegistry(),
    );
    shell.hasPlugin = (id): boolean => pluginManager.hasPlugin(id);
    pluginManager.setShell(shell);
    await initializeConfiguredPlugins({
      plugins: [reader, chat],
      pluginManager,
      logger: createSilentLogger(),
      initOptions: { registrationContext: { executionOnly: true } },
    });

    expect(seen).toEqual([true, false]);
    expect(pluginManager.hasPlugin("chat")).toBe(true);
    expect(pluginManager.getAllPluginIds()).toEqual(["reader"]);
  });

  it("fails the boot on a fatal configuration error from a plugin whose daemon is optional", async () => {
    const fatal = new FatalPluginConfigurationError(
      "failing-interface",
      "this setting is refused here",
    );

    return expect(initialize(failingInterface(fatal))).rejects.toBe(fatal);
  });

  it("only records an ordinary registration error from a plugin whose daemon is optional", async () => {
    const ordinary = new Error("ordinary registration failure");

    const pluginManager = await initialize(failingInterface(ordinary));

    expect(pluginManager.getFailedPlugins()).toEqual([
      { id: "failing-interface", error: ordinary },
    ]);
  });
});
