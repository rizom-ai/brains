import {
  defineRoute,
  defineTool,
  protocol,
  z,
  type InterfaceRouteDefinition,
  type ProtocolSecurityDefinition,
  type ReturnToRouteDefinition,
  type ServiceToolDefinition,
} from "@rizom/brain/services";

// Keep inference: tsc must be able to emit these exports from the packed SDK.
const input = z.object({ title: z.string() });
const output = z.object({ label: z.string() });
export const label = defineTool({
  name: "label",
  description: "Format a reading label",
  input,
  output,
  execute: ({ input }) => ({ label: input.title.trim() }),
}) satisfies ServiceToolDefinition<"label", typeof input, typeof output>;

export const signed = protocol({
  authenticate: () => null,
}) satisfies ProtocolSecurityDefinition;

export const status = defineRoute({
  method: "GET",
  path: "/reading/status",
  security: signed,
  response: output,
  handle: () => ({ label: "ready" }),
}) satisfies InterfaceRouteDefinition;

export const callback = defineRoute({
  method: "GET",
  path: "/reading/return",
  security: signed,
  returnTo: {
    kind: "rizom-studio-workspace",
    id: "reading",
    query: z.object({ connected: z.boolean() }),
  },
  handle: () => ({ connected: true }),
}) satisfies ReturnToRouteDefinition;
