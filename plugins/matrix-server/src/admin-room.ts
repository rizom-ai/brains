import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

const foundRoomSchema = z.object({ room_id: z.string().min(1) });
const joinedRoomsSchema = z.object({ joined_rooms: z.array(z.string()) });

/**
 * Take the bot out of its homeserver's admin room, and say whether it was in
 * there. A homeserver configured before `grant_admin_to_first_user` was off
 * made the bot its admin, as the first account: Tuwunel runs what an admin
 * says there after `!admin`, and writes each registration and report there,
 * which the bot would answer as it answers a person who talks to it alone.
 *
 * Tuwunel refuses to let the last admin leave, so the room first loses the
 * `#admins` name that makes it the admin room. Nobody is an admin from then
 * on, no commands run and nothing is written there, also if the leave itself
 * does not come through. Nobody else can give a room that name.
 */
export async function leaveAdminRoom(
  bot: Pick<BotSession, "request">,
  serverName: string,
): Promise<boolean> {
  const name = `/directory/room/${encodeURIComponent(`#admins:${serverName}`)}`;
  const found = await bot.request("GET", name, undefined, [404]);
  if (!found) return false;
  const { room_id: roomId } = foundRoomSchema.parse(found);
  const { joined_rooms: rooms } = joinedRoomsSchema.parse(
    await bot.request("GET", "/joined_rooms"),
  );
  if (!rooms.includes(roomId)) return false;
  await bot.request("DELETE", name);
  await bot.request("POST", `/rooms/${encodeURIComponent(roomId)}/leave`, {});
  return true;
}
