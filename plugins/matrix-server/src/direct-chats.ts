import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

/** Which rooms an account's Matrix apps show as chats with whom. */
export const directRoomsSchema: z.ZodRecord<
  z.ZodString,
  z.ZodArray<z.ZodString>
> = z.record(z.string(), z.array(z.string()));

/** Add a room to the person's direct chats, keeping the ones they have. */
export async function listAsDirect(
  request: BotSession["request"],
  personUserId: string,
  otherUserId: string,
  roomId: string,
): Promise<void> {
  const path = `/user/${encodeURIComponent(personUserId)}/account_data/m.direct`;
  const direct = directRoomsSchema.parse(
    (await request("GET", path, undefined, [404])) ?? {},
  );
  const rooms = direct[otherUserId] ?? [];
  if (rooms.includes(roomId)) return;
  await request("PUT", path, { ...direct, [otherUserId]: [...rooms, roomId] });
}
