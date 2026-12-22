import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

/**
 * What the brain remembers of a person's ready-made chat: that it is being
 * opened, since when, or that it was seen to. The second is kept for good, so
 * a chat the person leaves does not come back.
 */
export const brainChatStateSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{
      status: z.ZodLiteral<"opening">;
      since: z.ZodNumber;
      claim: z.ZodString;
    }>,
    z.ZodObject<{ status: z.ZodLiteral<"done"> }>,
  ]
> = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("opening"),
    since: z.number(),
    claim: z.string(),
  }),
  z.object({ status: z.literal("done") }),
]);

export type BrainChatState = z.output<typeof brainChatStateSchema>;

export interface BrainChatStore {
  get(): Promise<BrainChatState | null>;
  /** Write `value` only while the store still holds `expected`. */
  claim(
    expected: BrainChatState | null,
    value: BrainChatState,
  ): Promise<boolean>;
  set(value: BrainChatState): Promise<void>;
}

/** How long a claim holds before the brain that made it counts as stopped. */
export const BRAIN_CHAT_CLAIM_MS = 60_000;

/** Marks the rooms the brain makes, to find one it had no time to list. */
const MARKER = "ai.rizom.brain_chat";

const joinedRoomsSchema = z.object({ joined_rooms: z.array(z.string()) });
const membersSchema = z.object({
  chunk: z.array(
    z.object({
      state_key: z.string(),
      content: z.object({ membership: z.string() }),
    }),
  ),
});
const createContentSchema = z.looseObject({
  [MARKER]: z.boolean().optional(),
});
const directRoomsSchema = z.record(z.string(), z.array(z.string()));
const createdRoomSchema = z.object({ room_id: z.string().min(1) });

/**
 * Open a person's direct chat with the brain's bot, once, from their own
 * account and the way a Matrix app does it: private, encrypted, the bot
 * invited, and listed among their direct chats. The bot joins direct invites
 * by itself. Someone who already has a room with only the bot keeps that one.
 *
 * "busy" means another brain process has this in hand, as during a deploy;
 * ask again after BRAIN_CHAT_CLAIM_MS in case that one stopped.
 */
export async function openBrainChat(input: {
  /** Requests on the person's account. */
  request: BotSession["request"];
  personUserId: string;
  botUserId: string;
  store: BrainChatStore;
  now: () => number;
}): Promise<"done" | "busy"> {
  const { request, personUserId, botUserId, store } = input;
  const held = await store.get();
  if (held?.status === "done") return "done";
  if (held && input.now() - held.since < BRAIN_CHAT_CLAIM_MS) return "busy";
  const claimed = await store.claim(held, {
    status: "opening",
    since: input.now(),
    claim: crypto.randomUUID(),
  });
  if (!claimed) return "busy";

  const existing = await roomWithBot(request, personUserId, botUserId);
  if (!existing) {
    const { room_id: roomId } = createdRoomSchema.parse(
      await request("POST", "/createRoom", {
        is_direct: true,
        invite: [botUserId],
        preset: "trusted_private_chat",
        creation_content: { [MARKER]: true },
        // Explicit, so a homeserver default cannot open or widen the room.
        initial_state: [
          {
            type: "m.room.encryption",
            state_key: "",
            content: { algorithm: "m.megolm.v1.aes-sha2" },
          },
          {
            type: "m.room.join_rules",
            state_key: "",
            content: { join_rule: "invite" },
          },
          {
            type: "m.room.history_visibility",
            state_key: "",
            content: { history_visibility: "shared" },
          },
        ],
      }),
    );
    await listAsDirect(request, personUserId, botUserId, roomId);
  } else if (await madeByBrain(request, existing)) {
    // Made before the brain stopped; it may not have been listed yet.
    await listAsDirect(request, personUserId, botUserId, existing);
  }
  await store.set({ status: "done" });
  return "done";
}

/** A room the person is in with the bot, invited or joined, and nobody else. */
async function roomWithBot(
  request: BotSession["request"],
  personUserId: string,
  botUserId: string,
): Promise<string | undefined> {
  const { joined_rooms: rooms } = joinedRoomsSchema.parse(
    await request("GET", "/joined_rooms"),
  );
  for (const roomId of rooms) {
    const { chunk } = membersSchema.parse(
      await request("GET", `/rooms/${encodeURIComponent(roomId)}/members`),
    );
    const present = chunk
      .filter(({ content }) => ["join", "invite"].includes(content.membership))
      .map((member) => member.state_key);
    if (
      present.length === 2 &&
      present.includes(personUserId) &&
      present.includes(botUserId)
    ) {
      return roomId;
    }
  }
  return undefined;
}

async function madeByBrain(
  request: BotSession["request"],
  roomId: string,
): Promise<boolean> {
  const content = createContentSchema.parse(
    await request(
      "GET",
      `/rooms/${encodeURIComponent(roomId)}/state/m.room.create/`,
    ),
  );
  return content[MARKER] === true;
}

/** Add a room to the person's direct chats, keeping the ones they have. */
async function listAsDirect(
  request: BotSession["request"],
  personUserId: string,
  botUserId: string,
  roomId: string,
): Promise<void> {
  const path = `/user/${encodeURIComponent(personUserId)}/account_data/m.direct`;
  const direct = directRoomsSchema.parse(
    (await request("GET", path, undefined, [404])) ?? {},
  );
  const rooms = direct[botUserId] ?? [];
  if (rooms.includes(roomId)) return;
  await request("PUT", path, { ...direct, [botUserId]: [...rooms, roomId] });
}
