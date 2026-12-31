import type {
  ConsoleJumpDestination,
  SurfacePermissionLevel,
} from "@brains/contracts";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import {
  listBuiltInStudioWorkspaces,
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_APPEARANCE_ID,
  STUDIO_CAPABILITIES_ID,
  STUDIO_CONNECTIONS_ID,
  STUDIO_MODELS_ID,
  STUDIO_SHARED_WORKSPACE_ID,
  studioCapabilities,
  studioConnections,
} from "./account-workspace";
import { STUDIO_CHAT_WORKSPACE_ID } from "./chat-workspace";
import {
  entityTypeLabels,
  TRANSLATION_TYPE,
  type EntityDisplayLabel,
} from "./config";
import {
  navigationPageHref,
  navigationTree,
  sectionPages,
  type NavigationPage,
  type NavigationWorkspaceInput,
} from "./navigation-tree";
import { configuredProjectGrouping } from "./project-binding";
import { listStudioSectionPages } from "./section-pages";
import type { StudioContext } from "./studio-context";
import { studioPlacedWorkspacePath } from "./studio-paths";

const BUILT_IN_KEYWORDS = {
  [STUDIO_ACCOUNT_WORKSPACE_ID]: ["Personal settings", "Passkeys"],
  [STUDIO_SHARED_WORKSPACE_ID]: ["Shared items", "Read access"],
  [STUDIO_APPEARANCE_ID]: [
    "Dashboard",
    "Logo",
    "Cover",
    "Accent",
    "Introduction",
  ],
  [STUDIO_MODELS_ID]: ["AI", "AI settings", "Embeddings"],
  [STUDIO_CONNECTIONS_ID]: ["Integration settings", "Integrations"],
  [STUDIO_CAPABILITIES_ID]: ["Automation settings"],
};

const RANK: Record<SurfacePermissionLevel, number> = {
  public: 0,
  trusted: 1,
  admin: 2,
};

type OfferedWorkspace = NavigationWorkspaceInput & {
  readonly keywords?: readonly string[] | undefined;
};

/**
 * The pages Studio offers the ⌘K palette for one caller: the menu's own tree,
 * in its order and under its sections, with every collection on a matching
 * search. Floors here only decide what is offered; each page still checks
 * access.
 */
export async function studioJumpDestinations(options: {
  context: StudioContext;
  routePath: string;
  permissionLevel: SurfacePermissionLevel;
  workspaceRegistry: StudioWorkspaceRegistry;
  hasChat: boolean;
  entityDisplay: Partial<Record<string, EntityDisplayLabel>> | undefined;
}): Promise<ConsoleJumpDestination[]> {
  const { context, permissionLevel, routePath } = options;
  const rank = RANK[permissionLevel];
  const trusted = rank >= RANK.trusted;
  const { entityService } = context;

  const projects =
    options.hasChat &&
    trusted &&
    entityService.getEntityTypes().includes("project") &&
    (await configuredProjectGrouping(context)) !== null;

  const workspaces: OfferedWorkspace[] = [
    ...listStudioSectionPages(permissionLevel),
    ...(options.hasChat && trusted
      ? [
          {
            id: STUDIO_CHAT_WORKSPACE_ID,
            label: "Chat",
            section: "chat" as const,
          },
        ]
      : []),
    ...(projects
      ? [{ id: "studio:projects", label: "Projects", section: "work" as const }]
      : []),
    ...options.workspaceRegistry
      .listOffered()
      .filter((workspace) => RANK[workspace.permission] <= rank)
      // The tree has its own order; a page it does not know keeps its priority.
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
      .map((workspace) => ({
        ...workspace,
        section: workspace.section ?? ("brain" as const),
      })),
    ...listBuiltInStudioWorkspaces(
      permissionLevel,
      studioConnections(context),
      studioCapabilities(context),
      context.ownerSurfaces().some((surface) => surface.kind === "models"),
      Boolean(context.routeByRole("dashboard")),
    ).map((workspace) => ({
      ...workspace,
      // Only the installed, permission-filtered catalog. Never index saved
      // accounts, credentials, form fields or operator instructions.
      keywords: [
        ...BUILT_IN_KEYWORDS[workspace.id],
        ...(workspace.connections ?? []).flatMap((connection) => [
          connection.title,
          ...(connection.variants ?? []).map((variant) => variant.title),
        ]),
        ...(workspace.capabilities ?? []).map((capability) => capability.title),
      ],
    })),
  ];

  const types = trusted
    ? entityService
        .getEntityTypes()
        // Language versions are reached from the entry they translate.
        .filter((entityType) => entityType !== TRANSLATION_TYPE)
        .map((entityType) => {
          const labels = entityTypeLabels(
            entityType,
            options.entityDisplay?.[entityType],
          );
          const config = entityService.getEntityTypeConfig(entityType);
          return {
            entityType,
            label: labels.pluralLabel,
            singularLabel: labels.label,
            isSingleton: context.shapes.isSingleton(entityType),
            classification: config.classification ?? "content",
            containedIn: config.containedIn,
            // Counts are the menu's to ask for; here every type is found.
            count: 0,
          };
        })
    : [];

  const tree = navigationTree({
    types,
    workspaces,
    groupings: [],
    mediaCounts: trusted
      ? {
          ...(types.some(({ entityType }) => entityType === "image") && {
            images: 0,
          }),
          ...(types.some(({ entityType }) => entityType === "document") && {
            documents: 0,
          }),
        }
      : {},
  });
  const keywords = new Map(
    workspaces.map(({ id, keywords: words }) => [id, words]),
  );
  const destination = (
    page: NavigationPage,
    section: string,
  ): ConsoleJumpDestination => {
    const words = page.kind === "workspace" ? keywords.get(page.id) : undefined;
    return {
      id:
        page.kind === "type"
          ? `studio/entities/${page.id}`
          : page.kind === "media"
            ? `studio/${page.id}`
            : page.id === STUDIO_CHAT_WORKSPACE_ID
              ? "studio/chat"
              : `studio/${page.id}`,
      title: page.label,
      // A section's own page is not listed under itself.
      sub: page.label === section ? "Studio" : section,
      href: navigationPageHref(routePath, page),
      // Types and files are offered once a search asks for them.
      ...(page.kind === "workspace" && { primary: true }),
      ...(words?.length && { keywords: [...words] }),
    };
  };
  return [
    ...tree.flatMap((section) =>
      sectionPages(section).map((page) => destination(page, section.label)),
    ),
    // What is placed on Account is found by name too.
    ...workspaces
      .filter(({ section }) => section === "account")
      .map(({ id, label, keywords: words }) => ({
        id: `studio/${id}`,
        title: label,
        sub: "Account",
        href: studioPlacedWorkspacePath(routePath, id, "account"),
        primary: true,
        ...(words?.length && { keywords: [...words] }),
      })),
  ];
}
