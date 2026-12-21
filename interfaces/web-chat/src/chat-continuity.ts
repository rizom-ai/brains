import {
  chatContinuitySchema,
  chatContinuityRequestSchema,
} from "@brains/contracts/chat";
import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";

const stateSchema = chatContinuitySchema
  .pick({ since: true, pins: true, read: true, bookmarks: true })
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
  });

/** Personal UI state, not conversation metadata: never shared with another
 * participant, submitted to the agent or used to grant conversation access. */
export async function syncChatState(
  request: Request,
  runtime: ClassRuntimeState,
  userId: string,
): Promise<Response> {
  const origin = request.headers.get("origin");
  if (
    (origin && origin !== new URL(request.url).origin) ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response("Forbidden", { status: 403 });
  const parsed = chatContinuityRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return new Response("Invalid sync request", { status: 400 });
  const { expectedUserId, session, pin, read, draft, bookmark } = parsed.data;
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
    if (bookmark) {
      const { conversationId, messageId, saved } = bookmark;
      const rest = (state.bookmarks ?? []).filter(
        ([thread, message]) =>
          thread !== conversationId || message !== messageId,
      );
      if (saved) rest.unshift([conversationId, messageId]);
      state.bookmarks = rest.slice(0, 500);
    }
    if (pin) {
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
        : (pin || bookmark || read || (draft && !conflict)) &&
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
        read: state.read,
        draft: { text: saved?.text ?? "", revision },
        conflict,
      }),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }
  return new Response("Retry sync", { status: 409 });
}
