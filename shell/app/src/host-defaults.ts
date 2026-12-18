import type { BrainDefinition } from "./brain-definition";
import type { InstanceOverrides } from "./instance-overrides";

/** Decide the runtime's listeners from the selected bundles, without booting it. */
export function resolveHostDefaults(
  definition: Pick<BrainDefinition, "http" | "bundles">,
  overrides?: Pick<InstanceOverrides, "bundles" | "http" | "mode">,
): {
  httpEnabled: boolean;
  mcpTransport: "http" | "stdio";
  activeBundles: NonNullable<BrainDefinition["bundles"]>;
} {
  const activeBundles = (definition.bundles ?? []).filter(({ id }) =>
    overrides?.bundles?.includes(id),
  );
  const httpEnabled =
    overrides?.http?.enabled ??
    (definition.http === true ||
      (overrides?.mode !== "eval" &&
        activeBundles.some((bundle) => bundle.http)));
  return {
    httpEnabled,
    mcpTransport: httpEnabled ? "http" : "stdio",
    activeBundles,
  };
}
