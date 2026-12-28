import { mergeMarkdownFrontmatter } from "@brains/utils/markdown-frontmatter";
import { createMockShell, recordStudioWorkspaces } from "@brains/plugins/test";
import { permissionToVisibilityScope } from "@brains/entity-service";
import {
  createBuiltInStudioWorkspaceRegistration,
  createServicePluginContext,
  type ServicePluginContext,
  type StudioWorkspaceActor,
} from "@brains/plugins";
import {
  actionItemAdapter,
  actionItemSchema,
  type ActionItemMetadata,
  type ActionItemStatus,
} from "@brains/action-items";
import {
  BOARD_WORKSPACE_ID,
  registerBoardWorkspace,
  type BoardContext,
} from "@brains/action-board";

const mira = { id: "visual-admin", name: "Mira Reyes" };
const sam = { id: "visual-sam", name: "Sam Rivera" };

/** Long and short titles in every column: narrow columns must still read. */
const CARDS: ReadonlyArray<{
  id: string;
  text: string;
  status: ActionItemStatus;
  assignee?: { id: string; name: string };
}> = [
  {
    id: "partner-update",
    text: "Draft the Q4 partner update for the Foundation board and circulate before Friday",
    status: "open",
    assignee: mira,
  },
  { id: "fix-rss", text: "Fix RSS", status: "open" },
  {
    id: "guest-refusals",
    text: "Review guest chat refusals",
    status: "doing",
    assignee: sam,
  },
  {
    id: "newsletter-archive",
    text: "Migrate the newsletter archive to the new site template",
    status: "blocked",
  },
  { id: "alt-text", text: "Write alt text for decks", status: "done" },
];

/** The board's context over a test plugin context, as the runtime builds it. */
function boardContextFor(context: ServicePluginContext): BoardContext {
  return {
    cardReach: async ({
      permission,
    }): ReturnType<BoardContext["cardReach"]> => {
      const view = { visibilityScope: permissionToVisibilityScope(permission) };
      return { view, changes: view, canUpdate: true, viewOf: () => view };
    },
    entityService: context.entityService,
    // This brain holds nothing but tasks.
    entries: { nextStepOf: () => undefined, titleOf: () => undefined },
    inbox: context.inbox,
    groupings: {
      ensureGroupingsCurrent: () => context.entities.ensureGroupingsCurrent(),
      getGroupings: () => [
        {
          key: "projects",
          field: "projects",
          label: "Projects",
          types: ["action-item"],
          multiple: true,
        },
      ],
      queryGroupingCatalog: async () => ({
        values: [{ value: "Harbor tender", count: 1 }],
        total: 1,
      }),
      queryGroupingMembers: async ({
        value,
      }): ReturnType<BoardContext["groupings"]["queryGroupingMembers"]> => {
        const member = await context.entityService.getEntity(
          {
            entityType: "action-item",
            id: "partner-update",
            visibilityScope: "shared",
          },
          actionItemSchema,
        );
        const entities = member && value === "Harbor tender" ? [member] : [];
        return { entities, total: entities.length };
      },
    },
    studio: {
      isAvailable: () => context.studio.isAvailable(),
      source: (input) =>
        createBuiltInStudioWorkspaceRegistration({ ...input, context }),
      register: async (registration): Promise<string | undefined> => {
        const result = await context.studio.registerWorkspace(registration);
        return result === false ? undefined : result.workspaceUrl;
      },
      unregister: (workspaceId) =>
        context.studio.unregisterWorkspace(workspaceId),
    },
  };
}

/** Seed action items, then read the production Board workspace. */
export async function createBoardFixture(now: number): Promise<{
  load: (query: Record<string, string>) => Promise<unknown>;
  lifecycle: unknown;
  opens: unknown;
}> {
  const shell = createMockShell();
  const { registered } = recordStudioWorkspaces(shell, {
    host: () => `/studio/workspaces/${BOARD_WORKSPACE_ID}`,
  });
  const context = createServicePluginContext(shell, "action-board");
  const adapter = actionItemAdapter;
  context.entities.register("action-item", actionItemSchema, adapter);
  for (const card of CARDS) {
    const metadata: ActionItemMetadata = {
      conversationId: "visual-board",
      channelId: "studio",
      channelName: "studio",
      interfaceType: "studio",
      capturedAt: new Date(now - 2 * 86_400_000).toISOString(),
      status: card.status,
      ...(card.assignee && {
        assignedTo: [
          { name: card.assignee.name, id: `user:${card.assignee.id}` },
        ],
      }),
    };
    await context.entityService.createEntity({
      entity: {
        id: card.id,
        entityType: "action-item",
        visibility: "shared",
        content: mergeMarkdownFrontmatter(
          card.id === "partner-update" ? { projects: ["Harbor tender"] } : {},
          adapter.composeContent(
            `Action item: ${card.text}`,
            card.text,
            metadata,
          ),
        ),
        metadata,
      },
    });
  }
  await registerBoardWorkspace(boardContextFor(context), {
    now: () => new Date(now),
    projectGrouping: "projects",
    visibility: "shared",
    // Render the assignment filter alongside New card, as on a team's Board.
    members: async () => [mira, sam],
  });
  const workspace = registered.find(({ id }) => id === BOARD_WORKSPACE_ID);
  if (!workspace) throw new Error("Board fixture did not register");
  const actor: StudioWorkspaceActor = {
    interfaceType: "studio",
    userId: mira.id,
    actor: { kind: "user", userId: mira.id },
    userPermissionLevel: "admin",
    visibilityScope: "restricted",
    isAnchor: false,
  };
  return {
    load: (query) => workspace.dataProvider(actor, query),
    lifecycle: workspace.lifecycle,
    opens: workspace.opens,
  };
}
