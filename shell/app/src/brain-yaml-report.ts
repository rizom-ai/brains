import type { Logger } from "@brains/utils/logger";
import { knownNameHint } from "@brains/utils/string-utils";
import type { BrainDefinition } from "./brain-definition";
import type { BrainYaml, InstanceOverrides } from "./instance-overrides";
import type { ResolvedBrainSelection } from "./resolver/active-ids";
import type { PermissionEntityTypes } from "./types";

/*
 * What a person wrote in brain.yaml that the brain ignores, named in the log.
 * None of it is refused, so a deployed brain that names a capability a
 * release folded away still boots. Only what the file itself says is named:
 * a key the build or the brain adds is nobody's mistake to correct.
 */

/** Fields `site`, `permissions` and any other open section does not have. */
export function warnUnknownFields(written: BrainYaml, logger: Logger): void {
  for (const { path, field, known } of written.unknownFields) {
    logger.warn(
      `brain.yaml ${path} names "${field}", which is not a setting there; it is ignored. ${knownNameHint(field, known)}`,
    );
  }
}

/**
 * Members `add`, `remove` and `plugins` name that this brain does not have,
 * and settings for one it has but the bundles leave out.
 */
export function warnUnusedSelections(
  definition: BrainDefinition,
  selection: ResolvedBrainSelection,
  { overrides }: BrainYaml,
  logger: Logger,
): void {
  const known = [
    ...definition.capabilities.map(([id]) => id),
    ...definition.interfaces.map(([id]) => id),
  ];
  const catalog = new Set(known);
  const plugins = Object.keys(overrides.plugins ?? {});
  const named = {
    add: overrides.add ?? [],
    remove: overrides.remove ?? [],
    plugins,
  };
  for (const [setting, members] of Object.entries(named)) {
    for (const member of members) {
      if (catalog.has(member)) continue;
      logger.warn(
        `brain.yaml ${setting} names "${member}", which is not a capability or interface of this brain; it is ignored. ${knownNameHint(member, known)}`,
      );
    }
  }

  // Left out on purpose: by the file itself, or for the length of an eval.
  const leftOut = new Set([
    ...(overrides.remove ?? []),
    ...(overrides.mode === "eval" ? selection.resolution.evalDisable : []),
  ]);
  for (const member of plugins) {
    if (
      !catalog.has(member) ||
      selection.activeIds.has(member) ||
      leftOut.has(member)
    )
      continue;
    logger.warn(
      `brain.yaml plugins names "${member}", which exists but is not part of this brain; its settings are ignored. To use it, name it under add or select a bundle that has it.`,
    );
  }
}

/** The entity types each permission setting of the file names. */
export function permissionEntityTypes({
  permissions,
}: Pick<InstanceOverrides, "permissions">): PermissionEntityTypes {
  const settings = {
    "permissions.entityActions": permissions?.entityActions ?? {},
    ...Object.fromEntries(
      Object.entries(permissions?.groupActions ?? {}).map(([group, grants]) => [
        `permissions.groupActions.${group}`,
        grants,
      ]),
    ),
  };
  return Object.fromEntries(
    Object.entries(settings).map(([setting, rules]) => [
      setting,
      // "*" stands for every type.
      Object.keys(rules).filter((type) => type !== "*"),
    ]),
  );
}

/**
 * Entity types the file sets permissions for that no plugin registered. Which
 * ones there are is known only once the brain has started.
 */
export function warnUnknownEntityTypes(
  named: PermissionEntityTypes,
  known: readonly string[],
  logger: Logger,
): void {
  for (const [setting, types] of Object.entries(named)) {
    for (const type of types) {
      if (known.includes(type)) continue;
      logger.warn(
        `brain.yaml ${setting} names "${type}", which is not an entity type of this brain; it is ignored. ${knownNameHint(type, known)}`,
      );
    }
  }
}
