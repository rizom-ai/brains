import {
  defineAccountSettings,
  defineDaemon,
  defineRoute,
  protocol,
  z,
  type AccountInterfaceDaemonDefinition,
  type InterfaceDaemonDefinition,
  type InterfaceRouteDefinition,
  type ProtocolSecurityDefinition,
  type ReturnToRouteDefinition,
} from "@rizom/brain/interfaces";

// Each exported definition must keep its inferred type in the emitted .d.ts.
export const feed = defineDaemon({
  id: "feed",
  async run({ health }) {
    health.ready();
  },
}) satisfies InterfaceDaemonDefinition;

const settings = defineAccountSettings({
  title: "Feed",
  schema: z.object({ url: z.url() }),
  fields: { url: { label: "Feed URL" } },
});
export const connection = defineDaemon({
  id: "connection",
  forAccounts: settings,
  async run({ health }) {
    health.ready();
  },
}) satisfies AccountInterfaceDaemonDefinition<typeof settings>;

export const signed = protocol({
  authenticate: () => null,
}) satisfies ProtocolSecurityDefinition;

export const status = defineRoute({
  method: "GET",
  path: "/feed/status",
  security: signed,
  response: z.object({ ready: z.boolean() }),
  handle: () => ({ ready: true }),
}) satisfies InterfaceRouteDefinition;

export const callback = defineRoute({
  method: "GET",
  path: "/feed/return",
  security: signed,
  returnTo: {
    kind: "rizom-studio-workspace",
    id: "feed",
    query: z.object({ connected: z.boolean() }),
  },
  handle: () => ({ connected: true }),
}) satisfies ReturnToRouteDefinition;
