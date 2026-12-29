import { z } from "@brains/utils/zod";
import type { BotSession } from "./bot-session";

const joinedRoomsSchema = z.object({ joined_rooms: z.array(z.string()) });
const joinedMembersSchema = z.object({
  joined: z.record(z.string(), z.unknown()),
});

/**
 * Invite a person's newly linked Matrix account into every room the bot
 * shares with one of their other accounts, so the new account picks up
 * where they are. A room holding only the bot and the person is their
 * direct room with the brain, which the new account opens for itself.
 * Returns the rooms it invited the account to.
 */
export async function inviteToSharedRooms(input: {
  bot: Pick<BotSession, "request">;
  botUserId: string;
  /** The person's Matrix accounts other than the new one. */
  personAccounts: readonly string[];
  newAccount: string;
}): Promise<string[]> {
  const { joined_rooms: rooms } = joinedRoomsSchema.parse(
    await input.bot.request("GET", "/joined_rooms"),
  );
  const invited: string[] = [];
  for (const roomId of rooms) {
    const room = encodeURIComponent(roomId);
    const members = Object.keys(
      joinedMembersSchema.parse(
        await input.bot.request("GET", `/rooms/${room}/joined_members`),
      ).joined,
    );
    const others = members.filter((member) => member !== input.botUserId);
    const theirs = others.some((member) =>
      input.personAccounts.includes(member),
    );
    const direct = others.every((member) =>
      input.personAccounts.includes(member),
    );
    if (!theirs || direct || members.includes(input.newAccount)) continue;
    await input.bot.request("POST", `/rooms/${room}/invite`, {
      user_id: input.newAccount,
    });
    invited.push(roomId);
  }
  return invited;
}
