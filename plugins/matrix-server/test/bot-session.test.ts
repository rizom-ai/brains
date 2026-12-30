import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { BotSession } from "../src/bot-session";

const loginBody = z.object({ device_id: z.string() });

/**
 * A homeserver that keeps one session per device: a new login as the device
 * ends the session it had, as homeservers do.
 */
function fakeHomeserver(options: { alwaysEnded?: boolean } = {}): {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  logins: () => number;
  answered: string[];
  forget(): void;
} {
  const sessions = new Map<string, string>();
  const answered: string[] = [];
  let logins = 0;
  return {
    answered,
    logins: () => logins,
    forget: (): void => sessions.clear(),
    fetch: async (input, init): Promise<Response> => {
      const path = new URL(String(input)).pathname.replace(
        "/_matrix/client/v3",
        "",
      );
      // Every request takes a turn, so two at once do overlap.
      await Promise.resolve();
      if (path === "/login") {
        const { device_id: device } = loginBody.parse(
          JSON.parse(String(init?.body)),
        );
        logins += 1;
        sessions.set(device, `secret-token-${logins}`);
        return Response.json({ access_token: `secret-token-${logins}` });
      }
      const token = new Headers(init?.headers)
        .get("authorization")
        ?.replace("Bearer ", "");
      if (
        options.alwaysEnded ||
        ![...sessions.values()].includes(token ?? "")
      ) {
        return Response.json({ errcode: "M_UNKNOWN_TOKEN" }, { status: 401 });
      }
      if (init?.method === "DELETE" && !String(init.body).includes("auth")) {
        return Response.json({ session: "confirm" }, { status: 401 });
      }
      answered.push(`${init?.method ?? "GET"} ${path}`);
      return Response.json({ devices: [] });
    },
  };
}

function session(server: ReturnType<typeof fakeHomeserver>): BotSession {
  return new BotSession({
    homeserverUrl: "http://homeserver.internal:8008",
    botUserId: "@_brain:host.example",
    botPassword: "bot-password-0123456789",
    fetch: server.fetch,
  });
}

describe("the bot's session", () => {
  it("logs in again and makes the request again when its session was ended", async () => {
    const server = fakeHomeserver();
    const bot = session(server);
    await bot.request("GET", "/joined_rooms");
    server.forget();

    await bot.request("POST", "/rooms/!peer/kick", {});

    expect(server.answered).toEqual([
      "GET /joined_rooms",
      "POST /rooms/!peer/kick",
    ]);
    expect(server.logins()).toBe(2);
  });

  it("gives up after one new login, and names no token", async () => {
    const server = fakeHomeserver({ alwaysEnded: true });

    const failed = await session(server)
      .request("GET", "/joined_rooms")
      .then(String, String);

    expect(failed).toBe("Error: Matrix GET /joined_rooms failed: 401");
    expect(server.logins()).toBe(2);
  });

  it("logs in once for requests that start together", async () => {
    const server = fakeHomeserver();
    const bot = session(server);

    await Promise.all([
      bot.request("GET", "/joined_rooms"),
      bot.request("GET", "/devices"),
    ]);
    server.forget();
    await Promise.all([
      bot.request("GET", "/joined_rooms"),
      bot.request("GET", "/devices"),
    ]);

    expect(server.logins()).toBe(2);
    expect(server.answered).toHaveLength(4);
  });

  it("removes a device after its session was ended", async () => {
    const server = fakeHomeserver();
    const bot = session(server);
    await bot.request("GET", "/devices");
    server.forget();

    await bot.deleteDevice("brain-chat-1");

    expect(server.answered.at(-1)).toBe("DELETE /devices/brain-chat-1");
    expect(server.logins()).toBe(2);
  });

  it("logs in again after a login that failed", async () => {
    const server = fakeHomeserver();
    let down = true;
    const bot = new BotSession({
      homeserverUrl: "http://homeserver.internal:8008",
      botUserId: "@_brain:host.example",
      botPassword: "bot-password-0123456789",
      fetch: async (input, init): Promise<Response> => {
        if (down) throw new Error("ECONNREFUSED");
        return server.fetch(input, init);
      },
    });
    await expect(bot.request("GET", "/devices")).rejects.toThrow(
      "ECONNREFUSED",
    );
    down = false;

    await bot.request("GET", "/devices");

    expect(server.answered).toEqual(["GET /devices"]);
  });
});
