import { describe, expect, it } from "bun:test";
import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { matrixBotCredentialsContract } from "@brains/contracts";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMatrixServerPackage } from "../src";
import type { KeysDevice } from "../src/bot-keys";
import packageJson from "../package.json";

const SERVER = "brain.example.com";
const BOT = `@_brain:${SERVER}`;
const SERVER_USER = `@conduit:${SERVER}`;
const ADMINS = `#admins:${SERVER}`;
const ADMIN_ROOM = `!admins:${SERVER}`;
const OTHER_ROOM = `!team:${SERVER}`;

const keysDevice: KeysDevice = {
  stop: () => undefined,
  crossSign: async () => undefined,
};

const notFound = (): Response =>
  Response.json({ errcode: "M_NOT_FOUND" }, { status: 404 });

/**
 * A homeserver with Tuwunel's rules for its admin room, as tried on 2.0.0:
 * whoever is in the room that `#admins` names is a server admin, only an
 * admin may take that name away, and the last admin may not leave the room
 * while it has the name.
 */
function tuwunel(options: { adminRoom?: string[]; failedChanges?: number }): {
  fetch: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>;
  botIsAdmin: () => boolean;
  botRooms: () => string[];
  hasAdminRoom: () => boolean;
  changes: string[];
} {
  const rooms: Record<string, Set<string>> = {
    [OTHER_ROOM]: new Set([BOT]),
    ...(options.adminRoom ? { [ADMIN_ROOM]: new Set(options.adminRoom) } : {}),
  };
  let isNamed = options.adminRoom !== undefined;
  let failedChanges = options.failedChanges ?? 0;
  const changes: string[] = [];
  const botIsAdmin = (): boolean =>
    isNamed && (rooms[ADMIN_ROOM]?.has(BOT) ?? false);
  const botRooms = (): string[] =>
    Object.keys(rooms).filter((id) => rooms[id]?.has(BOT));
  return {
    botIsAdmin,
    botRooms,
    hasAdminRoom: () => isNamed,
    changes,
    fetch: async (input, init): Promise<Response> => {
      const path = decodeURIComponent(
        new URL(String(input)).pathname.replace("/_matrix/client/v3", ""),
      );
      const method = init?.method ?? "GET";
      if (path === "/joined_rooms")
        return Response.json({ joined_rooms: botRooms() });
      if (path === `/directory/room/${ADMINS}`) {
        if (!isNamed) return notFound();
        if (method === "GET") return Response.json({ room_id: ADMIN_ROOM });
        if (!botIsAdmin())
          return Response.json({ errcode: "M_FORBIDDEN" }, { status: 403 });
        if (failedChanges > 0) {
          failedChanges -= 1;
          return new Response("Bad gateway", { status: 502 });
        }
        changes.push(`${method} ${path}`);
        isNamed = false;
        return Response.json({});
      }
      const left = /^\/rooms\/(.+)\/leave$/.exec(path)?.[1];
      if (left) {
        const isLastAdmin =
          botIsAdmin() &&
          [...(rooms[left] ?? [])].every(
            (id) => id === BOT || id === SERVER_USER,
          );
        if (left === ADMIN_ROOM && isLastAdmin)
          return Response.json(
            {
              errcode: "M_FORBIDDEN",
              error: "Last admin cannot leave the admins room.",
            },
            { status: 403 },
          );
        changes.push(`${method} ${path}`);
        rooms[left]?.delete(BOT);
        return Response.json({});
      }
      return Response.json({
        user_id: BOT,
        access_token: "t",
        device_id: "brain-keys-1",
      });
    },
  };
}

/** A brain beside the homeserver, and what its chat is answered. */
async function brainBeside(
  homeserver: ReturnType<typeof tuwunel>,
  options: { encryptionKey?: string } = {
    encryptionKey: "a deployment secret of at least thirty-two chars",
  },
): Promise<{ chatMayStart: () => Promise<boolean> }> {
  const shell = createMockShell(options);
  const plugins = instantiatePluginPackageDefinition(
    createMatrixServerPackage({
      botRetryDelayMs: 20,
      fetch: homeserver.fetch,
      setUpBotKeys: async () => ({
        outcome: { status: "elsewhere" },
        device: keysDevice,
      }),
    }),
    {
      homeserverUrl: "http://homeserver.internal:8008",
      serverName: SERVER,
      dataDir: await mkdtemp(join(tmpdir(), "brains-matrix-admin-")),
    },
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "matrix-server" },
  );
  await registerAll(shell, plugins);
  await Promise.all(
    plugins.map((plugin) => plugin.ready?.() ?? Promise.resolve()),
  );
  return {
    chatMayStart: async (): Promise<boolean> =>
      JSON.stringify(
        await shell.getMessageBus().send({
          type: matrixBotCredentialsContract.name,
          payload: { purpose: "chat" },
          sender: "chat",
        }),
      ).includes('"success":true'),
  };
}

/** What the homeserver says of the bot at the moment its chat may start. */
async function atChatStart(
  homeserver: ReturnType<typeof tuwunel>,
  chatMayStart: () => Promise<boolean>,
): Promise<{ isAdmin: boolean; rooms: string[] } | undefined> {
  for (const _ of Array.from({ length: 50 })) {
    if (await chatMayStart()) {
      return { isAdmin: homeserver.botIsAdmin(), rooms: homeserver.botRooms() };
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return undefined;
}

describe("a homeserver that made the bot its admin", () => {
  it("has it out of the admin room before the chat starts", async () => {
    const homeserver = tuwunel({ adminRoom: [SERVER_USER, BOT] });
    const { chatMayStart } = await brainBeside(homeserver);

    expect(await atChatStart(homeserver, chatMayStart)).toEqual({
      isAdmin: false,
      rooms: [OTHER_ROOM],
    });
    // The name goes first: until it is gone the bot may not leave, and an
    // admin room with nobody in it makes an admin of whoever registers next.
    expect(homeserver.changes).toEqual([
      `DELETE /directory/room/${ADMINS}`,
      `POST /rooms/${ADMIN_ROOM}/leave`,
    ]);
  });

  it("keeps the chat waiting while that fails, also without an encryption key", async () => {
    const homeserver = tuwunel({
      adminRoom: [SERVER_USER, BOT],
      failedChanges: 1,
    });
    const { chatMayStart } = await brainBeside(homeserver, {});

    expect(await chatMayStart()).toBe(false);
    expect(await atChatStart(homeserver, chatMayStart)).toEqual({
      isAdmin: false,
      rooms: [OTHER_ROOM],
    });
  });

  it("leaves no admin behind when somebody else was made one", async () => {
    const homeserver = tuwunel({
      adminRoom: [SERVER_USER, BOT, `@mallory:${SERVER}`],
    });
    const { chatMayStart } = await brainBeside(homeserver);

    expect((await atChatStart(homeserver, chatMayStart))?.rooms).toEqual([
      OTHER_ROOM,
    ]);
    expect(homeserver.hasAdminRoom()).toBe(false);
  });
});

describe("a homeserver whose admin room the bot is not in", () => {
  it("is left as it is", async () => {
    const homeserver = tuwunel({ adminRoom: [SERVER_USER] });
    const { chatMayStart } = await brainBeside(homeserver);

    expect((await atChatStart(homeserver, chatMayStart))?.rooms).toEqual([
      OTHER_ROOM,
    ]);
    expect(homeserver.changes).toEqual([]);
    expect(homeserver.hasAdminRoom()).toBe(true);
  });

  it("may have no admin room at all", async () => {
    const homeserver = tuwunel({});
    const { chatMayStart } = await brainBeside(homeserver);

    expect((await atChatStart(homeserver, chatMayStart))?.rooms).toEqual([
      OTHER_ROOM,
    ]);
    expect(homeserver.changes).toEqual([]);
  });
});
