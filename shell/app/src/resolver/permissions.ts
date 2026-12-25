import type { Plugin } from "@brains/plugins";
import {
  entityActionPolicyConfigSchema,
  groupActionPolicyConfigSchema,
  mergeGroupActions,
  type EntityActionPolicyConfig,
  type EntityActionPolicyRule,
  type EntityActionRequiredLevel,
  type GroupActionPolicyConfig,
  type PermissionConfig,
} from "@brains/templates";
import { formatZodIssues } from "@brains/utils/zod-issues";
import type { BrainDefinition } from "../brain-definition";
import type { InstanceOverrides } from "../instance-overrides";

const PLATFORM_ENTITY_ACTION_DEFAULTS: EntityActionPolicyConfig = {
  "*": {
    create: "admin",
    update: "admin",
    delete: "admin",
    extract: "admin",
    publish: "admin",
  },
  "anchor-profile": {
    create: "never",
    update: "admin",
    delete: "never",
  },
  "brain-character": {
    create: "never",
    update: "admin",
    delete: "never",
  },
};

/** Build permissions in platform → plugin → definition → bundle → instance order. */
export function buildPermissions(
  definitionPerms: BrainDefinition["permissions"],
  bundlePerms: PermissionConfig | undefined,
  overrides?: Omit<InstanceOverrides, "brain">,
  plugins: Plugin[] = [],
): { permissions: Record<string, unknown> } | Record<string, never> {
  const yamlPerms = overrides?.permissions;
  const pluginEntityActions = mergePluginEntityActions(plugins);
  const permissionDefaults = mergePermissionDefaults(
    definitionPerms,
    bundlePerms,
  );

  const entityActions = mergeEntityActions(
    PLATFORM_ENTITY_ACTION_DEFAULTS,
    pluginEntityActions,
    definitionPerms?.entityActions,
    bundlePerms?.entityActions,
    yamlPerms?.entityActions,
  );
  validatePublishPolicy(entityActions);

  const groupActions = mergeGroupActions(
    parseGroupActions(definitionPerms?.groupActions),
    parseGroupActions(bundlePerms?.groupActions),
    parseGroupActions(yamlPerms?.groupActions),
  );
  validateGroupActions(groupActions, entityActions);

  return {
    permissions: {
      ...permissionDefaults,
      // Top-level values remain a compatibility input path.
      ...(overrides?.admins && { admins: overrides.admins }),
      ...(overrides?.anchors && { anchors: overrides.anchors }),
      ...(overrides?.trusted && { trusted: overrides.trusted }),
      // The nested permissions section takes priority.
      ...(yamlPerms?.admins && { admins: yamlPerms.admins }),
      ...(yamlPerms?.anchors && { anchors: yamlPerms.anchors }),
      ...(yamlPerms?.trusted && { trusted: yamlPerms.trusted }),
      ...(yamlPerms?.rules && { rules: yamlPerms.rules }),
      ...(entityActions && { entityActions }),
      ...(groupActions && { groupActions }),
    },
  };
}

function unionPrincipals(
  base: readonly string[] | undefined,
  contribution: readonly string[] | undefined,
): string[] | undefined {
  if (!base && !contribution) return undefined;
  return [...new Set([...(base ?? []), ...(contribution ?? [])])];
}

function mergePermissionRules(
  base: PermissionConfig["rules"],
  contribution: PermissionConfig["rules"],
): PermissionConfig["rules"] {
  if (!base && !contribution) return undefined;
  const rules = new Map(
    (base ?? []).map((rule) => [rule.pattern, { ...rule }]),
  );
  for (const rule of contribution ?? []) {
    rules.set(rule.pattern, { ...rule });
  }
  return [...rules.values()];
}

function mergePermissionDefaults(
  definitionPerms: BrainDefinition["permissions"],
  bundlePerms: PermissionConfig | undefined,
): PermissionConfig {
  const admins = unionPrincipals(definitionPerms?.admins, bundlePerms?.admins);
  const anchors = unionPrincipals(
    definitionPerms?.anchors,
    bundlePerms?.anchors,
  );
  const trusted = unionPrincipals(
    definitionPerms?.trusted,
    bundlePerms?.trusted,
  );
  const rules = mergePermissionRules(
    definitionPerms?.rules,
    bundlePerms?.rules,
  );

  return {
    ...(admins ? { admins } : {}),
    ...(anchors ? { anchors } : {}),
    ...(trusted ? { trusted } : {}),
    ...(rules ? { rules } : {}),
  };
}

function mergePluginEntityActions(
  plugins: Plugin[],
): EntityActionPolicyConfig | undefined {
  const validated: EntityActionPolicyConfig[] = [];
  for (const plugin of plugins) {
    if (!plugin.entityActionPolicy) continue;
    const parsed = entityActionPolicyConfigSchema.safeParse(
      plugin.entityActionPolicy,
    );
    if (!parsed.success) {
      throw new Error(
        `Plugin "${plugin.id}" declared an invalid entityActionPolicy: ${parsed.error.message}`,
      );
    }
    validated.push(parsed.data);
  }
  return mergeEntityActions(...validated);
}

function mergeEntityActions(
  ...sources: Array<EntityActionPolicyConfig | undefined>
): EntityActionPolicyConfig | undefined {
  if (!sources.some(Boolean)) return undefined;

  const merged: EntityActionPolicyConfig = {};
  for (const source of sources) {
    if (!source) continue;
    for (const [entityType, actions] of Object.entries(source)) {
      merged[entityType] = {
        ...(merged[entityType] ?? {}),
        ...actions,
      };
    }
  }

  return merged;
}

const ENTITY_ACTION_RESTRICTIVENESS: Record<EntityActionRequiredLevel, number> =
  {
    public: 0,
    trusted: 1,
    admin: 2,
    never: 3,
  };

function resolveEntityActions(
  policy: EntityActionPolicyConfig,
  entityType: string,
): EntityActionPolicyRule {
  return {
    ...(policy["*"] ?? {}),
    ...(policy[entityType] ?? {}),
  };
}

function parseGroupActions(
  config: PermissionConfig["groupActions"],
): GroupActionPolicyConfig | undefined {
  const parsed = groupActionPolicyConfigSchema.optional().safeParse(config);
  if (!parsed.success) {
    throw new Error(`Invalid group actions: ${formatZodIssues(parsed.error)}`);
  }
  return parsed.data;
}

/** `never` is absolute, so granting such an action by name is a mistake. */
function validateGroupActions(
  groupActions: GroupActionPolicyConfig | undefined,
  policy: EntityActionPolicyConfig | undefined,
): void {
  if (!groupActions || !policy) return;

  for (const [group, grants] of Object.entries(groupActions)) {
    for (const [entityType, actions] of Object.entries(grants)) {
      // A "*" grant simply does not reach the actions set to never.
      if (entityType === "*") continue;
      const resolved = resolveEntityActions(policy, entityType);
      const forbidden = actions.find((action) => resolved[action] === "never");
      if (forbidden) {
        throw new Error(
          `Invalid group actions for "${group}": "${forbidden}" on "${entityType}" is set to never, which no group can override`,
        );
      }
    }
  }
}

/** Publishing must never be easier than editing. */
function validatePublishPolicy(
  policy: EntityActionPolicyConfig | undefined,
): void {
  if (!policy) return;

  for (const entityType of Object.keys(policy)) {
    const resolved = resolveEntityActions(policy, entityType);
    if (!resolved.update || !resolved.publish) continue;

    if (
      ENTITY_ACTION_RESTRICTIVENESS[resolved.publish] <
      ENTITY_ACTION_RESTRICTIVENESS[resolved.update]
    ) {
      throw new Error(
        `Invalid entity action policy for "${entityType}": publish must be at least as restrictive as update`,
      );
    }
  }
}
