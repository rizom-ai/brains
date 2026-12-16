import type { InstanceOverrides } from "@brains/app/instance-overrides";

/**
 * Whether `brain.yaml` asks for MCP over stdio. The client that launches such
 * a brain parses the launched process's stdout as the protocol and writes
 * requests to its stdin, so those two streams belong to the one process that
 * hosts the transport.
 *
 * Read from `brain.yaml` alone: the supervisor decides how to start its
 * children before any of them exists and without loading the brain, and each
 * child reads the same file through the same function.
 */
export function servesMcpOverStdio(
  config: Pick<InstanceOverrides, "plugins">,
): boolean {
  return config.plugins?.["mcp"]?.["transport"] === "stdio";
}
