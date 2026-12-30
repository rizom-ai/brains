import {
  chatCanvasRequestSchema,
  chatCanvasResponseSchema,
  chatCanvasStateSchema,
  type ChatCanvas,
  type ChatCanvasRequest,
  type ChatCanvasState,
  type ChatContinuityRequest,
  chatContinuitySchema,
  chatContinuityRequestSchema,
} from "@brains/contracts/chat";
import {
  requireSameOriginJson,
  type ClassRuntimeState,
  type ClassRuntimeStateStore,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { observeChatRead, type ReportChatRead } from "./chat-read-checks";
import { sha256Hex } from "@brains/utils/hash";

/** When each thing was last marked or unmarked, by what the mark is on. */
const markTimesSchema = z.array(z.tuple([z.string(), z.string()])).max(500);
type MarkTimes = z.output<typeof markTimesSchema>;

const stateSchema = chatContinuitySchema
  .pick({
    since: true,
    pins: true,
    read: true,
    bookmarks: true,
    projectLinks: true,
  })
  .extend({
    drafts: z
      .array(
        chatContinuitySchema.shape.draft.extend({
          session: z.string().nullable(),
        }),
      )
      .max(40),
    // Keep only revision tokens for recently cleared drafts. A late writer
    // must not mistake a clear for a draft that has never existed.
    cleared: z
      .array(z.object({ session: z.string().nullable(), revision: z.string() }))
      .max(500)
      .optional(),
    // Of what was unmarked too, so an older mark cannot bring it back.
    pinTimes: markTimesSchema.optional(),
    bookmarkTimes: markTimesSchema.optional(),
  });

/**
 * The times with this mark's added, or undefined when a later mark on the
 * same thing is known. A mark without a time is older than one with a time.
 */
function withMark(
  times: MarkTimes = [],
  subject: string,
  at: string | undefined,
): MarkTimes | undefined {
  const known = times.find(([id]) => id === subject)?.[1];
  if (known && (!at || Date.parse(known) > Date.parse(at))) return undefined;
  if (!at) return times;
  // A clock that runs ahead must not hold off what is marked after this.
  const marked = new Date(Math.min(Date.parse(at), Date.now())).toISOString();
  return [
    ...times.filter(([id]) => id !== subject).slice(-499),
    [subject, marked],
  ];
}

function canvasStore(
  runtime: ClassRuntimeState,
): ClassRuntimeStateStore<ChatCanvasState | string> {
  return runtime.scoped({
    namespace: "web-chat.canvas",
    schema: z.union([z.string(), chatCanvasStateSchema]),
  });
}
export async function clearSessionCanvases(
  runtime: ClassRuntimeState,
  session: string,
): Promise<void> {
  await canvasStore(runtime).clear({ keyPrefix: `${sha256Hex(session)}:` });
}

interface CanvasAccess {
  sealer?:
    | {
        seal: (text: string, context: string) => string;
        open: (text: string, context: string) => string;
      }
    | undefined;
  reportRead?: ReportChatRead;
  conversation: (session: string) => Promise<boolean>;
  entry: (ref: Pick<ChatCanvas, "entityType" | "id">) => Promise<boolean>;
}

// Keep document bodies out of the account-wide marks and message-draft record.
// A null request reads. A null value clears but preserves the revision so a
// delayed autosave cannot recreate a discarded draft.
async function syncCanvas(
  input: ChatCanvasRequest,
  runtime: ClassRuntimeState,
  userId: string,
  access: CanvasAccess,
): Promise<Response> {
  const { session, canvas } = input;
  if (input.expectedUserId !== userId)
    return new Response("Account changed", { status: 403 });
  if (!(await access.conversation(session)))
    return new Response("Conversation not found", { status: 404 });
  const store = canvasStore(runtime);
  const key = `${sha256Hex(session)}:${sha256Hex(userId)}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await store.get(key);
    const { sealer } = access;
    const unavailable = (): Response =>
      new Response("Private canvas unavailable", {
        status: 503,
        headers: { "Cache-Control": "private, no-store" },
      });
    if (!sealer && (current !== null || canvas)) return unavailable();
    let state: ChatCanvasState;
    try {
      state =
        typeof current === "string"
          ? chatCanvasStateSchema.parse(
              JSON.parse(sealer?.open(current, key) ?? ""),
            )
          : (current ?? { revision: "", value: null });
    } catch {
      // A damaged or differently keyed draft must never look empty to autosave.
      return unavailable();
    }
    const conflict = !!canvas && canvas.revision !== state.revision;
    const result =
      canvas && !conflict
        ? { revision: crypto.randomUUID(), value: canvas.value }
        : state;
    if (result.value && !(await access.entry(result.value)))
      return new Response("Entry unavailable", { status: 403 });
    // Migrate an authorized existing working copy without advancing its revision.
    if (
      sealer &&
      ((canvas && !conflict) ||
        (current !== null && typeof current !== "string"))
    ) {
      const sealed = sealer.seal(JSON.stringify(result), key);
      const written =
        current !== null
          ? await store.compareAndSet(key, current, sealed)
          : await store.setIfNotExists(key, sealed);
      if (!written) continue;
    }
    return Response.json(
      chatCanvasResponseSchema.parse({ ...result, conflict }),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return new Response("Retry sync", { status: 409 });
}

/** Personal UI state, not conversation metadata: never shared with another
 * participant, submitted to the agent or used to grant conversation access. */
export async function syncChatState(
  request: Request,
  runtime: ClassRuntimeState,
  userId: string,
  access: CanvasAccess,
): Promise<Response> {
  // HTTPS terminates at the proxy. Use the same public origin as the route
  // guard, not the internal HTTP hop, including for clients without cookies.
  if (request.headers.has("origin") || request.headers.has("cookie")) {
    const denied = requireSameOriginJson(request);
    if (denied) return denied;
  } else if (
    !request.headers.get("content-type")?.startsWith("application/json")
  ) {
    return new Response("Forbidden", { status: 403 });
  }
  const body: unknown = await request.json().catch(() => null);
  const canvas = chatCanvasRequestSchema.safeParse(body);
  if (canvas.success) {
    const run = (): Promise<Response> =>
      syncCanvas(canvas.data, runtime, userId, access);
    return canvas.data.canvas === null
      ? observeChatRead("canvas", run, access.reportRead)
      : run();
  }
  const parsed = chatContinuityRequestSchema.safeParse(body);
  if (!parsed.success)
    return new Response("Invalid sync request", { status: 400 });
  const input = parsed.data;
  const link = input.projectLink;
  // Personal organization only: never alter the conversation's handoff or share it.
  if (
    link?.linked &&
    (input.expectedUserId !== userId ||
      !(await access.conversation(link.conversationId)) ||
      !(await access.entry({ entityType: "project", id: link.projectId })))
  )
    return new Response("Link unavailable", { status: 403 });
  const run = (): Promise<Response> =>
    syncPersonalState(input, runtime, userId);
  return input.session !== undefined &&
    !input.draft &&
    !input.pin &&
    !input.bookmark &&
    !input.projectLink &&
    !input.read
    ? observeChatRead("draft", run, access.reportRead)
    : run();
}

async function syncPersonalState(
  input: ChatContinuityRequest,
  runtime: ClassRuntimeState,
  userId: string,
): Promise<Response> {
  const { expectedUserId, session, pin, read, draft, bookmark } = input;
  // An old Studio tab can outlive a sign-out and a different user's sign-in.
  // The authenticated principal alone determines the storage key.
  if (expectedUserId !== userId)
    return new Response("Account changed", { status: 403 });
  if (draft && session === undefined)
    return new Response("Missing draft session", { status: 400 });
  const store = runtime.scoped({
    namespace: "web-chat.continuity",
    schema: stateSchema,
  });
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await store.get(userId);
    const state = current
      ? structuredClone(current)
      : stateSchema.parse({
          since: Date.now(),
          pins: [],
          read: [],
          drafts: [],
        });
    const previous = state.drafts.find((item) => item.session === session);
    const cleared = state.cleared?.find((item) => item.session === session);
    const conflict = Boolean(
      draft &&
      draft.revision !== (previous?.revision ?? cleared?.revision ?? "") &&
      draft.text !== (previous?.text ?? ""),
    );
    if (input.projectLink) {
      const { projectId, conversationId, linked } = input.projectLink;
      const rest = (state.projectLinks ?? []).filter(
        ([project, conversation]) =>
          project !== projectId || conversation !== conversationId,
      );
      if (linked) {
        if (rest.length >= 500)
          return new Response("Project link limit reached", { status: 409 });
        rest.unshift([projectId, conversationId]);
      }
      state.projectLinks = rest;
    }
    const bookmarkTimes =
      bookmark &&
      withMark(
        state.bookmarkTimes,
        JSON.stringify([bookmark.conversationId, bookmark.messageId]),
        bookmark.at,
      );
    if (bookmarkTimes) {
      const { conversationId, messageId, saved } = bookmark;
      state.bookmarkTimes = bookmarkTimes;
      const rest = (state.bookmarks ?? []).filter(
        ([thread, message]) =>
          thread !== conversationId || message !== messageId,
      );
      if (saved) rest.unshift([conversationId, messageId]);
      state.bookmarks = rest.slice(0, 500);
    }
    const pinTimes = pin && withMark(state.pinTimes, pin.id, pin.at);
    if (pinTimes) {
      state.pinTimes = pinTimes;
      state.pins = state.pins.filter((id) => id !== pin.id);
      if (pin.pinned) state.pins.unshift(pin.id);
      state.pins = state.pins.slice(0, 500);
    }
    if (
      read &&
      !state.read.some(
        ([id, at]) => id === read.id && Date.parse(at) >= Date.parse(read.at),
      )
    ) {
      state.read = state.read.filter(([id]) => id !== read.id).slice(-499);
      state.read.push([read.id, read.at]);
    }
    if (
      session !== undefined &&
      draft &&
      !conflict &&
      draft.text !== (previous?.text ?? "")
    ) {
      state.drafts = state.drafts.filter((item) => item.session !== session);
      state.cleared = (state.cleared ?? []).filter(
        (item) => item.session !== session,
      );
      if (draft.text) {
        if (state.drafts.length >= 40)
          return new Response("Draft limit reached", { status: 409 });
        state.drafts.push({
          session,
          text: draft.text,
          revision: crypto.randomUUID(),
        });
      } else {
        state.cleared = state.cleared.slice(-499);
        state.cleared.push({ session, revision: crypto.randomUUID() });
      }
    }
    if (
      !current
        ? !(await store.setIfNotExists(userId, state))
        : (pin ||
            bookmark ||
            input.projectLink ||
            read ||
            (draft && !conflict)) &&
          !(await store.compareAndSet(userId, current, state))
    )
      continue;
    const saved = state.drafts.find((item) => item.session === session);
    const revision =
      saved?.revision ??
      state.cleared?.find((item) => item.session === session)?.revision ??
      "";
    return Response.json(
      chatContinuitySchema.parse({
        since: state.since,
        pins: state.pins,
        bookmarks: state.bookmarks ?? [],
        ...(state.projectLinks && { projectLinks: state.projectLinks }),
        read: state.read,
        draft: { text: saved?.text ?? "", revision },
        conflict,
      }),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return new Response("Retry sync", { status: 409 });
}
