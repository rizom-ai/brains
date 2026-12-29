import type { RoomEntry } from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import type { StudioContext } from "./studio-context";
import { studioEntityPath } from "./studio-paths";
export const STUDIO_CHAT_ROUTE_PATH = "/chat";
export const STUDIO_CHAT_WORKSPACE_ID = "web-chat:chat";
export const STUDIO_CHAT_WORKSPACE_RENDERER = "StudioChatWorkspace";

export interface StudioChatWorkspaceDescriptor {
  readonly id: typeof STUDIO_CHAT_WORKSPACE_ID;
  readonly pluginId: "studio";
  readonly label: "Chat";
  readonly rendererName: typeof STUDIO_CHAT_WORKSPACE_RENDERER;
  readonly priority: -80;
  readonly permission: "trusted";
  readonly urlQuery: true;
  readonly chatApiPath: string;
  readonly entityTypes: readonly [];
  readonly section: "chat";
}

/** Where the brain serves chat turns, when it has a chat surface. */
export function resolveStudioChatApiPath(
  context: StudioContext,
): string | undefined {
  return context.routeByRole("chat-api")?.fullPath;
}

const permissionRank: Record<UserPermissionLevel, number> = {
  public: 0,
  trusted: 1,
  admin: 2,
};

export function studioChatWorkspacePath(
  _routePath: string,
  conversationId?: string,
): string {
  if (!conversationId) return STUDIO_CHAT_ROUTE_PATH;
  const search = new URLSearchParams({ session: conversationId });
  return `${STUDIO_CHAT_ROUTE_PATH}?${search.toString()}`;
}

/** A room's address in Chat, or that of one message in it. */
export function studioRoomPath(roomId: string, messageId?: string): string {
  const search = new URLSearchParams({
    room: roomId,
    ...(messageId !== undefined && { message: messageId }),
  });
  return `${STUDIO_CHAT_ROUTE_PATH}?${search}`;
}

/** An entry with one of the rooms about it open beside it. */
export function studioEntryRoomPath(
  studioBasePath: string,
  { entityType, entityId }: RoomEntry,
  roomId: string,
): string {
  const search = new URLSearchParams({ room: roomId });
  return `${studioEntityPath(studioBasePath, entityType, entityId)}?${search}`;
}

/** Closed host-owned workspace; presence follows the resolved Chat capability. */
export function listBuiltInStudioChatWorkspaces(
  permissionLevel: UserPermissionLevel,
  chatApiPath: string | undefined,
): StudioChatWorkspaceDescriptor[] {
  if (
    !chatApiPath ||
    permissionRank[permissionLevel] < permissionRank.trusted
  ) {
    return [];
  }
  return [
    {
      id: STUDIO_CHAT_WORKSPACE_ID,
      pluginId: "studio",
      label: "Chat",
      rendererName: STUDIO_CHAT_WORKSPACE_RENDERER,
      priority: -80,
      permission: "trusted",
      urlQuery: true,
      chatApiPath,
      entityTypes: [],
      section: "chat",
    },
  ];
}
