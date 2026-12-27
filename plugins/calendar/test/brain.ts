import {
  createMockAuthBackend,
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  createAgentCapabilityTools,
  type AuthBackend,
  type Plugin,
  type StudioWorkspaceActor,
  type Tool,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { MemoryAccountSettings } from "./account-settings";
import type { CalendarDeps } from "../src";
import { calendarPlugins } from "./calendar-plugins";

export const NOW: Date = new Date("2027-03-10T08:00:00Z");

export const ADMIN = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  isAnchor: true,
} as const;

export const MEMBER = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "member" },
  userPermissionLevel: "trusted",
  isAnchor: false,
} as const;

type Session = NonNullable<Awaited<ReturnType<AuthBackend["resolveSession"]>>>;

/** The owner's browser session: an Admin, and the brain's Anchor. */
export const OWNER_SESSION: Session = {
  userId: "owner",
  personId: "person-owner",
  displayName: "Ada",
  role: "admin",
  status: "active",
  permissionLevel: "admin",
  isAnchor: true,
};

/** What a tool answers. */
export interface Answer {
  success?: boolean | undefined;
  data?: unknown;
  error?: string | undefined;
  /** A destructive action asks first, and runs when called again with `args`. */
  needsConfirmation?: boolean | undefined;
  args?: Record<string, unknown> | undefined;
}
const answerSchema: z.ZodType<Answer> = z.looseObject({
  success: z.boolean().optional(),
  data: z.unknown().optional(),
  error: z.string().optional(),
  needsConfirmation: z.boolean().optional(),
  args: z.record(z.string(), z.unknown()).optional(),
});

const pageSchema = z.object({ view: z.record(z.string(), z.unknown()) });

/** The owner in Studio. */
export const OWNER_IN_STUDIO: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

/** A team member in Studio. */
export const MEMBER_IN_STUDIO: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "member",
  actor: { kind: "user", userId: "member" },
  userPermissionLevel: "trusted",
  visibilityScope: "shared",
  isAnchor: false,
};

/** A brain with the calendar installed, and what a test reaches of it. */
export interface CalendarBrain {
  readonly harness: ReturnType<typeof createPluginHarness>;
  readonly plugins: Plugin[];
  /** Call one of the calendar's tools as a caller. */
  call(
    name: string,
    input: Record<string, unknown>,
    caller?: typeof ADMIN | typeof MEMBER,
  ): Promise<Answer>;
  /** The Calendar page as Studio draws it for someone. */
  page(
    actor?: StudioWorkspaceActor,
    query?: Record<string, string>,
  ): Promise<{ view: Record<string, unknown> }>;
  /** What the brain reads when someone asks about the page. */
  asked(query: Record<string, string>): unknown;
  /** Run one of the page's actions as someone. */
  pageAct(
    actionId: string,
    input: Record<string, unknown>,
    actor?: StudioWorkspaceActor,
  ): Promise<unknown>;
  /** Who the browser is signed in as; nobody when undefined. */
  session: Session | undefined;
  /** The account settings the brain keeps, tokens among them. */
  accountSettings: MemoryAccountSettings;
  /** Ask one of the calendar's HTTP routes. */
  request(url: string, init?: RequestInit): Promise<Response>;
  /** Keep an event, as system_create does. */
  event(
    title: string,
    fields: Record<string, unknown>,
    options?: {
      visibility?: "restricted" | "shared" | "public";
      notes?: string;
    },
  ): Promise<void>;
}

export async function calendarBrain(
  deps: CalendarDeps = {},
  config: Record<string, unknown> = { timezone: "Europe/Amsterdam" },
): Promise<CalendarBrain> {
  const harness = createPluginHarness<Plugin>({
    dataDir: "/tmp/test-calendar",
    domain: "brain.example",
    encryptionKey: "a".repeat(32),
    // The callers are signed in: the owner an Admin, the member trusted.
    resolvePrincipal: async (actor) =>
      actor.kind === "user"
        ? {
            userId: actor.userId,
            permissionLevel: actor.userId === "owner" ? "admin" : "trusted",
          }
        : null,
  });
  const shell = harness.getMockShell();
  const accountSettings = new MemoryAccountSettings();
  shell.getAccountSettingsRegistry().bindBackend(accountSettings);
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      resolveSession: async () => brain.session,
      listUsers: async () =>
        brain.session ? [brain.session] : [OWNER_SESSION],
    }),
  );
  const { registered } = recordStudioWorkspaces(shell);
  const plugins = calendarPlugins({ now: () => NOW, ...deps }, config);
  const workspace = (): (typeof registered)[number] => {
    const found = registered.find(({ id }) => id === "calendar:calendar");
    if (!found) throw new Error("The Calendar page was not registered");
    return found;
  };
  const tools: Tool[] = [];
  for (const plugin of plugins) {
    tools.push(...(await harness.installPlugin(plugin)).tools);
  }
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  tools.push(...createAgentCapabilityTools(shell.getAgentCapabilityRegistry()));
  const brain: CalendarBrain = {
    session: OWNER_SESSION,
    accountSettings,
    harness,
    plugins,
    call: async (name, input, caller = ADMIN) => {
      const tool = tools.find((candidate) => candidate.name === name);
      if (!tool)
        throw new Error(
          `No tool ${name}: ${tools.map((t) => t.name).join(", ")}`,
        );
      return answerSchema.parse(await tool.handler(input, caller));
    },
    page: async (actor = OWNER_IN_STUDIO, query = {}) =>
      pageSchema.parse(await workspace().dataProvider(actor, query)),
    pageAct: async (actionId, input, actor = OWNER_IN_STUDIO) => {
      const handler = workspace().actionHandler;
      if (!handler) throw new Error("The Calendar page takes no actions");
      return handler({ actionId, input }, actor);
    },
    asked: (query) => workspace().ask?.reading(query),
    request: async (url, init) => {
      const { pathname } = new URL(url);
      const method = init?.method ?? "GET";
      const route = plugins
        .flatMap((plugin) => plugin.getWebRoutes?.() ?? [])
        .find(
          (candidate) =>
            (candidate.method ?? "GET") === method &&
            (candidate.match === "prefix"
              ? pathname.startsWith(`${candidate.path}/`)
              : candidate.path === pathname),
        );
      if (!route) return new Response("no route", { status: 404 });
      return route.handler(new Request(url, init), {
        remoteAddress: "127.0.0.1",
      });
    },
    event: async (title, fields, options = {}) => {
      const result = await harness
        .getEntityRegistry()
        .getCreateInterceptor("event")?.(
        {
          entityType: "event",
          title,
          visibility: options.visibility ?? "restricted",
          ...(options.notes ? { content: options.notes } : { prompt: title }),
          fields,
        },
        { interfaceType: "mcp", actor: { kind: "user", userId: "owner" } },
      );
      if (!JSON.stringify(result).includes('"created"')) {
        throw new Error(`Event not created: ${JSON.stringify(result)}`);
      }
    },
  };
  return brain;
}
