import { inboxChangedChannel, type AuthPrincipal } from "@brains/contracts";
import {
  entityCreatedChannel,
  entityUpdatedChannel,
} from "@brains/sdk/internal/service-runtime";
import type {
  IRuntimeStateStore,
  Sealer,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { generateVAPIDKeys } from "web-push";
import { jsonResponse } from "./editor-response";
import {
  deliverPush,
  pushSubscriptionSchema,
  type PushKind,
} from "./push-delivery";

const pushRequest = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("status"),
    endpoint: z.string().max(2048).nullable(),
  }),
  z.strictObject({
    action: z.literal("enable"),
    subscription: pushSubscriptionSchema,
  }),
  z.strictObject({ action: z.literal("disable") }),
]);

const deviceSchema = z.strictObject({
  id: z.string(),
  userId: z.string(),
  deviceId: z.string(),
  subscription: pushSubscriptionSchema,
  inbox: z.boolean(),
  approvals: z.boolean(),
  since: z.number(),
  cursors: z.record(z.string(), z.number()),
});
type Device = z.output<typeof deviceSchema>;
const devicesSchema = z.array(deviceSchema).max(256);
const keySchema = z.strictObject({
  publicKey: z.string(),
  privateKey: z.string(),
});

type Store = Pick<
  IRuntimeStateStore<string>,
  "get" | "setIfNotExists" | "compareAndSet"
>;
type Runtime = Pick<ServiceRuntime, "auth" | "hasPlugin" | "inbox" | "logger">;

/** One encrypted registration per opted-in browser. A scan must never restore
 * a subscription that another tab disabled or replaced while delivery ran. */
export class StudioPush {
  private scanning = false;
  private readonly pending = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private subscribed = true;

  private readonly runtime: Runtime;
  private readonly store: Store;
  private readonly sealer: Sealer;
  private readonly deliver: typeof deliverPush;

  constructor(
    runtime: Runtime,
    store: Store,
    sealer: Sealer,
    deliver: typeof deliverPush = deliverPush,
  ) {
    this.runtime = runtime;
    this.store = store;
    this.sealer = sealer;
    this.deliver = deliver;
  }

  /** Register only on the serving process. A one-time catch-up covers writes
   * while Studio was stopped. After that only affected projections are read. */
  listen(runtime: Pick<ServiceRuntime, "listen" | "ready">): void {
    const watched = new Map<string, string[]>();
    const changed = async ({
      payload,
    }: {
      payload: { entityType: string };
    }): Promise<void> => {
      for (const id of watched.get(payload.entityType) ?? []) this.schedule(id);
    };
    runtime.listen(entityCreatedChannel, changed, { mode: "observe" });
    runtime.listen(entityUpdatedChannel, changed, { mode: "observe" });
    runtime.listen(
      inboxChangedChannel,
      async ({ payload }) => this.schedule(payload.sourceId),
      { mode: "observe" },
    );
    runtime.ready(() => {
      if (!this.runtime.hasPlugin("unified-inbox")) return;
      for (const {
        sourceId,
        watchedEntityType,
      } of this.runtime.inbox.listSources()) {
        if (watchedEntityType)
          watched.set(watchedEntityType, [
            ...(watched.get(watchedEntityType) ?? []),
            sourceId,
          ]);
        this.schedule(sourceId);
      }
    });
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.pending.clear();
  }

  private schedule(id: string): void {
    if (this.stopped || !this.subscribed) return;
    this.pending.add(id);
    if (this.timer || this.scanning) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const ids = new Set(this.pending);
      this.pending.clear();
      void this.scan(ids).catch(() =>
        this.runtime.logger.warn("Studio notifications unavailable"),
      );
    }, 500);
    this.timer.unref();
  }

  private async keys(): Promise<z.output<typeof keySchema>> {
    const stored = await this.store.get("vapid");
    if (stored)
      return keySchema.parse(JSON.parse(this.sealer.open(stored, "vapid")));
    const keys = generateVAPIDKeys();
    if (
      await this.store.setIfNotExists(
        "vapid",
        this.sealer.seal(JSON.stringify(keys), "vapid"),
      )
    )
      return keys;
    return this.keys();
  }

  private async read(): Promise<{ stored: string | null; devices: Device[] }> {
    const stored = await this.store.get("browsers");
    const devices =
      stored === null
        ? []
        : devicesSchema.parse(JSON.parse(this.sealer.open(stored, "browsers")));
    return { stored, devices };
  }

  private async update(change: (devices: Device[]) => Device[]): Promise<void> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { stored, devices } = await this.read();
      const next = devicesSchema.parse(change(devices));
      const sealed = this.sealer.seal(JSON.stringify(next), "browsers");
      if (
        stored === null
          ? await this.store.setIfNotExists("browsers", sealed)
          : await this.store.compareAndSet("browsers", stored, sealed)
      ) {
        this.subscribed = next.some((device) => device.inbox);
        return;
      }
    }
    throw new Error("Studio notifications changed concurrently");
  }

  async handle(request: Request, principal: AuthPrincipal): Promise<Response> {
    const input = pushRequest.safeParse(
      await request.json().catch(() => undefined),
    );
    if (!input.success)
      return jsonResponse({ error: "Invalid notification request" }, 400);
    const { userId, permissionLevel } = principal;
    const auth = this.runtime.auth();
    if (!auth || principal.status !== "active" || permissionLevel === "public")
      return jsonResponse({ error: "Session required" }, 403);
    const data = input.data;
    const inbox =
      permissionLevel === "admin" && this.runtime.hasPlugin("unified-inbox");
    const approvals = this.runtime.hasPlugin("web-chat");
    if (data.action !== "disable" && !inbox && !approvals)
      return jsonResponse({ available: false });
    const binding = await auth.notificationDevice(request, userId, data.action);
    if (!binding) return jsonResponse({ error: "Session required" }, 403);
    const respond = (enabled: boolean): Response => {
      const response = jsonResponse({ enabled });
      if (binding.cookie) response.headers.append("Set-Cookie", binding.cookie);
      return response;
    };
    const current = (device: Device): boolean =>
      device.deviceId === binding.deviceId && device.userId === userId;
    if (data.action === "disable") {
      await this.update((devices) =>
        devices.filter((device) => !current(device)),
      );
      return respond(false);
    }
    const { publicKey } = await this.keys();
    if (data.action === "status") {
      const { devices } = await this.read();
      const enabled = devices.some(
        (device) =>
          current(device) && device.subscription.endpoint === data.endpoint,
      );
      return jsonResponse({
        available: true,
        publicKey,
        enabled,
        inbox,
        approvals,
      });
    }
    if (!binding.deviceId)
      return jsonResponse({ error: "Device unavailable" }, 403);
    const registration: Device = {
      id: crypto.randomUUID(),
      userId,
      deviceId: binding.deviceId,
      subscription: data.subscription,
      since: Date.now(),
      inbox,
      approvals,
      cursors: {},
    };
    await this.update((devices) => [
      ...devices.filter(
        (device) =>
          !current(device) &&
          device.subscription.endpoint !== data.subscription.endpoint,
      ),
      registration,
    ]);
    return respond(true);
  }

  private async remove(device: Device): Promise<void> {
    await this.update((devices) =>
      devices.filter((entry) => entry.id !== device.id),
    );
  }

  private async active(device: Device): Promise<boolean> {
    const auth = this.runtime.auth();
    if (!auth) return false;
    const principal = await auth.resolveNotificationOwner(
      device.userId,
      device.deviceId,
    );
    if (
      principal?.status !== "active" ||
      principal.userId !== device.userId ||
      principal.permissionLevel === "public" ||
      (device.inbox && principal.permissionLevel !== "admin")
    ) {
      await this.remove(device);
      return false;
    }
    return true;
  }

  private async send(device: Device, kind: PushKind): Promise<boolean> {
    const auth = this.runtime.auth();
    if (!auth || !(await this.active(device))) return false;
    const keys = await this.keys();
    if (!(await this.read()).devices.some((entry) => entry.id === device.id))
      return false;
    if (this.stopped) return false;
    const result = await this.deliver(device.subscription, kind, {
      ...keys,
      subject: auth.getIssuer(),
    });
    if (result === "expired") await this.remove(device);
    return result === "accepted";
  }

  async approval(userId: string): Promise<void> {
    const { devices } = await this.read();
    for (const device of devices) {
      if (!device.approvals || device.userId !== userId) continue;
      try {
        await this.send(device, "approval");
      } catch {
        // Provider errors can contain a private endpoint. Never log them.
        this.runtime.logger.warn("Studio approval notification unavailable");
      }
    }
  }

  /** Inbox sources are live projections. Read each once, coalesce a batch
   * and advance only successful sources after the push service accepts it. */
  async scan(ids?: ReadonlySet<string>): Promise<void> {
    if (this.stopped || this.scanning) return;
    this.scanning = true;
    try {
      const { devices } = await this.read();
      this.subscribed = devices.some((device) => device.inbox);
      const admins: Device[] = [];
      for (const device of devices) {
        if (device.inbox && (await this.active(device))) admins.push(device);
      }
      if (!admins.length || !this.runtime.hasPlugin("unified-inbox")) return;
      const latest = new Map<string, number>();
      const now = Date.now();
      await Promise.all(
        this.runtime.inbox.listSources().map(async (source) => {
          if (ids && !ids.has(source.sourceId)) return;
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            const deadline = new Promise<never>((_, reject) => {
              timer = setTimeout(
                () => reject(new Error("Inbox source timed out")),
                10_000,
              );
            });
            for (const item of await Promise.race([source.list(), deadline])) {
              const time = Date.parse(item.receivedAt);
              if (time <= now && time > (latest.get(source.sourceId) ?? 0))
                latest.set(source.sourceId, time);
            }
          } catch {
            // A failing source keeps its cursor and cannot suppress other sources.
            this.runtime.logger.warn("Studio notification source unavailable");
          } finally {
            clearTimeout(timer);
          }
        }),
      );
      for (const device of admins) {
        const updates = [...latest].filter(
          ([id, time]) => time > (device.cursors[id] ?? device.since),
        );
        if (!updates.length) continue;
        try {
          if (await this.send(device, "inbox")) {
            const cursors = {
              ...device.cursors,
              ...Object.fromEntries(updates),
            };
            await this.update((entries) =>
              entries.map((entry) =>
                entry.id === device.id ? { ...entry, cursors } : entry,
              ),
            );
          }
        } catch {
          // A failed delivery is retried on the next scan, without logging endpoints.
          this.runtime.logger.warn("Studio Inbox notification unavailable");
        }
      }
    } finally {
      this.scanning = false;
      // A write during source reads or delivery needs its own batch.
      const next = this.pending.values().next();
      if (!next.done) this.schedule(next.value);
    }
  }
}
