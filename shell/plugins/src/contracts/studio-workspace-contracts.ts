import type { ActorRef, EntitySharingTarget } from "@brains/contracts";
import type { OperatorConversation } from "../operator/operator-context-contract";
import type { ContentVisibility } from "@brains/entity-service";
import type { UserPermissionLevel } from "@brains/templates";
import { z } from "@brains/utils/zod";
import {
  entityLifecycleSchema,
  type EntityLifecycleSchema,
} from "../operator/entity-lifecycle";

export const DECLARATIVE_STUDIO_WORKSPACE_RENDERER =
  "DeclarativeOperatorWorkspace";

export interface StudioWorkspaceActor {
  /** Studio for a person in the browser; the agent for one in a conversation. */
  interfaceType: "studio" | "agent";
  userId: string;
  /** The signed-in person's name, for providers that record who acted. */
  displayName?: string | undefined;
  actor: ActorRef;
  /** What the actor may read here. */
  userPermissionLevel: UserPermissionLevel;
  /** The actor's own level in a shared place, which only authorizes. */
  actorPermissionLevel?: UserPermissionLevel | undefined;
  visibilityScope: ContentVisibility;
  isAnchor: boolean;
  /** The conversation the brain's agent acts in; none in Studio. */
  conversation?: OperatorConversation | undefined;
}

/**
 * Entity types a workspace covers, resolved per actor so descriptors never
 * disclose types the actor cannot act on.
 */
export type StudioWorkspaceEntityTypesResolver = (
  actor: StudioWorkspaceActor,
) => string[] | Promise<string[]>;
export type StudioWorkspaceAccessHandler = (
  actor: StudioWorkspaceActor,
) => boolean | Promise<boolean>;
/** A one-shot read of the current Library selection. The host owns paging,
 * filters and projection; the provider supplies its own caller's reach. */
export type LibrarySelectionRead = (
  entityType: string,
  view: {
    readonly visibilityScope: ContentVisibility;
    readonly keptTargets?: readonly EntitySharingTarget[];
  },
) => Promise<void>;
export type LibraryProvider = (
  actor: StudioWorkspaceActor,
  read: LibrarySelectionRead,
  signal: AbortSignal,
) => Promise<void>;
export type StudioWorkspaceDataProvider = (
  actor: StudioWorkspaceActor,
  query?: unknown,
  signal?: AbortSignal,
) => Promise<unknown>;
export type StudioWorkspaceActionHandler = (
  request: unknown,
  actor: StudioWorkspaceActor,
  signal?: AbortSignal,
) => Promise<unknown>;
/** Bounded attention count shown in the workspace rail. */
export type StudioWorkspaceBadgeProvider = (
  actor: StudioWorkspaceActor,
) => number | undefined | Promise<number | undefined>;

/**
 * One thing that needs the person, as Home's "Needs you" lists it: what it
 * is, why, how urgent, and the verb that clears it. The verb opens the
 * workspace that holds it, with the query named.
 */
export const studioAttentionItemSchema: z.ZodObject<
  {
    id: z.ZodString;
    title: z.ZodString;
    detail: z.ZodOptional<z.ZodString>;
    severity: z.ZodEnum<{ error: "error"; warn: "warn"; info: "info" }>;
    action: z.ZodObject<
      {
        label: z.ZodString;
        query: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
      },
      z.core.$strict
    >;
    inboxSources: z.ZodOptional<z.ZodArray<z.ZodString>>;
  },
  z.core.$strict
> = z.strictObject({
  id: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(200),
  detail: z.string().trim().min(1).max(500).optional(),
  severity: z.enum(["error", "warn", "info"]),
  action: z.strictObject({
    label: z.string().trim().min(1).max(40),
    query: z.record(z.string().min(1).max(60), z.string().max(500)).optional(),
  }),
  /**
   * The Inbox sources whose items this one counts. A dashboard widget that
   * counts the same things (`attentionInInbox`) is then not listed beside it.
   */
  inboxSources: z.array(z.string().min(1).max(120)).max(100).optional(),
});

export type StudioAttentionItem = z.output<typeof studioAttentionItemSchema>;

/** What in a workspace needs the person now; empty when nothing does. */
export type StudioWorkspaceAttentionProvider = (
  actor: StudioWorkspaceActor,
) => readonly StudioAttentionItem[] | Promise<readonly StudioAttentionItem[]>;

type StudioWorkspaceAliasSchema = z.ZodObject<
  {
    id: z.ZodString;
    query: z.ZodRecord<z.ZodString, z.ZodString>;
  },
  z.core.$strict
>;

const studioWorkspaceAliasSchema: StudioWorkspaceAliasSchema = z
  .object({
    id: z.string().trim().min(1),
    query: z.record(z.string().trim().min(1), z.string()),
  })
  .strict();

/**
 * Studio's fixed sections. A workspace names the one it belongs to; plugins
 * cannot add sections, so navigation keeps its shape however many install.
 * "account" is no section of the menu: such a workspace is a part of the
 * person's Account page, for what is theirs alone.
 */
export const STUDIO_SECTIONS = [
  "home",
  "work",
  "library",
  "publish",
  "chat",
  "brain",
  "settings",
  "account",
] as const;

export type StudioSection = (typeof STUDIO_SECTIONS)[number];

type StudioWorkspaceOpensSchema = z.ZodObject<
  {
    entityType: z.ZodString;
    queryKey: z.ZodString;
    projectCalendar: z.ZodOptional<z.ZodLiteral<true>>;
    projectBoard: z.ZodOptional<z.ZodLiteral<true>>;
    list: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  },
  z.core.$strict
>;

const studioWorkspaceOpensSchema: StudioWorkspaceOpensSchema = z.strictObject({
  entityType: z.string().trim().min(1).max(100),
  queryKey: z.string().trim().min(1).max(60),
  /** Offers a month/list view of the exact project membership supplied by Studio. */
  projectCalendar: z.literal(true).optional(),
  /** Offers a Board of one project, named by the exact projectKey/project pair. */
  projectBoard: z.literal(true).optional(),
  /**
   * The page state that lists every entry of the kind, for a page that is
   * their list as well: Studio then has no list of its own for them.
   */
  list: z.record(z.string().trim().min(1), z.string()).optional(),
});

/** The kind of entry a workspace is the page for, and the query field that names one. */
export type StudioWorkspaceOpens = z.output<typeof studioWorkspaceOpensSchema>;

/** The read a page shows, as the brain calls it, for the page's URL state. */
export interface StudioWorkspaceReading {
  readonly tool: string;
  readonly input: Readonly<Record<string, unknown>>;
}

/** What the brain reads to answer about a page, and who may have it read. */
export interface StudioWorkspaceAskSurface {
  readonly presentTool?: string | undefined;
  readonly permission: UserPermissionLevel;
  reading(query: unknown): StudioWorkspaceReading;
}

type StudioWorkspaceAskSurfaceSchema = z.ZodObject<
  {
    presentTool: z.ZodOptional<z.ZodString>;
    permission: z.ZodEnum<{
      public: "public";
      trusted: "trusted";
      admin: "admin";
    }>;
    reading: z.ZodCustom<
      StudioWorkspaceAskSurface["reading"],
      StudioWorkspaceAskSurface["reading"]
    >;
  },
  z.core.$strict
>;

const studioWorkspaceAskSurfaceSchema: StudioWorkspaceAskSurfaceSchema =
  z.strictObject({
    permission: z.enum(["public", "trusted", "admin"]),
    presentTool: z.string().min(1).optional(),
    reading: z.custom<StudioWorkspaceAskSurface["reading"]>(
      (value) => typeof value === "function",
      { message: "Expected Studio workspace reading function" },
    ),
  });

/** One retired workspace id and the stable query state of its replacement. */
export type StudioWorkspaceAlias = z.output<typeof studioWorkspaceAliasSchema>;

type StudioPaletteActionSchema = z.ZodObject<
  {
    name: z.ZodString;
    label: z.ZodString;
    permission: z.ZodOptional<
      z.ZodEnum<{ public: "public"; trusted: "trusted"; admin: "admin" }>
    >;
    opens: z.ZodOptional<z.ZodLiteral<true>>;
    query: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
  },
  z.core.$strict
>;

/**
 * An action a workspace offers in Studio's ⌘K palette, by whoever its
 * permission and the workspace admit: run by name from any page when it needs
 * nothing, or, when it `opens`, its page opened with its form showing.
 */
export const studioPaletteActionSchema: StudioPaletteActionSchema =
  z.strictObject({
    name: z.string().trim().min(1).max(100),
    label: z.string().trim().min(1).max(100),
    permission: z.enum(["public", "trusted", "admin"]).optional(),
    opens: z.literal(true).optional(),
    /** The page state it opens on, as an alias gives one: a tab. */
    query: z.record(z.string(), z.string().max(200)).optional(),
  });

export type StudioPaletteAction = z.output<typeof studioPaletteActionSchema>;

/** How running an action is confirmed: not at all, by a fixed message, or by a summary its source prepares. */
export type StudioWorkspaceAgentConfirmation = "none" | "static" | "prepared";

/**
 * An action the brain's agent may run on a workspace, as the agent reads it:
 * its input as JSON schema, how its run is confirmed, and whether it destroys
 * something.
 */
export interface StudioWorkspaceAgentAction {
  name: string;
  label: string;
  permission?: UserPermissionLevel | undefined;
  confirmation: StudioWorkspaceAgentConfirmation;
  confirmationMessage?: string | undefined;
  destructive?: true | undefined;
  inputSchema: Record<string, unknown>;
}

/** The workspace's typed data for the agent, loaded through its own loader. */
export type StudioWorkspaceAgentDataProvider = (
  actor: StudioWorkspaceActor,
  query?: unknown,
  signal?: AbortSignal,
) => Promise<unknown>;

type StudioWorkspaceAgentActionSchema = z.ZodObject<
  {
    name: z.ZodString;
    label: z.ZodString;
    permission: z.ZodOptional<
      z.ZodEnum<{ public: "public"; trusted: "trusted"; admin: "admin" }>
    >;
    confirmation: z.ZodEnum<{
      none: "none";
      static: "static";
      prepared: "prepared";
    }>;
    confirmationMessage: z.ZodOptional<z.ZodString>;
    destructive: z.ZodOptional<z.ZodLiteral<true>>;
    inputSchema: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  },
  z.core.$strict
>;

const studioWorkspaceAgentActionSchema: StudioWorkspaceAgentActionSchema =
  z.strictObject({
    name: z.string().trim().min(1).max(120),
    label: z.string().trim().min(1).max(200),
    permission: z.enum(["public", "trusted", "admin"]).optional(),
    confirmation: z.enum(["none", "static", "prepared"]),
    confirmationMessage: z.string().trim().min(1).max(500).optional(),
    destructive: z.literal(true).optional(),
    inputSchema: z.record(z.string(), z.unknown()),
  });

type StudioWorkspaceAgentSurfaceSchema = z.ZodObject<
  {
    querySchema: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    actions: z.ZodReadonly<z.ZodArray<StudioWorkspaceAgentActionSchema>>;
    dataProvider: z.ZodCustom<
      StudioWorkspaceAgentDataProvider,
      StudioWorkspaceAgentDataProvider
    >;
  },
  z.core.$strict
>;

/**
 * What the brain's agent reads and runs on a workspace: its query and its
 * actions as JSON schema, and its typed data. Runs go through the
 * workspace's `actionHandler`, as Studio's do.
 */
export const studioWorkspaceAgentSurfaceSchema: StudioWorkspaceAgentSurfaceSchema =
  z.strictObject({
    querySchema: z.record(z.string(), z.unknown()).optional(),
    actions: z.array(studioWorkspaceAgentActionSchema).max(50).readonly(),
    dataProvider: z.custom<StudioWorkspaceAgentDataProvider>(
      (value) => typeof value === "function",
      { message: "Expected Studio workspace agent data provider function" },
    ),
  });

export type StudioWorkspaceAgentSurface = z.input<
  typeof studioWorkspaceAgentSurfaceSchema
>;

export const studioWorkspaceKeywordsSchema: z.ZodReadonly<
  z.ZodArray<z.ZodString>
> = z.array(z.string().trim().min(1).max(80)).max(12).readonly();

type StudioWorkspaceRegistrationSchema = z.ZodObject<{
  id: z.ZodString;
  pluginId: z.ZodString;
  label: z.ZodString;
  description: z.ZodOptional<z.ZodString>;
  keywords: z.ZodOptional<typeof studioWorkspaceKeywordsSchema>;
  rendererName: z.ZodLiteral<typeof DECLARATIVE_STUDIO_WORKSPACE_RENDERER>;
  priority: z.ZodNumber;
  permission: z.ZodDefault<
    z.ZodEnum<{ public: "public"; trusted: "trusted"; admin: "admin" }>
  >;
  urlQuery: z.ZodOptional<z.ZodLiteral<true>>;
  aliases: z.ZodOptional<z.ZodReadonly<z.ZodArray<StudioWorkspaceAliasSchema>>>;
  entityTypes: z.ZodDefault<
    z.ZodUnion<
      readonly [
        z.ZodArray<z.ZodString>,
        z.ZodCustom<
          StudioWorkspaceEntityTypesResolver,
          StudioWorkspaceEntityTypesResolver
        >,
      ]
    >
  >;
  lifecycle: z.ZodOptional<EntityLifecycleSchema>;
  opens: z.ZodOptional<StudioWorkspaceOpensSchema>;
  ask: z.ZodOptional<StudioWorkspaceAskSurfaceSchema>;
  section: z.ZodOptional<z.ZodEnum<{ [K in StudioSection]: K }>>;
  libraryProvider: z.ZodOptional<z.ZodCustom<LibraryProvider, LibraryProvider>>;
  accessHandler: z.ZodCustom<
    StudioWorkspaceAccessHandler,
    StudioWorkspaceAccessHandler
  >;
  dataProvider: z.ZodCustom<
    StudioWorkspaceDataProvider,
    StudioWorkspaceDataProvider
  >;
  actionHandler: z.ZodOptional<
    z.ZodCustom<StudioWorkspaceActionHandler, StudioWorkspaceActionHandler>
  >;
  badgeProvider: z.ZodOptional<
    z.ZodCustom<StudioWorkspaceBadgeProvider, StudioWorkspaceBadgeProvider>
  >;
  attentionProvider: z.ZodOptional<
    z.ZodCustom<
      StudioWorkspaceAttentionProvider,
      StudioWorkspaceAttentionProvider
    >
  >;
  paletteActions: z.ZodOptional<
    z.ZodReadonly<z.ZodArray<StudioPaletteActionSchema>>
  >;
  agent: z.ZodOptional<StudioWorkspaceAgentSurfaceSchema>;
}>;

/**
 * A workspace registration as Studio receives it. Omitted permission floors
 * default to Trusted so a permissive source handler cannot widen access;
 * `urlQuery` lets the Studio container hydrate stable renderer-owned filters
 * from the URL; `aliases` are retired ids the browser resolves to this
 * workspace; `lifecycle` is the covered entity types' states and the steps
 * this workspace's actions take between them.
 */
export const studioWorkspaceRegistrationSchema: StudioWorkspaceRegistrationSchema =
  z.object({
    id: z.string().trim().min(1),
    pluginId: z.string().trim().min(1),
    label: z.string().trim().min(1),
    /** What the page is for; its section's map says it. */
    description: z.string().trim().min(1).optional(),
    keywords: studioWorkspaceKeywordsSchema.optional(),
    rendererName: z.literal(DECLARATIVE_STUDIO_WORKSPACE_RENDERER),
    priority: z.number().int(),
    permission: z.enum(["public", "trusted", "admin"]).default("trusted"),
    urlQuery: z.literal(true).optional(),
    aliases: z.array(studioWorkspaceAliasSchema).max(20).readonly().optional(),
    entityTypes: z
      .union([
        z.array(z.string().trim().min(1)),
        z.custom<StudioWorkspaceEntityTypesResolver>(
          (value) => typeof value === "function",
          {
            message: "Expected Studio workspace entity types resolver function",
          },
        ),
      ])
      .default([]),
    lifecycle: entityLifecycleSchema.optional(),
    opens: studioWorkspaceOpensSchema.optional(),
    ask: studioWorkspaceAskSurfaceSchema.optional(),
    section: z.enum(STUDIO_SECTIONS).optional(),
    libraryProvider: z
      .custom<LibraryProvider>((value) => typeof value === "function")
      .optional(),
    accessHandler: z.custom<StudioWorkspaceAccessHandler>(
      (value) => typeof value === "function",
      { message: "Expected Studio workspace access handler function" },
    ),
    dataProvider: z.custom<StudioWorkspaceDataProvider>(
      (value) => typeof value === "function",
      { message: "Expected Studio workspace data provider function" },
    ),
    actionHandler: z
      .custom<StudioWorkspaceActionHandler>(
        (value) => typeof value === "function",
        { message: "Expected Studio workspace action handler function" },
      )
      .optional(),
    badgeProvider: z
      .custom<StudioWorkspaceBadgeProvider>(
        (value) => typeof value === "function",
        { message: "Expected Studio workspace badge provider function" },
      )
      .optional(),
    attentionProvider: z
      .custom<StudioWorkspaceAttentionProvider>(
        (value) => typeof value === "function",
        { message: "Expected Studio workspace attention provider function" },
      )
      .optional(),
    paletteActions: z
      .array(studioPaletteActionSchema)
      .max(20)
      .readonly()
      .optional(),
    agent: studioWorkspaceAgentSurfaceSchema.optional(),
  });

export type StudioWorkspaceRegistration = z.input<
  typeof studioWorkspaceRegistrationSchema
>;

/**
 * What registering a workspace answers: the URL Studio serves it at, when a
 * Studio is mounted in this process.
 */
export interface StudioWorkspaceRegistrationResult {
  workspaceUrl?: string;
}

/** One workspace, or every workspace, a plugin withdraws. */
export interface StudioWorkspaceUnregistration {
  pluginId: string;
  workspaceId?: string | undefined;
}
