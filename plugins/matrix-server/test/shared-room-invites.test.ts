import { describe, expect, it } from "bun:test";
import { BotSession } from "../src/bot-session";
import { inviteToSharedRooms } from "../src/shared-room-invites";

const BOT = "@_brain:brain.example.com";

/** A homeserver holding the bot's rooms and who has joined each. */
function homeserver(rooms: Record<string, string[]>): {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  invites: { roomId: string; userId: string }[];
} {
  const invites: { roomId: string; userId: string }[] = [];
  const fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(String(input));
    const path = decodeURIComponent(url.pathname).replace(
      "/_matrix/client/v3",
      "",
    );
    if (path === "/login") return Response.json({ access_token: "bot-token" });
    if (path === "/joined_rooms") {
      return Response.json({ joined_rooms: Object.keys(rooms) });
    }
    const members = /^\/rooms\/([^/]+)\/joined_members$/.exec(path)?.[1];
    if (members) {
      return Response.json({
        joined: Object.fromEntries(
          (rooms[members] ?? []).map((userId) => [userId, {}]),
        ),
      });
    }
    const invite = /^\/rooms\/([^/]+)\/invite$/.exec(path)?.[1];
    if (invite && init?.method === "POST") {
      const body: unknown = JSON.parse(String(init.body));
      const userId =
        typeof body === "object" && body !== null && "user_id" in body
          ? String(body.user_id)
          : "";
      invites.push({ roomId: invite, userId });
      return Response.json({});
    }
    return new Response("not found", { status: 404 });
  };
  return { fetch, invites };
}

function session(fetch: ReturnType<typeof homeserver>["fetch"]): BotSession {
  return new BotSession({
    homeserverUrl: "http://homeserver:6167",
    botUserId: BOT,
    botPassword: "secret",
    fetch,
  });
}

describe("inviteToSharedRooms", () => {
  it("invites the new account into rooms the person shares with the bot, not into their direct room or others' rooms", async () => {
    const server = homeserver({
      "!team": [BOT, "@ada:brain.example.com", "@cleo:brain.example.com"],
      "!direct": [BOT, "@ada:brain.example.com"],
      "!other": [BOT, "@bob:brain.example.com", "@cleo:brain.example.com"],
    });

    const invited = await inviteToSharedRooms({
      bot: session(server.fetch),
      botUserId: BOT,
      personAccounts: ["@ada:brain.example.com"],
      newAccount: "@ada:other.org",
    });

    expect(server.invites).toEqual([
      { roomId: "!team", userId: "@ada:other.org" },
    ]);
    expect(invited).toEqual(["!team"]);
  });

  it("skips rooms the new account is already in", async () => {
    const server = homeserver({
      "!team": [
        BOT,
        "@ada:brain.example.com",
        "@ada:other.org",
        "@cleo:brain.example.com",
      ],
    });

    await inviteToSharedRooms({
      bot: session(server.fetch),
      botUserId: BOT,
      personAccounts: ["@ada:brain.example.com"],
      newAccount: "@ada:other.org",
    });

    expect(server.invites).toEqual([]);
  });
});
