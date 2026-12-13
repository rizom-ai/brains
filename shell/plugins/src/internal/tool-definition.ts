import type { Tool } from "@brains/mcp-service";

// Registration wraps a tool's handler and spreads its properties. A symbol
// preserves declaration identity through that copy and across runtime bundles
// without putting the declaration in the serialized tool description.
export const toolDefinition: unique symbol = Symbol.for(
  "brains.toolDefinition",
);

export function matchesToolDefinition(tool: Tool, definition: object): boolean {
  return toolDefinition in tool && tool[toolDefinition] === definition;
}
