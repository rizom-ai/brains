import {
  heldMessageIds,
  type InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import {
  STUDIO_LIBRARY_SOURCE,
  type AuthPrincipal,
  type PeopleGroup,
} from "@brains/contracts";
import {
  CHAT_SHARING_METADATA_KEY,
  chatReadersSchema,
  shareChatRequestSchema,
  type ChatPerson,
  type ChatReaders,
  type ChatSharing,
} from "@brains/contracts/chat";
import {
  ALL_MESSAGES,
  contextHandoffOf,
  ownsConversation,
  sharingOf,
  type WebChatConversation,
  type WebChatConversationAccess,
} from "./conversation-access";
import { resolveWebChatSession } from "./session-handlers";

interface SharingHandlerDeps {
  conversations: InterfaceRuntime["conversations"];
  auth: InterfaceRuntime["auth"];
  resolveAccess(request: Request): Promise<WebChatConversationAccess>;
  interfaceType: string;
}

interface Directory {
  people: ChatPerson[];
  groups: PeopleGroup[];
}

/** One line per person who can use Chat, whatever accounts they have. */
export function chatPeople(
  users: readonly AuthPrincipal[],
  personId: string | undefined,
): ChatPerson[] {
  const people = new Map(
    users
      .filter(
        (user) => user.status === "active" && user.permissionLevel !== "public",
      )
      .map((user) => [
        user.personId,
        {
          id: user.personId,
          name: user.displayName,
          you: user.personId === personId,
        },
      ]),
  );
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}

async function readDirectory(
  deps: SharingHandlerDeps,
  access: WebChatConversationAccess,
): Promise<Directory> {
  const auth = deps.auth();
  if (!auth) return { people: [], groups: [] };
  const [users, groups] = await Promise.all([
    auth.listUsers(),
    auth.peopleGroups.list(),
  ]);
  return { people: chatPeople(users, access.personId), groups };
}

const membersOf = (group: PeopleGroup, people: ChatPerson[]): ChatPerson[] =>
  people.filter(({ id }) => group.memberPersonIds.includes(id));

/** The groups they can share with: an admin any, everyone else their own. */
const groupsFor = (
  directory: Directory,
  access: WebChatConversationAccess,
): PeopleGroup[] =>
  directory.groups.filter(
    ({ memberPersonIds }) =>
      access.permissionLevel === "admin" ||
      (access.personId !== undefined &&
        memberPersonIds.includes(access.personId)),
  );

function peopleSharedWith(
  sharing: ChatSharing | null,
  { people, groups }: Directory,
): ChatPerson[] {
  switch (sharing?.kind) {
    case "team":
      return people;
    case "group": {
      const group = groups.find(({ id }) => id === sharing.groupId);
      return group ? membersOf(group, people) : [];
    }
    case "people":
      return people.filter(({ id }) => sharing.personIds.includes(id));
    case undefined:
      return [];
  }
}

async function readersOf(
  conversation: WebChatConversation,
  access: WebChatConversationAccess,
  deps: SharingHandlerDeps,
): Promise<ChatReaders> {
  const directory = await readDirectory(deps, access);
  const sharing = sharingOf(conversation);
  const owner = directory.people.filter(
    ({ id }) => id === conversation.personId,
  );
  const others = peopleSharedWith(sharing, directory).filter(
    ({ id }) => id !== conversation.personId,
  );
  const group =
    sharing?.kind === "group"
      ? directory.groups.find(({ id }) => id === sharing.groupId)
      : undefined;
  const isOwned =
    ownsConversation(conversation, access) &&
    contextHandoffOf(conversation)?.sourceId !== STUDIO_LIBRARY_SOURCE;
  const messages = isOwned
    ? await deps.conversations.getMessages(conversation.id, {
        limit: ALL_MESSAGES,
      })
    : undefined;
  const held = messages && heldMessageIds(messages);
  return chatReadersSchema.parse({
    sharing,
    readers: [...owner, ...others],
    ...(group && { groupName: group.name }),
    ...(held && {
      owned: {
        held: messages.filter(
          ({ id, role }) => role === "assistant" && held.has(id),
        ).length,
        people: directory.people.filter(({ you }) => !you),
        groups: groupsFor(directory, access).map((candidate) => ({
          id: candidate.id,
          name: candidate.name,
          people: membersOf(candidate, directory.people),
        })),
      },
    }),
  });
}

/** Whether everyone and every group named is one this owner can share with. */
function canShareWith(
  sharing: ChatSharing,
  directory: Directory,
  access: WebChatConversationAccess,
): boolean {
  switch (sharing.kind) {
    case "team":
      return true;
    case "group":
      return groupsFor(directory, access).some(
        ({ id }) => id === sharing.groupId,
      );
    case "people":
      return sharing.personIds.every((personId) =>
        directory.people.some(({ id, you }) => id === personId && !you),
      );
  }
}

const readersResponse = (readers: ChatReaders): Response =>
  Response.json(readers, {
    headers: { "Cache-Control": "private, no-store" },
  });

export async function handleReadersRequest(
  request: Request,
  deps: SharingHandlerDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public")
    return new Response("Forbidden", { status: 403 });
  const conversation = await resolveWebChatSession(request, deps, access);
  if (conversation instanceof Response) return conversation;
  return readersResponse(await readersOf(conversation, access, deps));
}

/** Only the owner says who reads a chat; ending it takes it from all others. */
export async function handleShareRequest(
  request: Request,
  deps: SharingHandlerDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public")
    return new Response("Forbidden", { status: 403 });
  const conversation = await resolveWebChatSession(request, deps, access, {
    owned: true,
  });
  if (conversation instanceof Response) return conversation;
  // Without an owner there is nobody whose chat it stays.
  if (!conversation.personId)
    return new Response("This chat has no owner", { status: 409 });
  const parsed = shareChatRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return new Response("Invalid sharing request", { status: 400 });
  const { sharing } = parsed.data;
  if (
    sharing &&
    contextHandoffOf(conversation)?.sourceId === STUDIO_LIBRARY_SOURCE
  )
    return new Response("Library selections stay private", { status: 409 });
  if (
    sharing &&
    !canShareWith(sharing, await readDirectory(deps, access), access)
  )
    return new Response("Cannot share with them", { status: 400 });
  const saved = await deps.conversations.updateMetadata({
    conversationId: conversation.id,
    metadata: { [CHAT_SHARING_METADATA_KEY]: sharing },
  });
  const updated = await deps.conversations.get(conversation.id);
  if (!updated) return new Response("Conversation not found", { status: 404 });
  if (!saved || !ownsConversation(updated, access))
    return new Response("Chat changed. Reload and try again.", { status: 409 });
  return readersResponse(await readersOf(updated, access, deps));
}
