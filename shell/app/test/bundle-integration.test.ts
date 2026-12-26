import { describe, expect, test } from "bun:test";
import {
  withSiteRuntime,
  type IShell,
  type Plugin,
  type PluginCapabilities,
} from "@brains/plugins";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";

/**
 * The permission fields these tests read off a resolved config.
 *
 * Parsing rather than asserting means a resolver that stops emitting `rules`
 * fails here, instead of comparing undefined to the expected array.
 */
const resolvedPermissionsSchema = z.looseObject({
  admins: z.array(z.string()).optional(),
  anchors: z.array(z.string()).optional(),
  trusted: z.array(z.string()).optional(),
  rules: z
    .array(z.looseObject({ pattern: z.string(), level: z.string() }))
    .optional(),
  entityActions: z
    .record(z.string(), z.record(z.string(), z.unknown()))
    .optional(),
});
import { defineBundle } from "../src/bundle-definition";
import {
  defineBrain,
  type BrainDefinition,
  type CapabilityContext,
  type PluginConfig,
  type PluginFactory,
} from "../src/brain-definition";
import { resolve } from "../src/brain-resolver";
import {
  CONVENTIONAL_SITE_PACKAGE_REF,
  InstanceOverridesParseError,
  applyConventionalSiteRefs,
  parseInstanceOverrides,
} from "../src/instance-overrides";
import { registerPackage } from "../src/package-registry";
import type { SitePackage } from "../src/site-package";

interface ConfigPlugin extends Plugin {
  config: PluginConfig;
}

function createPlugin(
  id: string,
  config: PluginConfig,
  entityActionPolicy?: Plugin["entityActionPolicy"],
): ConfigPlugin {
  return {
    id,
    version: "1.0.0",
    type: "service",
    packageName: `@test/${id}`,
    register: async (): Promise<PluginCapabilities> => ({
      tools: [],
      resources: [],
    }),
    config,
    ...(entityActionPolicy ? { entityActionPolicy } : {}),
  };
}

function trackingFactory(
  id: string,
  configs: PluginConfig[] = [],
  entityActionPolicy?: Plugin["entityActionPolicy"],
): PluginFactory {
  return (config) => {
    configs.push(config);
    return createPlugin(id, config, entityActionPolicy);
  };
}

function pluginIds(config: ReturnType<typeof resolve>): string[] {
  return config.plugins?.map(({ id }) => id) ?? [];
}

describe("brain.yaml bundle selection", () => {
  test("parses bundles and rejects the removed legacy selector", () => {
    expect(
      parseInstanceOverrides(`brain: "brain"
bundles: [site, core]
add: [assessment]
remove: [analytics]
`),
    ).toMatchObject({
      bundles: ["site", "core"],
      add: ["assessment"],
      remove: ["analytics"],
    });

    expect(() =>
      parseInstanceOverrides(`brain: brain
preset: core
`),
    ).toThrow(InstanceOverridesParseError);
    expect(() =>
      parseInstanceOverrides(`brain: brain
preset: core
`),
    ).toThrow(/preset/i);
  });

  test("rejects unmigrated CMS member and plugin keys with an actionable command", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["studio", trackingFactory("studio"), {}]],
      interfaces: [],
      bundles: [defineBundle({ id: "core", members: ["studio"] })],
    });

    for (const input of [
      "brain: brain\nbundles: [core]\nadd: [cms]\n",
      "brain: brain\nbundles: [core]\nremove: [cms]\n",
      "brain: brain\nbundles: [core]\nplugins:\n  cms: {}\n",
    ]) {
      expect(() =>
        resolve(definition, {}, parseInstanceOverrides(input)),
      ).toThrow(/cms.*brain config migrate/i);
    }
  });

  test("warns about an add or remove naming no capability, and still boots", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        ["alpha", trackingFactory("alpha"), {}],
        ["beta", trackingFactory("beta"), {}],
        ["gamma", trackingFactory("gamma"), {}],
      ],
      interfaces: [],
      bundles: [defineBundle({ id: "core", members: ["alpha"] })],
    });
    const warnings: string[] = [];
    const logger = {
      ...createMockLogger(),
      warn: (message: string): void => {
        warnings.push(message);
      },
    };

    const config = resolve(
      definition,
      {},
      parseInstanceOverrides(
        "brain: brain\nbundles: [core]\nadd: [beta, playbook]\nremove: [gamma, retired]\n",
      ),
      logger,
    );

    expect(pluginIds(config)).toEqual(["alpha", "beta"]);
    expect(warnings).toEqual([
      'brain.yaml add names "playbook", which is not a capability or interface of this brain; it is ignored. Known: alpha, beta, gamma',
      'brain.yaml remove names "retired", which is not a capability or interface of this brain; it is ignored. Known: alpha, beta, gamma',
    ]);
  });

  test("warns about plugin settings naming no capability, with the near name, and still boots", () => {
    const configs: PluginConfig[] = [];
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        ["directory-sync", trackingFactory("directory-sync", configs), {}],
        ["analytics", trackingFactory("analytics"), {}],
      ],
      interfaces: [["chat", trackingFactory("chat"), (): PluginConfig => ({})]],
      bundles: [defineBundle({ id: "core", members: ["directory-sync"] })],
    });
    const warnings: string[] = [];
    const logger = {
      ...createMockLogger(),
      warn: (message: string): void => {
        warnings.push(message);
      },
    };

    const config = resolve(
      definition,
      {},
      parseInstanceOverrides(`brain: brain
bundles: [core]
add: [analytcs]
plugins:
  directory-sync: { interval: 5 }
  directory-snyc: { interval: 9 }
  analytics: { site: x }
  chat: { room: y }
  playbook: { on: true }
`),
      logger,
    );

    expect(pluginIds(config)).toEqual(["directory-sync"]);
    expect(configs).toEqual([{ interval: 5 }]);
    // A known capability the bundles leave out is not a mistake.
    expect(warnings).toEqual([
      'brain.yaml add names "analytcs", which is not a capability or interface of this brain; it is ignored. Did you mean "analytics"?',
      'brain.yaml plugins names "directory-snyc", which is not a capability or interface of this brain; it is ignored. Did you mean "directory-sync"?',
      'brain.yaml plugins names "playbook", which is not a capability or interface of this brain; it is ignored. Known: analytics, chat, directory-sync',
    ]);
  });

  test("requires explicit selection when a definition declares bundles", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      bundles: [defineBundle({ id: "core", members: ["alpha"] })],
    });

    expect(() => resolve(definition, {})).toThrow(/explicit "bundles"/i);
  });

  test("rejects stale selections when bundle meanings changed", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      bundleContract: "capability-bundles-v1",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      bundles: [defineBundle({ id: "core", members: ["alpha"] })],
    });

    expect(() => resolve(definition, {}, { bundles: ["core"] })).toThrow(
      /predates the active bundle taxonomy/,
    );
    expect(() =>
      resolve(
        definition,
        {},
        {
          bundleContract: "different-contract",
          bundles: ["core"],
        },
      ),
    ).toThrow(/received "different-contract"/);
    expect(
      pluginIds(
        resolve(
          definition,
          {},
          {
            bundleContract: "capability-bundles-v1",
            bundles: ["core"],
          },
        ),
      ),
    ).toEqual(["alpha"]);
  });
});

describe("bundle resolver integration", () => {
  test("selects capabilities in catalog order regardless of YAML bundle order", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        ["alpha", trackingFactory("alpha"), {}],
        ["beta", trackingFactory("beta"), {}],
        ["gamma", trackingFactory("gamma"), {}],
      ],
      interfaces: [],
      bundles: [
        defineBundle({ id: "core", members: ["beta", "alpha"] }),
        defineBundle({ id: "site", members: ["gamma"] }),
      ],
    });

    const forward = resolve(definition, {}, { bundles: ["core", "site"] });
    const reverse = resolve(definition, {}, { bundles: ["site", "core"] });

    expect(pluginIds(forward)).toEqual(["alpha", "beta", "gamma"]);
    expect(pluginIds(reverse)).toEqual(pluginIds(forward));
  });

  test("passes canonical bundles to config callbacks", () => {
    const contexts: CapabilityContext[] = [];
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        [
          "alpha",
          trackingFactory("alpha"),
          (_env, context): PluginConfig => {
            contexts.push(context);
            return {};
          },
        ],
      ],
      interfaces: [],
      bundles: [
        defineBundle({ id: "core", members: ["alpha"] }),
        defineBundle({ id: "site", members: ["alpha"] }),
      ],
    });

    resolve(definition, {}, { bundles: ["site", "core"] });

    expect(contexts).toEqual([{ bundles: ["core", "site"] }]);
  });

  test("applies catalog, bundle, then instance config to capabilities and interfaces", () => {
    const capabilityConfigs: PluginConfig[] = [];
    const interfaceConfigs: PluginConfig[] = [];

    class TestInterface implements Plugin {
      readonly id = "web";
      readonly version = "1.0.0";
      readonly type = "interface" as const;
      readonly packageName = "@test/web";

      constructor(config: PluginConfig) {
        interfaceConfigs.push(config);
      }

      async register(_shell: IShell): Promise<PluginCapabilities> {
        return { tools: [], resources: [] };
      }
    }

    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        [
          "alpha",
          trackingFactory("alpha", capabilityConfigs),
          { nested: { baseOnly: true, shared: "base" } },
        ],
      ],
      interfaces: [
        [
          "web",
          (config: PluginConfig): Plugin => new TestInterface(config),
          (): PluginConfig => ({
            nested: { baseOnly: true, shared: "base" },
          }),
        ],
      ],
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha", "web"],
          config: [
            {
              member: "alpha",
              value: { nested: { bundleOnly: true, shared: "bundle" } },
            },
            {
              member: "web",
              value: { nested: { bundleOnly: true, shared: "bundle" } },
            },
          ],
        }),
      ],
    });

    resolve(
      definition,
      {},
      {
        bundles: ["core"],
        plugins: {
          alpha: { nested: { instanceOnly: true, shared: "instance" } },
          web: { nested: { instanceOnly: true, shared: "instance" } },
        },
      },
    );

    const expected = {
      nested: {
        baseOnly: true,
        bundleOnly: true,
        instanceOnly: true,
        shared: "instance",
      },
    };
    expect(capabilityConfigs).toEqual([expected]);
    expect(interfaceConfigs).toEqual([expected]);
  });

  test("composes definition and bundle instructions in canonical order", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      agentInstructions: ["base"],
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          agentInstructions: ["core"],
        }),
        defineBundle({
          id: "team",
          members: ["alpha"],
          agentInstructions: ["team"],
        }),
      ],
    });

    expect(
      resolve(definition, {}, { bundles: ["team", "core"] }).agentInstructions,
    ).toEqual(["base", "core", "team"]);
  });

  test("applies global eval exclusions before add and remove", () => {
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [
        ["alpha", trackingFactory("alpha"), {}],
        ["beta", trackingFactory("beta"), {}],
      ],
      interfaces: [],
      evalDisable: ["beta"],
      bundles: [defineBundle({ id: "core", members: ["alpha", "beta"] })],
    });

    expect(
      pluginIds(resolve(definition, {}, { bundles: ["core"], mode: "eval" })),
    ).toEqual(["alpha"]);
    expect(
      pluginIds(
        resolve(
          definition,
          {},
          {
            bundles: ["core"],
            mode: "eval",
            add: ["beta"],
            remove: ["alpha"],
          },
        ),
      ),
    ).toEqual(["beta"]);
  });

  test("keeps no-bundle custom definitions on the complete catalog path", () => {
    const completeCatalogDefinition = defineBrain({
      name: "all",
      version: "1.0.0",
      capabilities: [
        ["alpha", trackingFactory("alpha"), {}],
        ["beta", trackingFactory("beta"), {}],
      ],
      interfaces: [],
    });

    expect(pluginIds(resolve(completeCatalogDefinition, {}))).toEqual([
      "alpha",
      "beta",
    ]);
  });

  test("preserves conventional local site package resolution", () => {
    const localSite: SitePackage = withSiteRuntime(
      {
        layouts: { default: () => null },
        routes: [{ id: "home", path: "/", title: "Home" }],
        entityDisplay: {},
      },
      { id: "local-site", config: z.object({}), templates: {} },
    );
    registerPackage(CONVENTIONAL_SITE_PACKAGE_REF, localSite);
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["site-builder", trackingFactory("site-builder"), {}]],
      interfaces: [],
      bundles: [defineBundle({ id: "site", members: ["site-builder"] })],
    });
    const overrides = applyConventionalSiteRefs(
      { bundles: ["site"] },
      { sitePackageRef: CONVENTIONAL_SITE_PACKAGE_REF },
    );

    // The site's runtime registers with the site package, before the bundle.
    expect(pluginIds(resolve(definition, {}, overrides))).toEqual([
      "site-package",
      "site-builder",
    ]);
  });

  test("rejects external alpha plugin factory declarations", () => {
    registerPackage(
      "@rizom/brain-plugin-bundle-calendar",
      trackingFactory("calendar"),
    );
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      bundles: [defineBundle({ id: "core", members: ["alpha"] })],
    });
    expect(() =>
      parseInstanceOverrides(
        'brain: "brain"\nbundles: [core]\nplugins:\n  calendar:\n    package: "@rizom/brain-plugin-bundle-calendar"',
      ),
    ).toThrow("removed alpha external-plugin contract");
    expect(resolve(definition, {}, { bundles: ["core"] }).plugins).toHaveLength(
      1,
    );
  });

  test("creates fresh configs and plugins on repeated bundle resolution", () => {
    const configs: PluginConfig[] = [];
    const definition = defineBrain({
      name: "test",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha", configs), {}]],
      interfaces: [],
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          config: [{ member: "alpha", value: { nested: { enabled: true } } }],
        }),
      ],
    });

    const first = resolve(definition, {}, { bundles: ["core"] });
    const second = resolve(definition, {}, { bundles: ["core"] });

    expect(first.plugins?.[0]).not.toBe(second.plugins?.[0]);
    expect(configs[0]).not.toBe(configs[1]);
    expect(configs).toEqual([
      { nested: { enabled: true } },
      { nested: { enabled: true } },
    ]);
  });
});

describe("bundle permission integration", () => {
  function permissionDefinition(teamOverrides = true): BrainDefinition {
    const policyPlugin = trackingFactory("alpha", [], {
      note: { create: "public" },
    });
    return defineBrain({
      name: "permissions",
      version: "1.0.0",
      capabilities: [["alpha", policyPlugin, {}]],
      interfaces: [],
      permissions: {
        rules: [{ pattern: "mcp:*", level: "admin" }],
        entityActions: { note: { create: "admin" } },
      },
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          permissions: [
            {
              member: "alpha",
              config: {
                rules: [{ pattern: "web-chat:*", level: "admin" }],
                entityActions: { note: { create: "admin" } },
              },
            },
          ],
        }),
        defineBundle({
          id: "team",
          members: [],
          permissions: [
            {
              member: "alpha",
              config: {
                rules: [{ pattern: "web-chat:*", level: "trusted" }],
                entityActions: { note: { create: "trusted" } },
              },
              ...(teamOverrides ? { overrides: "core" } : {}),
            },
          ],
        }),
      ],
    });
  }

  test("applies plugin, definition, bundle, then instance permission precedence", () => {
    const definition = permissionDefinition();
    const bundled = resolve(definition, {}, { bundles: ["team", "core"] });
    const bundledPermissions = resolvedPermissionsSchema.parse(
      bundled.permissions,
    );

    expect(bundledPermissions.rules).toEqual([
      { pattern: "mcp:*", level: "admin" },
      { pattern: "web-chat:*", level: "trusted" },
    ]);
    expect(bundledPermissions.entityActions?.["note"]?.["create"]).toBe(
      "trusted",
    );

    const instance = resolve(
      definition,
      {},
      {
        bundles: ["core", "team"],
        permissions: {
          rules: [{ pattern: "instance:*", level: "public" }],
          entityActions: { note: { create: "public" } },
        },
      },
    );
    const instancePermissions = resolvedPermissionsSchema.parse(
      instance.permissions,
    );

    expect(instancePermissions.rules).toEqual([
      { pattern: "instance:*", level: "public" },
    ]);
    expect(instancePermissions.entityActions?.["note"]?.["create"]).toBe(
      "public",
    );
  });

  test("unions principal seeds and identical permission rules deterministically", () => {
    const definition = defineBrain({
      name: "principals",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      permissions: { admins: ["definition-admin"] },
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          permissions: [
            {
              member: "alpha",
              config: {
                admins: ["core-admin"],
                rules: [{ pattern: "shared:*", level: "admin" }],
              },
            },
          ],
        }),
        defineBundle({
          id: "site",
          members: ["alpha"],
          permissions: [
            {
              member: "alpha",
              config: {
                trusted: ["site-trusted"],
                rules: [{ pattern: "shared:*", level: "admin" }],
              },
            },
          ],
        }),
      ],
    });

    const permissions = resolvedPermissionsSchema.parse(
      resolve(definition, {}, { bundles: ["site", "core"] }).permissions,
    );

    expect(permissions.admins).toEqual(["definition-admin", "core-admin"]);
    expect(permissions.trusted).toEqual(["site-trusted"]);
    expect(permissions.rules).toEqual([
      { pattern: "shared:*", level: "admin" },
    ]);
  });

  test("rejects undeclared and invalid permission conflicts", () => {
    expect(() =>
      resolve(
        permissionDefinition(false),
        {},
        {
          bundles: ["core", "team"],
        },
      ),
    ).toThrow(/permission conflict.*web-chat:\*.*core.*team/i);

    const invalidConfigs: PluginConfig[] = [];
    const invalid = defineBrain({
      name: "invalid",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha", invalidConfigs), {}]],
      interfaces: [],
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          permissions: [
            {
              member: "alpha",
              config: {
                // @ts-expect-error deliberately an invalid rule level: the
                // validation under test is a runtime one, so the test has to
                // supply a value the type forbids.
                rules: [{ pattern: "invalid:*", level: "anchor" }],
              },
            },
          ],
        }),
      ],
    });

    expect(() => resolve(invalid, {}, { bundles: ["core"] })).toThrow(
      /invalid permission contribution.*core/i,
    );
    expect(invalidConfigs).toEqual([]);
  });

  test("removal closes bundle config and permission contributions", () => {
    const definition = permissionDefinition();
    const config = resolve(
      definition,
      {},
      {
        bundles: ["core", "team"],
        remove: ["alpha"],
      },
    );
    const permissions = resolvedPermissionsSchema.parse(config.permissions);

    expect(pluginIds(config)).toEqual([]);
    expect(permissions.rules).toEqual([{ pattern: "mcp:*", level: "admin" }]);
    expect(permissions.entityActions?.["note"]?.["create"]).toBe("admin");
  });
});

describe("group actions across sources", () => {
  type Permissions = NonNullable<BrainDefinition["permissions"]>;
  type GroupActions = NonNullable<Permissions["groupActions"]>;

  function groupDefinition(input: {
    definition?: Permissions;
    core?: GroupActions;
    team?: GroupActions;
    teamOverridesCore?: boolean;
  }): BrainDefinition {
    return defineBrain({
      name: "groups",
      version: "1.0.0",
      capabilities: [["alpha", trackingFactory("alpha"), {}]],
      interfaces: [],
      ...(input.definition ? { permissions: input.definition } : {}),
      bundles: [
        defineBundle({
          id: "core",
          members: ["alpha"],
          permissions: [
            { member: "alpha", config: { groupActions: input.core ?? {} } },
          ],
        }),
        defineBundle({
          id: "team",
          members: [],
          permissions: [
            {
              member: "alpha",
              config: { groupActions: input.team ?? {} },
              ...(input.teamOverridesCore ? { overrides: "core" } : {}),
            },
          ],
        }),
      ],
    });
  }

  const bundles = ["core", "team"];

  test("merges definition, bundle and instance per group and per type", () => {
    const { permissions } = resolve(
      groupDefinition({
        definition: {
          groupActions: { Team: { note: ["create"], link: ["create"] } },
        },
        core: { team: { note: ["create", "update"], doc: ["update"] } },
        team: { Board: { "*": ["create"] } },
      }),
      {},
      {
        bundles,
        permissions: { groupActions: { TEAM: { doc: ["create"] } } },
      },
    );

    expect(permissions?.groupActions).toEqual({
      Team: { note: ["create", "update"], link: ["create"], doc: ["create"] },
      Board: { "*": ["create"] },
    });
  });

  test("leaves the key out when no source configures it", () => {
    const definition = defineBrain({
      name: "plain",
      version: "1.0.0",
      capabilities: [],
      interfaces: [],
    });
    expect(resolve(definition, {}).permissions).not.toHaveProperty(
      "groupActions",
    );
  });

  test("bundles that disagree on a grant conflict unless one overrides", () => {
    const core: GroupActions = { Team: { note: ["create", "update"] } };
    const same: GroupActions = { team: { note: ["update", "create"] } };
    const other: GroupActions = { team: { note: ["create"] } };

    expect(
      resolve(groupDefinition({ core, team: same }), {}, { bundles })
        .permissions?.groupActions,
    ).toEqual(core);
    expect(() =>
      resolve(groupDefinition({ core, team: other }), {}, { bundles }),
    ).toThrow(/permission conflict.*groupActions\.team\.note.*core.*team/i);
    expect(
      resolve(
        groupDefinition({ core, team: other, teamOverridesCore: true }),
        {},
        { bundles },
      ).permissions?.groupActions,
    ).toEqual({ team: { note: ["create"] } });
  });

  test("rejects a grant of an action the policy never allows", () => {
    expect(() =>
      resolve(
        groupDefinition({}),
        {},
        {
          bundles,
          permissions: {
            groupActions: { Team: { "anchor-profile": ["create", "update"] } },
          },
        },
      ),
    ).toThrow(
      'Invalid group actions for "Team": "create" on "anchor-profile" is set to never, which no group can override',
    );
    // A level inherited from "*" counts as well.
    expect(() =>
      resolve(
        groupDefinition({
          definition: {
            entityActions: { "*": { delete: "never" } },
            groupActions: { Team: { note: ["delete"] } },
          },
        }),
        {},
        { bundles },
      ),
    ).toThrow(/"delete" on "note" is set to never/);
  });

  test('accepts a "*" grant beside types that never allow the action', () => {
    const groupActions: GroupActions = { Team: { "*": ["create"] } };
    expect(
      resolve(
        groupDefinition({}),
        {},
        { bundles, permissions: { groupActions } },
      ).permissions?.groupActions,
    ).toEqual(groupActions);
  });

  test("rejects publish without update from any source", () => {
    const groupActions: GroupActions = { Team: { "*": ["publish"] } };
    expect(() =>
      resolve(
        groupDefinition({ definition: { groupActions } }),
        {},
        { bundles },
      ),
    ).toThrow(/Team.*publish requires update/s);
    expect(() =>
      resolve(groupDefinition({ core: groupActions }), {}, { bundles }),
    ).toThrow(/Team.*publish requires update/s);
    expect(() =>
      resolve(
        groupDefinition({}),
        {},
        { bundles, permissions: { groupActions } },
      ),
    ).toThrow(/Team.*publish requires update/s);
  });
});
