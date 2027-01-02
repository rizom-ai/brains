import {
  createStudioCleanupWorkspace,
  STUDIO_CLEANUP_WORKSPACE_ID,
} from "./cleanup-workspace";
import {
  createStudioCapacityWorkspace,
  STUDIO_CAPACITY_WORKSPACE_ID,
} from "./capacity-workspace";
import {
  CHAT_INTERACTION_ID,
  STUDIO_INTERACTION_ID,
  consoleJumpDestinationsContract,
  studioEntryContextContract,
  studioPageContextContract,
  commentOpenThreadsContract,
  studioApprovalRequested,
} from "@brains/contracts";
import { StudioPush } from "./studio-push";
import { createSharedChat } from "./shared-chat";
import { ChangeFeed } from "./change-feed";
import type { SharedChatHandler } from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import { studioEntryContext } from "./entry-context";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  SYSTEM_CHANNELS,
  studioOverviewContributionRegisterContract,
  studioOverviewContributionUnregisterContract,
  type EntityChangePayload,
  entityCreatedChannel,
  entityDeletedChannel,
  entityUpdatedChannel,
  serviceRuntime,
  withWebRoutes,
} from "@brains/sdk/internal/service-runtime";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import type { StudioEntityDisplayMap } from "./config";
import {
  normalizeStudioBasePath,
  studioCreatePath,
  studioEntityPath,
  studioPlacedWorkspacePath,
} from "./studio-paths";
import {
  createStudioCreatePrefillState,
  inboxSource,
} from "./create-prefill-contract";
import { createEditorRoutes } from "./editor-routes";
import { RoomAssignments } from "./room-assignments";
import { RoomPreferences } from "./room-preferences";
import { RoomPlan } from "./room-plan";
import { projectFacts } from "./project-monitor-source";
import { projectReview, reviewProject } from "./project-review";
import {
  PageOrders,
  pageVersion,
  pageOrder,
  movedSince,
} from "./page-reference";
import { studioLibraryContextContract } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import { LibraryReader } from "./library-context-read";
import { LibraryContexts } from "./library-context";
import { RoomVault } from "./room-vault";
import { resolveStudioChatApiPath } from "./chat-workspace";
import { studioJumpDestinations } from "./jump-destinations";
import { connectionSetup, connectionSetupLink } from "./connection-setup";
import { createStudioChatHandoffState } from "./chat-handoff-contract";
import { registerGroupingDefinitions } from "./grouping-definitions";
import { configuredProjectGrouping } from "./project-binding";
import type { GroupingDefinitionSource } from "./grouping-definition-source";
import type { GroupingDefinitionsSnapshot } from "./grouping-definitions-contract";
import { groupingDefinitionsEntity } from "./entity/grouping-definitions-entity";
import { projectEntity } from "./entity/project";
import {
  reviewEntity,
  assignmentEntity,
  milestoneEntity,
} from "./entity/team-work";
import { ProjectCarrierInboxSource } from "./project-carrier";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { postOriginSchema } from "./post-draft";
import { studioContextOf, type StudioContext } from "./studio-context";

import {
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_SHARED_WORKSPACE_ID,
  STUDIO_CONNECTIONS_ID,
  STUDIO_CAPABILITIES_ID,
  STUDIO_MODELS_ID,
  STUDIO_APPEARANCE_ID,
} from "./account-workspace";
import {
  STUDIO_CHAT_ROUTE_PATH,
  STUDIO_CHAT_WORKSPACE_ID,
} from "./chat-workspace";
import { loadStudioHome, type StudioHomeSources } from "./home-loader";
import { loadStudioSection } from "./section-loader";
import { STUDIO_SECTION_PAGES } from "./section-pages";
import {
  STUDIO_HISTORY_WORKSPACE_ID,
  STUDIO_OVERVIEW_WORKSPACE_ID,
  StudioOverviewRegistry,
  overviewActivitySchema,
  createStudioHistoryWorkspace,
  createStudioHomeWorkspace,
  registerStudioOverviewActivity,
} from "./overview-workspace";

const entityDisplayEntrySchema: z.ZodObject<
  {
    label: z.ZodOptional<z.ZodString>;
  },
  z.core.$loose
> = z.looseObject({
  label: z.string().optional(),
});

const entityDisplaySchema: z.ZodRecord<
  z.ZodString,
  typeof entityDisplayEntrySchema
> = z.record(z.string(), entityDisplayEntrySchema);

const noteVisibilitySchema: z.ZodEnum<{ public: "public"; shared: "shared" }> =
  z.enum(["public", "shared"]);

export const studioPluginConfigSchema: z.ZodObject<
  {
    entityDisplay: z.ZodOptional<typeof entityDisplaySchema>;
    defaultNoteVisibility: z.ZodOptional<typeof noteVisibilitySchema>;
    routePath: z.ZodDefault<z.ZodString>;
  },
  z.core.$strict
> = z.strictObject({
  entityDisplay: entityDisplaySchema.optional(),
  defaultNoteVisibility: noteVisibilitySchema.optional(),
  routePath: z.string().default("/studio"),
});

export type StudioPluginConfigInput = z.input<typeof studioPluginConfigSchema>;

function parseEntityDisplay(
  value: unknown,
): StudioEntityDisplayMap | undefined {
  const parsed = entityDisplaySchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

/**
 * Note-creation capability depends on the actor, never on the item, but the
 * follow-up registry evaluates predicates and resolvers per item. Memoize by
 * permission level so a page of entries costs one check instead of one per
 * entry — and so a denied actor does not construct an exception per entry.
 */
function createNoteCapability(
  context: StudioContext,
): (permissionLevel: UserPermissionLevel) => boolean {
  const cache = new Map<UserPermissionLevel, boolean>();
  return (permissionLevel) => {
    const cached = cache.get(permissionLevel);
    if (cached !== undefined) return cached;
    const allowed = context.entityService.getEntityTypes().includes("note")
      ? allowsNoteCreation(context, permissionLevel)
      : false;
    cache.set(permissionLevel, allowed);
    return allowed;
  };
}

function allowsNoteCreation(
  context: StudioContext,
  permissionLevel: UserPermissionLevel,
): boolean {
  try {
    context.permissions.assertEntityActionAllowed("note", "create", {
      userPermissionLevel: permissionLevel,
    });
    return true;
  } catch {
    return false;
  }
}

function entityBacklink(entityType: string, entityId: string): string {
  return `entity://${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`;
}

/** What Studio holds once set up, which its editor routes are built from. */
interface StudioState {
  readonly changes: ChangeFeed;
  readonly assignments: RoomAssignments;
  readonly roomPreferences: RoomPreferences | undefined;
  readonly roomPlan: RoomPlan | undefined;
  readonly reviewVault: RoomVault | undefined;
  readonly context: StudioContext;
  readonly push: StudioPush | undefined;
  readonly sharedChat: SharedChatHandler | undefined;
  readonly libraryReader: LibraryReader | undefined;
  readonly workspaceRegistry: StudioWorkspaceRegistry;
  readonly pageOrders: PageOrders;
  /** The activity feed and the re-homed widgets Home and History read. */
  readonly overviewRegistry: StudioOverviewRegistry;
  /** The grouping definitions as last read; none until every plugin registered. */
  readonly groupingDefinitions: () => GroupingDefinitionsSnapshot;
  readonly entityDisplay: () => StudioEntityDisplayMap | undefined;
}

/**
 * First-party Studio editor: a React app served at `routePath`, gated on the
 * authenticated passkey session, whose reads and writes go through the entity
 * service. Git persistence follows via directory-sync + git-sync — no
 * repository credential is ever sent to the browser. It owns the brain's
 * grouping definitions type, installed beside it as grouping-definitions.
 */
const studioService = defineServicePlugin(
  {
    id: "studio",
    config: studioPluginConfigSchema,
    entities: [
      groupingDefinitionsEntity,
      projectEntity,
      reviewEntity,
      assignmentEntity,
      milestoneEntity,
    ],
    setup: (slot): StudioState => {
      const runtime = serviceRuntime(slot);
      const context = studioContextOf(
        runtime,
        slot.runtimeState({
          namespace: "post-origins",
          schema: postOriginSchema,
        }),
      );
      const { routePath } = slot.config;
      const reviewSealer = runtime.sealer("studio-project-review");
      const reviewVault = reviewSealer
        ? new RoomVault(
            slot.runtimeState({
              namespace: "project-review",
              schema: z.string(),
            }),
            reviewSealer,
          )
        : undefined;
      const roomSealer = runtime.sealer("studio-room-continuity");
      const vault = roomSealer
        ? new RoomVault(
            slot.runtimeState({
              namespace: "room-continuity",
              schema: z.string(),
            }),
            roomSealer,
          )
        : undefined;
      const assignments = new RoomAssignments(vault);
      const roomPreferences = vault ? new RoomPreferences(vault) : undefined;
      const roomPlan = vault
        ? new RoomPlan(
            vault,
            (principal, id, evidence) =>
              projectFacts(
                context,
                () =>
                  definitionSource?.getEffectiveSnapshot() ?? {
                    groupings: {},
                    issues: [],
                    excludedTypes: [],
                  },
                principal,
                id,
                evidence,
              ),
            async (owner, session) => {
              const chat = await runtime.conversations.get(session);
              if (
                chat?.interfaceType !== "web-chat" ||
                chat.personId !== owner.personId
              )
                return false;
              const meta = z
                .record(z.string(), z.unknown())
                .safeParse(
                  typeof chat.metadata === "string"
                    ? JSON.parse(chat.metadata)
                    : chat.metadata,
                );
              return meta.success && meta.data["sharedWith"] == null;
            },
          )
        : undefined;
      if (vault && !runtime.executionOnly) {
        const sweep = (): void => {
          void assignments
            .sweep()
            .catch(() =>
              runtime.logger.warn("Room assignment expiry unavailable"),
            );
        };
        const cleanup = setInterval(sweep, 300000).unref();
        slot.lifecycle.onCleanup(() => clearInterval(cleanup));
        sweep();
      }
      slot.lifecycle.onCleanup(() => assignments.stop());
      const chatSealer = runtime.sealer("studio-shared-chat");
      const sharedChat = chatSealer
        ? createSharedChat(
            context,
            slot.runtimeState({ namespace: "shared-chat", schema: z.string() }),
            chatSealer,
          )
        : undefined;
      const sealer = runtime.sealer("studio-push");
      const push =
        sealer && normalizeStudioBasePath(routePath)
          ? new StudioPush(
              runtime,
              slot.runtimeState({ namespace: "push", schema: z.string() }),
              sealer,
            )
          : undefined;
      if (push && !runtime.executionOnly) {
        runtime.answer(studioApprovalRequested, async ({ request, sender }) => {
          if (sender === "web-chat")
            await push.remind(request.userId, "approval");
        });
        push.listen(runtime);
        slot.lifecycle.onCleanup(() => push.stop());
      }
      if (roomPlan && !runtime.executionOnly)
        slot.lifecycle.onCleanup(
          roomPlan.start(runtime, context, assignments, async (userId) =>
            push?.remind(userId, "assignment"),
          ),
        );
      const entityDisplay = (): StudioEntityDisplayMap | undefined =>
        slot.config.entityDisplay ?? parseEntityDisplay(context.entityDisplay);
      // The shell keeps the brain's workspaces, Studio or not; Studio serves
      // them at its URLs and keeps its own ids to itself.
      const workspaceRegistry = runtime.workspaceRegistry();
      const pageOrders = new PageOrders();
      workspaceRegistry.mountHost({
        pluginId: "studio",
        workspaceUrl: (id, section) =>
          studioPlacedWorkspacePath(routePath, id, section),
        reservedIds: [
          STUDIO_ACCOUNT_WORKSPACE_ID,
          STUDIO_SHARED_WORKSPACE_ID,
          STUDIO_CONNECTIONS_ID,
          STUDIO_CAPABILITIES_ID,
          STUDIO_APPEARANCE_ID,
          STUDIO_MODELS_ID,
          STUDIO_CHAT_WORKSPACE_ID,
          "studio:projects",
          ...STUDIO_SECTION_PAGES.map(({ id }) => id),
          STUDIO_OVERVIEW_WORKSPACE_ID,
          STUDIO_HISTORY_WORKSPACE_ID,
          STUDIO_CAPACITY_WORKSPACE_ID,
          STUDIO_CLEANUP_WORKSPACE_ID,
        ],
      });
      // The feed outlives a restart: kept in runtime state, a day at a time.
      const overviewRegistry = new StudioOverviewRegistry({
        store: slot.runtimeState({
          namespace: "overview.activity",
          schema: overviewActivitySchema,
        }),
        onStoreError: (error): void =>
          runtime.logger.warn("Overview activity could not be kept", { error }),
      });
      void overviewRegistry.restore();
      let definitionSource: GroupingDefinitionSource | undefined;

      // Once every plugin has registered, as the class's
      // onRegistrationComplete ran: the definitions document is the only
      // source of groupings.
      runtime.registered(async () => {
        if (runtime.groupings().getGroupings().length > 0)
          throw new Error(
            "Studio groupings must be defined in the Groupings document, not registered by another owner.",
          );
        // Use plugin presence, not the web process's HTTP routes: workers
        // must project exactly the same fields as Studio.
        definitionSource = registerGroupingDefinitions(
          context,
          runtime.groupings(),
          runtime.hasPlugin("web-chat")
            ? await configuredProjectGrouping(context)
            : null,
        );
      });

      // The shell catalogs plugins before registration, but HTTP routes are
      // readable only after finalization. Use the same presence gate as the
      // Chat shell; it resolves the configured API path when handling requests.
      if (runtime.hasPlugin("web-chat")) {
        runtime.endpoint({
          label: "Chat",
          url: STUDIO_CHAT_ROUTE_PATH,
          priority: 15,
          visibility: "trusted",
          requiresActiveSession: true,
        });
        runtime.interaction({
          id: CHAT_INTERACTION_ID,
          label: "Chat",
          description: "Chat with this brain in the browser.",
          href: STUDIO_CHAT_ROUTE_PATH,
          kind: "human",
          priority: 15,
          visibility: "trusted",
          requiresActiveSession: true,
        });
        runtime.inboxFollowUpKind({
          kind: "discuss-in-chat",
          label: "Discuss in chat",
          priority: 10,
          mode: "universal",
          permissionLevel: "trusted",
          applies: () => true,
          resolve: ({ sourceId, item }) => {
            if (!runtime.inbox.getSource(sourceId)?.resolveDetail)
              return undefined;
            const label = item.title
              .replace(/[\p{Cc}\p{Cf}]/gu, " ")
              .trim()
              .slice(0, 160);
            return {
              href: STUDIO_CHAT_ROUTE_PATH,
              state: createStudioChatHandoffState(
                sourceId,
                item.id,
                label || "Inbox item",
              ),
            };
          },
        });
      }
      runtime.endpoint({
        label: "Studio",
        url: routePath,
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });
      runtime.interaction({
        id: STUDIO_INTERACTION_ID,
        label: "Studio",
        description: "Edit and manage content through the browser Studio.",
        href: routePath,
        kind: "admin",
        priority: 40,
        visibility: "public",
        requiresActiveSession: true,
      });
      const homeSources = {
        context,
        registry: overviewRegistry,
        workspaces: workspaceRegistry,
      };
      workspaceRegistry.register(createStudioHomeWorkspace(homeSources));
      workspaceRegistry.register(createStudioHistoryWorkspace(homeSources));
      workspaceRegistry.register(createStudioCapacityWorkspace(context));
      workspaceRegistry.register(createStudioCleanupWorkspace());
      registerStudioOverviewActivity(
        context,
        runtime.listen,
        overviewRegistry,
        entityDisplay,
      );
      // Raised by whichever process wrote; heard here, where pages are served.
      const changes = new ChangeFeed();
      const told = ({
        payload: { entityType, entityId },
      }: {
        payload: EntityChangePayload;
      }): void => changes.tell({ entityType, entityId });
      runtime.listen(entityCreatedChannel, told, { mode: "observe" });
      runtime.listen(entityUpdatedChannel, told, { mode: "observe" });
      runtime.listen(
        entityDeletedChannel,
        ({ payload: { entityType, entityId, entity } }) =>
          changes.tell({
            entityType,
            entityId,
            deletedAt: entity?.visibility ?? "restricted",
          }),
        { mode: "observe" },
      );
      runtime.listen(SYSTEM_CHANNELS.shuttingDown, () => changes.close(), {
        mode: "observe",
      });
      runtime.answer(
        consoleJumpDestinationsContract,
        async ({ request: { permissionLevel } }) =>
          studioJumpDestinations({
            context,
            routePath,
            permissionLevel,
            workspaceRegistry,
            hasChat: resolveStudioChatApiPath(context) !== undefined,
            entityDisplay: entityDisplay(),
          }),
      );
      // Chat beside an open entry reads it here, as the asker may.
      runtime.answer(studioEntryContextContract, async ({ request }) =>
        studioEntryContext(
          context,
          request,
          {
            label: entityDisplay()?.[request.entityType]?.label,
            hasPage: workspaceRegistry.hasPageFor(request.entityType),
          },
          async (entry) => {
            const answer = await runtime.messaging.request(
              commentOpenThreadsContract,
              entry,
            );
            return answer.status === "answered" ? answer.data.threads : [];
          },
        ),
      );
      const selectionSealer = runtime.sealer("studio-library-context");
      const libraryReader = selectionSealer
        ? new LibraryReader(
            new LibraryContexts(
              new RoomVault(
                slot.runtimeState({
                  namespace: "library-context",
                  schema: z.string(),
                }),
                selectionSealer,
              ),
            ),
            context,
            workspaceRegistry,
            () =>
              definitionSource?.getEffectiveSnapshot() ?? {
                groupings: {},
                issues: [],
                excludedTypes: [],
              },
          )
        : undefined;
      runtime.answer(studioLibraryContextContract, async ({ request }) => {
        if (!libraryReader) return null;
        const owner = (await runtime.auth()?.listUsers())?.find(
          (user) =>
            user.userId === request.userId &&
            user.personId === request.personId,
        );
        if (!owner) return null;
        return (
          (await libraryReader.current(owner, request.id))?.summary ?? null
        );
      });
      // Chat beside a page asks what the brain reads for it.
      runtime.answer(studioPageContextContract, async ({ request }) => {
        const reading = workspaceRegistry.readingOf(
          request.page,
          request.level,
          request.query,
        );
        const owner = request.beside;
        if (owner) {
          const workspace = workspaceRegistry.get(request.page);
          if (
            !reading ||
            !workspace ||
            workspace.ask?.presentTool !== reading.tool
          )
            return null;
          const user = (await runtime.auth()?.listUsers())?.find(
            (u) => u.userId === owner.userId && u.personId === owner.personId,
          );
          if (
            user?.status !== "active" ||
            user.permissionLevel !== request.level ||
            request.level === "public"
          )
            return null;
          const actor = {
            interfaceType: "studio" as const,
            userId: user.userId,
            displayName: user.displayName,
            userPermissionLevel: request.level,
            visibilityScope: permissionToVisibilityScope(request.level),
            isAnchor: user.isAnchor,
            actor: {
              kind: "user" as const,
              userId: user.userId,
              ...(user.canonicalId && { canonicalId: user.canonicalId }),
            },
          };
          // The tool name alone cannot prove that a project is still readable.
          // Check the provider again, without copying rows into the conversation.
          if (!(await workspace.accessHandler(actor))) return null;
          if (
            request.query["projectScope"] !== undefined &&
            !workspace.opens?.projectBoard
          )
            return null;
          const data = await workspace
            .dataProvider(actor, request.query)
            .catch(() => null);
          if (!data || workspaceRegistry.get(request.page) !== workspace)
            return null;
          const seen = pageOrders.seen(request.seen);
          if (seen)
            return {
              ...reading,
              pageVersion: request.seen,
              order: seen,
              ...(movedSince(seen, data) && { moved: true }),
            };
          return {
            ...reading,
            pageVersion: pageVersion(
              actor.userId,
              request.page,
              request.query,
              data,
            ),
            order: pageOrder(data),
          };
        }
        return reading ?? null;
      });
      runtime.answer(
        studioOverviewContributionRegisterContract,
        async ({ request }) => {
          overviewRegistry.register(request);
        },
      );
      runtime.answer(
        studioOverviewContributionUnregisterContract,
        async ({ request }) => {
          overviewRegistry.unregister(request);
        },
      );

      runtime.inboxSource(new ProjectCarrierInboxSource(() => context));
      const canCreateNote = createNoteCapability(context);
      runtime.inboxFollowUpKind({
        kind: "capture-as-note",
        label: "Capture as note",
        priority: 20,
        mode: "universal",
        permissionLevel: "trusted",
        applies: ({ item, actor }) =>
          item.entityRef !== undefined && canCreateNote(actor.permissionLevel),
        resolve: ({ item, actor }) => {
          if (!item.entityRef || !canCreateNote(actor.permissionLevel)) {
            return undefined;
          }
          return {
            href: studioCreatePath(routePath, "note"),
            state: createStudioCreatePrefillState({
              title: item.title,
              visibility: "restricted",
              source: inboxSource(
                entityBacklink(
                  item.entityRef.entityType,
                  item.entityRef.entityId,
                ),
              ),
              body: safeInboxSummary(item.summary),
            }),
          };
        },
      });
      runtime.inboxFollowUpKind({
        kind: "open-entity",
        label: "Open source entity",
        priority: 30,
        mode: "universal",
        permissionLevel: "trusted",
        applies: ({ item }) => item.entityRef !== undefined,
        resolve: ({ item }) =>
          item.entityRef
            ? {
                href: studioEntityPath(
                  routePath,
                  item.entityRef.entityType,
                  item.entityRef.entityId,
                ),
              }
            : undefined,
      });

      return {
        changes,
        context,
        push,
        sharedChat,
        libraryReader,
        assignments,
        roomPreferences,
        roomPlan,
        reviewVault,
        workspaceRegistry,
        pageOrders,
        overviewRegistry,
        entityDisplay,
        // Read paths offer built-in groups, such as series, beside the authored.
        groupingDefinitions: () =>
          definitionSource?.getEffectiveSnapshot() ?? {
            groupings: {},
            issues: [],
            excludedTypes: [],
          },
      };
    },
  },
  {
    operations: (context) => [
      projectReview.bind(context, ({ caller, input, signal }) =>
        reviewProject(
          context.state.context,
          context.state.groupingDefinitions,
          context.config.routePath,
          caller,
          input,
          signal,
          context.state.reviewVault,
          context.state.roomPlan,
        ),
      ),
      connectionSetup.bind(context, async ({ input }) =>
        connectionSetupLink(
          context.state.context,
          context.config.routePath,
          input,
        ),
      ),
    ],
  },
);

/** Studio, as a brain composes it: the editor and the type it owns. */
export function createStudioPackage(): ServicePackageDefinition<
  typeof studioPluginConfigSchema
> {
  return withWebRoutes<typeof studioPluginConfigSchema, StudioState>(
    studioService,
    ({ config, state }) => {
      const homeSources = (): StudioHomeSources => ({
        context: state.context,
        overview: state.overviewRegistry,
        workspaces: state.workspaceRegistry,
        entityDisplay: state.entityDisplay(),
        routePath: config.routePath,
      });
      return createEditorRoutes({
        routePath: config.routePath,
        defaultNoteVisibility: config.defaultNoteVisibility,
        getContext: () => state.context,
        changes: state.changes,
        sharedChat: state.sharedChat,
        libraryReader: state.libraryReader,
        assignments: state.assignments,
        roomPreferences: state.roomPreferences,
        roomPlan: state.roomPlan,
        push: async (request, principal) =>
          state.push?.handle(request, principal) ??
          jsonResponse({ available: false }),
        resolveAuthPrincipal: (request) =>
          state.context.auth()?.resolveSession(request) ??
          Promise.resolve(undefined),
        getEntityDisplay: state.entityDisplay,
        workspaceRegistry: state.workspaceRegistry,
        pageOrders: state.pageOrders,
        getGroupingDefinitions: state.groupingDefinitions,
        recordAuditEvent: async (event) => {
          await state.context.auth()?.recordAuditEvent(event);
        },
        listMembers: () => state.context.assignableMembers(),
        loadHome: (access, signal) =>
          loadStudioHome(homeSources(), access, signal),
        loadSection: (access, query, signal) =>
          loadStudioSection(homeSources(), access, query, signal),
      });
    },
  );
}

function safeInboxSummary(summary: string | undefined): string | undefined {
  if (!summary) return undefined;
  const normalized = Array.from(summary.replace(/\r\n?/g, "\n"))
    .map((character) =>
      character === "\n" ||
      character === "\t" ||
      !/[\p{Cc}\p{Cf}]/u.test(character)
        ? character
        : " ",
    )
    .join("")
    .trim();
  return normalized || undefined;
}
