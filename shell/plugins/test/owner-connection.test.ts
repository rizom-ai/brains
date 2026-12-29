import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  connectionViewSchema,
  type ConnectionDetails,
  type ConnectionStatus,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { AuthPrincipal } from "@brains/contracts";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { z } from "@brains/utils/zod";
import { OwnerConnection } from "../src/internal/owner-connection";
import { ownerSettingsFor } from "../src/internal/owner-setting";
import { createSealing } from "../src/internal/sealing";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";

const accountSchema = z.strictObject({
  room: z.string(),
  by: z.string().optional(),
});
type Account = z.output<typeof accountSchema>;

const auth = createMockAuthBackend({
  resolveSession: async () => ({
    userId: "ada",
    personId: "person-ada",
    displayName: "Ada",
    role: "admin",
    status: "active",
    permissionLevel: "admin",
    isAnchor: true,
  }),
});

/** A listener that fails to start for the rooms in `unreachable`. */
class Listener {
  readonly unreachable = new Set<string>();
  room: string | undefined;
  apply = async (value: Account | null): Promise<void> => {
    this.room = undefined;
    if (value && this.unreachable.has(value.room)) {
      throw new Error("Unreachable");
    }
    this.room = value?.room;
  };
  running = (): boolean => this.room !== undefined;
}

describe("a connection an Admin manages in Studio", () => {
  let dir: string;
  let state: RuntimeStateService;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "owner-connection-"));
    const url = `file:${join(dir, "runtime.db")}`;
    await migrateRuntimeState({ url });
    state = RuntimeStateService.createFresh({ url });
  });
  afterEach(async () => {
    state.close();
    await rm(dir, { recursive: true, force: true });
  });

  function connect(options: {
    listener?: Listener;
    blocked?: (value: Account) => string | undefined;
    refuses?: (
      actor: AuthPrincipal,
      value: Account | null,
    ) => Promise<string | undefined>;
    status?: (value: Account) => Promise<ConnectionStatus>;
  }): {
    connection: OwnerConnection<Account, Account>;
    read(): Promise<ConnectionView>;
    change(body: unknown): Promise<Response>;
  } {
    const connection = new OwnerConnection<Account, Account>(
      {
        ownerSetting: ownerSettingsFor(state, createSealing("k".repeat(32))),
        auth: (): typeof auth => auth,
      },
      {
        surface: {
          kind: "connection",
          id: "rooms",
          title: "Rooms",
          group: "Chat",
          description: "Listen to a room.",
          guidance: "Name the room.",
          limit: 1,
          fields: [{ kind: "text", key: "room", label: "Room" }],
        },
        delegated: true,
        schema: accountSchema,
        input: accountSchema,
        prepare: async (input): Promise<Account> => input,
        describe: (value): ConnectionDetails => ({
          identity: value.room,
          values: { room: value.room },
        }),
        ...(options.listener ? { listener: options.listener } : {}),
        ...(options.blocked ? { blocked: options.blocked } : {}),
        ...(options.refuses
          ? {
              refuses: options.refuses,
              approved: (value, actor): Account => ({
                ...value,
                by: actor.userId,
              }),
            }
          : {}),
        ...(options.status ? { status: options.status } : {}),
      },
    );
    const request = async (
      method: string,
      body?: unknown,
    ): Promise<Response> => {
      const route = connection.routes().find((r) => r.method === method);
      if (!route) throw new Error(`No ${method} route`);
      return route.handler(
        new Request(`https://brain.example${route.path}`, {
          method,
          headers: {
            origin: "https://brain.example",
            "content-type": "application/json",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        { remoteAddress: "127.0.0.1" },
      );
    };
    return {
      connection,
      read: async () =>
        connectionViewSchema.parse(await (await request("GET")).json()),
      change: (body) => request("POST", body),
    };
  }

  const save = (revision: number, room: string): Record<string, unknown> => ({
    action: "save",
    revision,
    input: { room },
    ...(revision > 0 ? { instanceId: "primary" } : {}),
  });
  const act = (action: string, revision: number): Record<string, unknown> => ({
    action,
    revision,
    instanceId: "primary",
  });

  it("keeps who approved the account, and lets nobody else approve one", async () => {
    let reason: string | undefined = "Only Ada can connect a room.";
    const { connection, read, change } = connect({
      refuses: async (actor, value) =>
        actor.userId === "ada" && value?.room !== "attic" ? reason : undefined,
    });
    // Nothing to stop, so there is no form either.
    expect(await read()).toMatchObject({
      management: "operator",
      prerequisite: reason,
    });
    const refused = await change(save(0, "kitchen"));
    expect(refused.status).toBe(422);
    expect(await refused.json()).toEqual({ reason });

    reason = undefined;
    expect((await change(save(0, "kitchen"))).ok).toBe(true);
    expect(await connection.active()).toEqual({ room: "kitchen", by: "ada" });

    reason = "Only Ada can connect a room.";
    expect(await read()).toMatchObject({
      management: "owner",
      prerequisite: reason,
    });
    expect((await change(save(1, "hall"))).status).toBe(422);
    // They may still stop it, not start it again.
    expect((await change(act("pause", 1))).ok).toBe(true);
    expect((await change(act("resume", 2))).status).toBe(422);
    expect((await read()).instances[0]?.state).toBe("paused");
    expect((await change(act("disconnect", 2))).ok).toBe(true);
    expect((await read()).instances).toEqual([]);
  });

  it("shows an account that was paused while its status was asked", async () => {
    const store = ownerSettingsFor(state, createSealing("k".repeat(32)))(
      "connection.rooms",
      z.strictObject({ config: accountSchema, paused: z.boolean() }),
    );
    const { change } = connect({
      status: async (config) => {
        await store?.replace(1, "broker", { config, paused: true });
        return { text: "Paused, approval required.", ok: false };
      },
    });
    const saved = await change(save(0, "kitchen"));
    expect(await saved.json()).toMatchObject({
      revision: 2,
      instances: [{ state: "paused" }],
    });
  });

  it("goes from saved to paused, resumed and disconnected", async () => {
    const { connection, read, change } = connect({});
    const states = async (): Promise<string[]> =>
      (await read()).instances.map((instance) => instance.state);

    expect(await states()).toEqual([]);
    expect((await change(act("pause", 0))).status).toBe(409);
    expect((await change(save(0, "one"))).status).toBe(200);
    expect(await states()).toEqual(["saved"]);
    expect((await change(act("pause", 1))).status).toBe(200);
    expect(await states()).toEqual(["paused"]);
    expect(await connection.active()).toBeNull();

    // Editing a paused connection leaves it paused.
    expect((await change(save(2, "two"))).status).toBe(200);
    expect(await states()).toEqual(["paused"]);
    expect((await change(act("resume", 3))).status).toBe(200);
    expect(await states()).toEqual(["saved"]);
    expect(await connection.active()).toEqual({ room: "two" });
    expect((await change(act("disconnect", 4))).status).toBe(200);
    expect(await states()).toEqual([]);
  });

  it("lets an account outside the policy only be forgotten", async () => {
    const allowed = new Set(["one"]);
    const { read, change } = connect({
      blocked: ({ room }) =>
        allowed.has(room) ? undefined : "Another account is allowed here",
    });
    await change(save(0, "one"));
    allowed.clear();

    expect((await read()).instances[0]?.state).toBe("blocked");
    expect((await change(act("pause", 1))).status).toBe(403);
    expect((await change(save(1, "two"))).status).toBe(403);
    expect((await change(act("disconnect", 1))).status).toBe(200);
  });

  it("goes back to the listener it had when the new one cannot start", async () => {
    const listener = new Listener();
    const { connection, read, change } = connect({ listener });
    await connection.start();
    await change(save(0, "one"));
    listener.unreachable.add("two");

    expect((await change(save(1, "two"))).status).toBe(503);

    expect(listener.room).toBe("one");
    expect(connection.ready()).toBe(true);
    expect((await read()).instances[0]).toMatchObject({
      identity: "one",
      state: "started",
    });
  });

  it("says so when neither the new listener nor the one before it starts", async () => {
    const listener = new Listener();
    const { connection, read, change } = connect({ listener });
    let left = 0;
    connection.onLeftStopped(() => {
      left += 1;
    });
    await connection.start();
    await change(save(0, "one"));
    listener.unreachable.add("one").add("two");

    expect((await change(save(1, "two"))).status).toBe(503);

    expect(left).toBe(1);
    expect(connection.ready()).toBe(false);
    expect((await read()).instances[0]).toMatchObject({
      identity: "one",
      state: "stopped",
    });

    // What it keeps can be started again once the room is reachable.
    listener.unreachable.clear();
    await connection.stop();
    await connection.start();
    expect(listener.room).toBe("one");
    expect((await read()).instances[0]?.state).toBe("started");
  });
});
