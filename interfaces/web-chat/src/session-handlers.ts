import {
  ANSWER_LEVEL_METADATA_KEY,
  GROUP_RECORDS_METADATA_KEY,
  groupRecordsOf,
  type InterfaceRuntime,
  coerceConversationMetadata,
  getStoredMessageCards,
  heldMessageIds,
  sharedContentMetadata,
  isTeamReadableAnswer,
} from "@brains/sdk/internal/interface-runtime";
import {
  archiveChatSessionResponseSchema,
  branchChatSessionRequestSchema,
  chatContextHandoffResponseSchema,
  type ChatContextHandoffRequest,
  chatSessionSchema,
  chatSessionsResponseSchema,
  chatSessionListQuerySchema,
  deleteChatSessionResponseSchema,
  renameChatSessionRequestSchema,
  renameChatSessionResponseSchema,
} from "@brains/contracts/chat";
import {
  ALL_MESSAGES,
  canAccessBrowserConversation,
  contextHandoffOf,
  ownsConversation,
  recentChatMessages,
  sharingOf,
  withoutHeldMessages,
  type WebChatConversation,
  type WebChatConversationAccess,
} from "./conversation-access";

import { stripInternalEntityMemoryNote } from "./display-content";

/**
 * Set with a title somebody typed. Any other title may come from the question
 * or the entry a chat began with, which stay with the owner when they are held.
 */
const TYPED_TITLE_METADATA_KEY = "titleTyped";
const webChatTitleMessageLimit = 6;
const webChatTitleMaxLength = 48;

type AccessResolver = (request: Request) => Promise<WebChatConversationAccess>;
type ConversationService = InterfaceRuntime["conversations"];

interface SessionHandlerDeps {
  conversations: ConversationService;
  resolveAccess: AccessResolver;
  interfaceType: string;
}

interface SessionListDeps extends SessionHandlerDeps {
  /** Whether everyone in the team may read what a chat began from. */
  isContextTeamReadable(handoff: ChatContextHandoffRequest): Promise<boolean>;
  /** The names of the people whose chats these are. */
  ownerNames(personIds: ReadonlySet<string>): Promise<Map<string, string>>;
}

type StoredMessages = Awaited<ReturnType<ConversationService["getMessages"]>>;

/** A chat as one reader sees it: its last messages, its first, and its title. */
interface SessionView {
  messages: StoredMessages;
  title: string;
  contextHandoff: ChatContextHandoffRequest | undefined;
}

async function ownView(
  conversation: WebChatConversation,
  deps: SessionListDeps,
): Promise<SessionView> {
  const messages = await deps.conversations.getMessages(conversation.id, {
    limit: 100,
  });
  const opening =
    messages.length === 100
      ? await deps.conversations.getMessages(conversation.id, {
          range: { start: 1, end: webChatTitleMessageLimit },
        })
      : messages;
  return {
    messages,
    title: getConversationTitle(conversation, opening),
    contextHandoff: contextHandoffOf(conversation),
  };
}

/** What the others see says nothing of what stays with the owner. */
async function sharedView(
  conversation: WebChatConversation,
  deps: SessionListDeps,
): Promise<SessionView> {
  const messages = withoutHeldMessages(
    await deps.conversations.getMessages(conversation.id, {
      limit: ALL_MESSAGES,
    }),
  );
  const handoff = contextHandoffOf(conversation);
  const contextHandoff =
    handoff && (await deps.isContextTeamReadable(handoff))
      ? handoff
      : undefined;
  const metadata = coerceConversationMetadata(conversation.metadata);
  const isTitleTheirs =
    metadata[TYPED_TITLE_METADATA_KEY] === true || contextHandoff !== undefined;
  return {
    messages,
    title: getConversationTitle(
      isTitleTheirs ? conversation : { metadata: {} },
      messages,
    ),
    contextHandoff,
  };
}

/** The chats a search found, less those only the owner's own part matched. */
async function searchPage(
  search: { needle: string; offset: number; limit: number },
  list: (page: {
    offset: number;
    limit: number;
  }) => Promise<WebChatConversation[]>,
  matches: (conversation: WebChatConversation) => Promise<boolean>,
  found: WebChatConversation[] = [],
  cursor = 0,
  omitted = 0,
): Promise<{ conversations: WebChatConversation[]; omitted: number }> {
  const page = await list({ offset: cursor, limit: 100 });
  const matched = await Promise.allSettled(page.map(matches));
  const all = [
    ...found,
    ...page.filter((_, index) => {
      const result = matched[index];
      return result?.status === "fulfilled" && result.value;
    }),
  ];
  const missing =
    omitted + matched.filter(({ status }) => status === "rejected").length;
  const end = search.offset + search.limit;
  return page.length < 100 || all.length >= end
    ? { conversations: all.slice(search.offset, end), omitted: missing }
    : searchPage(search, list, matches, all, cursor + 100, missing);
}

export async function handleSessionsRequest(
  request: Request,
  deps: SessionListDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public") {
    return new Response("Forbidden", { status: 403 });
  }
  if (access.permissionLevel === "trusted" && !access.personId) {
    return new Response("Forbidden", { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const archived = params.get("archived");
  const parsed = chatSessionListQuerySchema.safeParse({
    query: params.get("q") ?? undefined,
    archived:
      archived === null
        ? undefined
        : archived === "true"
          ? true
          : archived === "false"
            ? false
            : archived,
    offset: params.has("offset") ? Number(params.get("offset")) : undefined,
    limit: params.has("limit") ? Number(params.get("limit")) : undefined,
  });
  if (!parsed.success)
    return new Response("Invalid session query", { status: 400 });
  const query = parsed.data;
  const list = (page: {
    offset: number;
    limit: number;
  }): Promise<WebChatConversation[]> =>
    deps.conversations.list({
      interfaceType: deps.interfaceType,
      ...query,
      ...page,
      reader: {
        personId: access.personId,
        groupIds: access.groupIds ?? [],
        unowned: access.permissionLevel === "admin",
      },
    });
  const viewOf = (conversation: WebChatConversation): Promise<SessionView> =>
    ownsConversation(conversation, access)
      ? ownView(conversation, deps)
      : sharedView(conversation, deps);
  const needle = query.query.trim().toLowerCase();
  const { conversations, omitted } = needle
    ? await searchPage({ needle, ...query }, list, async (conversation) => {
        if (ownsConversation(conversation, access)) return true;
        const view = await sharedView(conversation, deps);
        return [
          view.title,
          ...view.messages.map(({ content }) =>
            stripInternalEntityMemoryNote(content),
          ),
        ].some((text) => text.toLowerCase().includes(needle));
      })
    : { conversations: await list(query), omitted: 0 };
  const owners = await deps.ownerNames(
    new Set(
      conversations.flatMap((conversation) =>
        conversation.personId && !ownsConversation(conversation, access)
          ? [conversation.personId]
          : [],
      ),
    ),
  );
  const rows = await Promise.allSettled(
    conversations.map(async (conversation) => {
      // Never turn a malformed identifier into a link to a different thread.
      const id = chatSessionSchema.shape.id.safeParse(conversation.id);
      if (!id.success || id.data !== conversation.id) return null;
      const lastActiveAt = [
        conversation.lastActiveAt,
        conversation.updatedAt,
        conversation.createdAt,
        conversation.startedAt,
      ].find(
        (value) =>
          chatSessionSchema.shape.lastActiveAt.safeParse(value).success,
      );
      if (!lastActiveAt) return null;
      const { messages, title, contextHandoff } = await viewOf(conversation);
      const owner = owners.get(conversation.personId ?? "");
      let match: { messageId: string; excerpt: string } | undefined;
      if (needle) {
        for (const message of messages) {
          const text = stripInternalEntityMemoryNote(message.content);
          const at = text.toLowerCase().indexOf(needle);
          if (at < 0) continue;
          const start = Math.max(0, at - 36);
          const snippet = text
            .slice(start, start + 160)
            .replace(/\s+/g, " ")
            .trim();
          const candidate = chatSessionSchema.shape.match.safeParse({
            messageId: message.id,
            excerpt: `${start ? "…" : ""}${snippet}${text.length > start + 160 ? "…" : ""}`,
          });
          if (candidate.success && candidate.data?.messageId === message.id)
            match = candidate.data;
        }
      }
      const pending = new Set<string>();
      for (const message of messages) {
        if (message.role !== "assistant") continue;
        for (const card of getStoredMessageCards(message.metadata)) {
          if (card.kind !== "tool-approval") continue;
          const key = JSON.stringify([card.toolName, card.id]);
          if (card.state === "approval-requested") pending.add(key);
          if (card.state.startsWith("output-")) pending.delete(key);
        }
      }
      const row = chatSessionSchema.safeParse({
        id: conversation.id,
        ...(pending.size ? { pendingApprovals: pending.size } : {}),
        title,
        ...(match ? { match } : {}),
        lastActiveAt,
        ...(query.archived ? { archived: true } : {}),
        ...(contextHandoff ? { contextHandoff } : {}),
        ...(sharingOf(conversation)
          ? { shared: { ...(owner ? { owner } : {}) } }
          : {}),
      });
      return row.success ? row.data : null;
    }),
  );
  const sessions = rows.flatMap((row) =>
    row.status === "fulfilled" && row.value ? [row.value] : [],
  );
  // A failed history read must not hide unrelated conversations, nor should a
  // complete outage look like a new account with an empty history.
  const missing = omitted + rows.length - sessions.length;
  if (missing && !sessions.length)
    return new Response("Session list unavailable", { status: 503 });
  return Response.json(chatSessionsResponseSchema.parse({ sessions }), {
    headers: {
      "Cache-Control": "private, no-store",
      ...(missing ? { "X-Chat-Omitted": String(missing) } : {}),
    },
  });
}

// Branch only the visible text. Never clone an approval, an upload capability,
// a playbook run or the source conversation's access/context metadata.
export async function handleBranchSessionRequest(
  request: Request,
  deps: SessionHandlerDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public")
    return new Response("Forbidden", { status: 403 });
  const source = await resolveWebChatSession(request, deps, access);
  if (source instanceof Response) return source;
  const body = branchChatSessionRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success)
    return new Response("Invalid branch request", { status: 400 });
  const isOwner = ownsConversation(source, access);
  const history = await recentChatMessages(
    deps.conversations,
    source.id,
    isOwner,
  );
  const index = history.findIndex(
    (message) => message.id === body.data.messageId,
  );
  if (index < 0) return new Response("Message not found", { status: 404 });
  const messages = history.slice(0, index + 1);
  const held = heldMessageIds(history);
  if (
    access.permissionLevel !== "admin" &&
    messages.some((message) =>
      isOwner ? !isTeamReadableAnswer(message) : held.has(message.id),
    )
  )
    return new Response("Conversation cannot be branched", { status: 403 });
  const id = `web-${crypto.randomUUID()}`;
  await deps.conversations.start({
    sessionId: id,
    channelId: id,
    interfaceType: deps.interfaceType,
    ...(access.personId ? { personId: access.personId } : {}),
    metadata: {
      channelName: "Web Chat",
      channelId: id,
      interfaceType: deps.interfaceType,
    },
  });
  const created = await deps.conversations.get(id);
  if (!canAccessBrowserConversation(created, access, deps.interfaceType))
    return new Response("Branch unavailable", { status: 409 });
  try {
    await deps.conversations.updateMetadata({
      conversationId: id,
      metadata: {
        title: displayTitle(
          `Branch · ${getConversationTitle(isOwner ? source : { metadata: {} }, messages)}`,
        ),
      },
    });
    for (const message of messages) {
      const content = stripInternalEntityMemoryNote(message.content);
      if (!content.trim()) continue;
      const groups = groupRecordsOf(message);
      await deps.conversations.addMessage({
        conversationId: id,
        role: message.role,
        content,
        metadata: {
          userPermissionLevel: access.permissionLevel,
          // The copy keeps what is known of where an answer came from.
          ...(access.permissionLevel === "admin" && {
            [ANSWER_LEVEL_METADATA_KEY]: held.has(message.id)
              ? "admin"
              : "trusted",
          }),
          ...(groups.length > 0 && { [GROUP_RECORDS_METADATA_KEY]: groups }),
          ...sharedContentMetadata(message),
        },
      });
    }
  } catch (error) {
    await deps.conversations.delete(id);
    throw error;
  }
  return Response.json(
    chatContextHandoffResponseSchema.parse({ conversationId: id }),
  );
}

export async function handleDeleteSessionRequest(
  request: Request,
  deps: SessionHandlerDeps & {
    clearCanvases: (session: string) => Promise<void>;
  },
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public") {
    return new Response("Forbidden", { status: 403 });
  }

  const conversation = await resolveWebChatSession(request, deps, access, {
    owned: true,
  });
  if (conversation instanceof Response) return conversation;

  const deleted = await deps.conversations.delete(conversation.id);
  if (deleted) await deps.clearCanvases(conversation.id);
  return Response.json(deleteChatSessionResponseSchema.parse({ deleted }));
}

export async function handleRenameSessionRequest(
  request: Request,
  deps: SessionHandlerDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public") {
    return new Response("Forbidden", { status: 403 });
  }

  const conversation = await resolveWebChatSession(request, deps, access, {
    owned: true,
  });
  if (conversation instanceof Response) return conversation;

  const parsed = renameChatSessionRequestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return new Response("Invalid rename request", { status: 400 });
  }

  const renamed = await deps.conversations.updateMetadata({
    conversationId: conversation.id,
    metadata: { title: parsed.data.title, [TYPED_TITLE_METADATA_KEY]: true },
  });

  return Response.json(
    renameChatSessionResponseSchema.parse({
      renamed,
      title: parsed.data.title,
    }),
  );
}

export async function handleArchiveSessionRequest(
  request: Request,
  deps: SessionHandlerDeps,
): Promise<Response> {
  const access = await deps.resolveAccess(request);
  if (access.permissionLevel === "public") {
    return new Response("Forbidden", { status: 403 });
  }

  const conversation = await resolveWebChatSession(request, deps, access, {
    owned: true,
  });
  if (conversation instanceof Response) return conversation;

  const archived = await deps.conversations.updateMetadata({
    conversationId: conversation.id,
    metadata: { archivedAt: new Date().toISOString() },
  });

  return Response.json(archiveChatSessionResponseSchema.parse({ archived }));
}

/**
 * Resolve the `?id` conversation for a request, enforcing browser-conversation
 * access. Shared by the session and message handlers so the 400/404 semantics
 * cannot drift between them.
 */
export async function resolveWebChatSession(
  request: Request,
  deps: Pick<SessionHandlerDeps, "conversations" | "interfaceType">,
  access: WebChatConversationAccess,
  options: { owned?: boolean } = {},
): Promise<WebChatConversation | Response> {
  const conversationId = new URL(request.url).searchParams.get("id");
  if (!conversationId) {
    return new Response("Missing conversation id", { status: 400 });
  }

  const conversation = await deps.conversations.get(conversationId);
  if (!canAccessBrowserConversation(conversation, access, deps.interfaceType)) {
    return new Response("Conversation not found", { status: 404 });
  }
  if (options.owned && !ownsConversation(conversation, access))
    return new Response("Only the owner of this chat can do that", {
      status: 403,
    });

  return conversation;
}

function getConversationTitle(
  conversation: Pick<WebChatConversation, "metadata">,
  history: readonly { role: string; content: string }[],
): string {
  const renamedTitle = getMetadataTitle(conversation.metadata);
  if (renamedTitle) return displayTitle(renamedTitle.trim());

  const messages = history.slice(0, webChatTitleMessageLimit);
  const firstUserMessage = messages.find(
    (message) => message.role === "user" && message.content.trim().length > 0,
  );
  if (!firstUserMessage) return "New conversation";

  const line = firstUserMessage.content.trim().split(/\r?\n/, 1)[0] ?? "";
  const topic = line
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:please\s+)?(?:can|could|would) you (?:please )?/i, "")
    .replace(
      /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g,
      (_whole: string, target: string, label: string | undefined): string =>
        label ?? target,
    )
    .replace(/\s+/g, " ")
    .trim();
  const firstLine = topic
    ? topic.charAt(0).toUpperCase() + topic.slice(1)
    : line;
  return displayTitle(firstLine);
}

// Stored titles can come from outside Chat's rename form. Bound the projection,
// not the source metadata, so one long title cannot invalidate the whole page.
function displayTitle(title: string): string {
  if (title.length <= webChatTitleMaxLength) return title;
  let end = webChatTitleMaxLength - 1;
  // The contract counts UTF-16 units. Don't split a surrogate pair at the cut.
  if ((title.codePointAt(end - 1) ?? 0) > 0xffff) end--;
  return `${title.slice(0, end).trimEnd()}…`;
}

function getMetadataTitle(metadata: unknown): string | undefined {
  const title = coerceConversationMetadata(metadata)["title"];
  return typeof title === "string" && title.trim().length > 0
    ? title
    : undefined;
}
