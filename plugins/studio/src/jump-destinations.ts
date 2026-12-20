import type {
  ConsoleJumpDestination,
  SurfacePermissionLevel,
} from "@brains/contracts";
import {
  listBuiltInStudioWorkspaces,
  STUDIO_APPEARANCE_ID,
  STUDIO_MODELS_ID,
  STUDIO_ACCOUNT_WORKSPACE_ID,
  STUDIO_CAPABILITIES_ID,
  STUDIO_CONNECTIONS_ID,
  STUDIO_SHARED_WORKSPACE_ID,
  studioConnections,
  studioCapabilities,
} from "./account-workspace";
import { STUDIO_CHAT_ROUTE_PATH } from "./chat-workspace";
import {
  entityTypeLabels,
  TRANSLATION_TYPE,
  type EntityDisplayLabel,
} from "./config";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";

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

/**
 * The pages Studio offers the ⌘K palette for one caller: its workspaces,
 * Chat and Account up front, and every collection on a matching search.
 * Floors here only decide what is offered; each page still checks access.
 */
export function studioJumpDestinations(options: {
  context: StudioContext;
  routePath: string;
  permissionLevel: SurfacePermissionLevel;
  workspaceRegistry: StudioWorkspaceRegistry;
  hasChat: boolean;
  entityDisplay: Partial<Record<string, EntityDisplayLabel>> | undefined;
}): ConsoleJumpDestination[] {
  const base = options.routePath.replace(/\/+$/, "");
  const rank = RANK[options.permissionLevel];
  const workspaceHref = (id: string): string =>
    `${base}/workspaces/${encodeURIComponent(id)}`;

  const pages: {
    id: string;
    label: string;
    priority: number;
    keywords?: readonly string[];
  }[] = [
    ...options.workspaceRegistry
      .listOffered()
      .filter((workspace) => RANK[workspace.permission] <= rank),
    ...listBuiltInStudioWorkspaces(
      options.permissionLevel,
      studioConnections(options.context),
      studioCapabilities(options.context),
      options.context
        .ownerSurfaces()
        .some((surface) => surface.kind === "models"),
      Boolean(options.context.routeByRole("dashboard")),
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
  const workspaces = pages
    .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id))
    .map((workspace) => ({
      id: `studio/${workspace.id}`,
      title: workspace.label,
      sub: "Studio",
      href: workspaceHref(workspace.id),
      primary: true,
      ...(workspace.keywords?.length
        ? { keywords: [...workspace.keywords] }
        : {}),
    }));

  const chat =
    options.hasChat && rank >= RANK.trusted
      ? [
          {
            id: "studio/chat",
            title: "Chat",
            sub: "Studio",
            href: STUDIO_CHAT_ROUTE_PATH,
            primary: true,
          },
        ]
      : [];

  const { entityService } = options.context;
  const collections =
    rank >= RANK.trusted
      ? entityService
          .getEntityTypes()
          .filter(
            (type) =>
              entityService.getEntityTypeConfig(type).containedIn ===
                undefined &&
              // Language versions are reached from the entry they translate.
              type !== TRANSLATION_TYPE,
          )
          .map((type) => ({
            id: `studio/entities/${type}`,
            title: entityTypeLabels(type, options.entityDisplay?.[type])
              .pluralLabel,
            sub:
              entityService.getEntityTypeConfig(type).classification ===
              "system"
                ? "System"
                : "Library",
            href: `${base}/entities/${encodeURIComponent(type)}`,
          }))
      : [];

  return [
    ...workspaces.slice(0, 1),
    ...chat,
    ...workspaces.slice(1),
    ...collections,
  ];
}
