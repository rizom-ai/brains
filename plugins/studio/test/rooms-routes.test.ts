import { beforeEach, describe, expect, test } from "bun:test";
import {
  roomReadContract,
  roomSeenContract,
  roomSendContract,
  roomsListContract,
  roomWaitContract,
} from "@brains/contracts";
import { createMockShell } from "@brains/plugins/test";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { createEditorRoutes } from "../src/editor-routes";
import { studioContextOn } from "./studio-plugins";

const ROOM = "!team:brain";
const SEND_ID = "4f9c2d1e-8a3b-4c5d-9e6f-7a8b9c0d1e2f";

let shell: ReturnType<typeof createMockShell>;
let asked: unknown[];
beforeEach(() => {
  shell = createMockShell();
  asked = [];
});

function carries(channel: string, data: unknown): void {
  shell.getMessageBus().subscribe(channel, async (message) => {
    asked.push(message.payload);
    return { success: true, data };
  });
}

async function call(
  path: string,
  options: { body?: unknown; origin?: string; signedIn?: boolean } = {},
): Promise<{ status: number; body: unknown }> {
  const context = await studioContextOn(shell);
  const routes = createEditorRoutes({
    routePath: "/studio",
    getContext: () => context,
    getEntityDisplay: () => undefined,
    workspaceRegistry: new StudioWorkspaceRegistry(),
    resolveAuthPrincipal: async () =>
      options.signedIn === false
        ? undefined
        : {
            userId: "ada",
            personId: "person",
            displayName: "Ada",
            role: "trusted",
            status: "active",
            permissionLevel: "trusted",
            isAnchor: false,
          },
  });
  const method = options.body === undefined ? "GET" : "POST";
  const url = new URL(`https://example.com/studio/api/${path}`);
  const route = routes.find(
    (one) => one.path === url.pathname && one.method === method,
  );
  if (!route) throw new Error(`Missing ${method} ${path}`);
  const response = await route.handler(
    new Request(url, {
      method,
      headers: {
        "content-type": "application/json",
        origin: options.origin ?? "https://example.com",
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

const query = `room=${encodeURIComponent(ROOM)}`;

describe("rooms in Studio", () => {
  test("are none in a brain that carries none", async () => {
    expect(await call("rooms")).toEqual({ status: 200, body: { rooms: [] } });
  });

  test("are asked for as the person who is signed in", async () => {
    carries(roomsListContract.name, { rooms: [] });
    carries(roomReadContract.name, { messages: [], before: "older" });
    carries(roomWaitContract.name, { seen: "2" });
    carries(roomSendContract.name, { messageId: "$1" });
    carries(roomSeenContract.name, { marked: true });
    const message = {
      roomId: ROOM,
      sendId: SEND_ID,
      text: "hi",
      mentions: ["@bob:brain"],
      replyTo: "$0",
    };
    await call("rooms");
    expect((await call(`room-messages?${query}&before=x`)).body).toEqual({
      messages: [],
      before: "older",
    });
    expect((await call(`room-news?${query}&seen=1`)).body).toEqual({
      seen: "2",
    });
    // Naming someone else changes nothing.
    expect(
      (await call("room-messages", { body: { ...message, userId: "bob" } }))
        .body,
    ).toEqual({ messageId: "$1" });
    await call("room-seen", { body: { roomId: ROOM, messageId: "$1" } });
    expect(asked).toEqual([
      { userId: "ada" },
      { userId: "ada", roomId: ROOM, before: "x" },
      { userId: "ada", roomId: ROOM, seen: "1" },
      { ...message, userId: "ada" },
      { userId: "ada", roomId: ROOM, messageId: "$1" },
    ]);
  });

  test("take a message from Studio's own page only, and not an empty one", async () => {
    carries(roomSendContract.name, { messageId: "$1" });
    const message = { roomId: ROOM, sendId: SEND_ID, text: "hi" };
    const other = { body: message, origin: "https://evil.example" };
    expect((await call("room-messages", other)).status).toBe(403);
    const empty = { body: { ...message, text: "  " } };
    expect((await call("room-messages", empty)).status).toBe(400);
    expect((await call("rooms", { signedIn: false })).status).toBe(401);
    expect(asked).toEqual([]);
  });

  test("say so when the room cannot be reached, and not why", async () => {
    shell.getMessageBus().subscribe(roomReadContract.name, async () => ({
      success: false,
      error: "secret detail",
    }));
    const { status, body } = await call(`room-messages?${query}`);
    expect(status).toBe(503);
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});
