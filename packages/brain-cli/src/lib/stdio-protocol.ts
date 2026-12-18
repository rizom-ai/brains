import {
  resolveBrainPackageName,
  resolveBundleMembers,
  resolveHostDefaults,
  type InstanceOverrides,
} from "@brains/app/instance-overrides";
import { canonicalBundles } from "../model/canonical-bundles";

/**
 * The supervisor must reserve the client's streams before starting children.
 * It can read the canonical bundle data, but not load an external definition
 * to guess which interfaces it provides or whether it hosts HTTP.
 */
export function servesMcpOverStdio(config: InstanceOverrides): boolean {
  const explicit = config.plugins?.["mcp"]?.["transport"];
  if (
    !config.bundles ||
    resolveBrainPackageName(config.brain) !== "@rizom/brain/model"
  ) {
    return explicit === "stdio";
  }

  const { mcpTransport, activeBundles } = resolveHostDefaults(
    { bundles: canonicalBundles },
    config,
  );
  const { activeMembers } = resolveBundleMembers(activeBundles, {
    catalogIds: ["mcp"],
    mode: config.mode,
    add: config.add,
    remove: config.remove,
  });
  return (
    activeMembers.includes("mcp") && (explicit ?? mcpTransport) === "stdio"
  );
}
