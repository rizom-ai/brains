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
  type PushResult,
} from "./push-delivery";

/** Delay before retry number `failures`, or undefined to wait for the next
 * Inbox change. Roughly 1 s, 4 s, 16 s … capped at 5 minutes, 8 attempts. */
export type RetryDelay = (failures: number) => number | undefined;
const defaultRetryDelay: RetryDelay = (failures) =>
  failures > 8 ? undefined : Math.min(1000 * 4 ** (failures - 1), 300_000);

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
  z.strictObject({
    action: z.literal("test"),
    endpoint: z.string().min(1).max(2048),
  }),
]);

const inboxWindowMs = 10 * 60_000;
/** A refusal other than 404 or 410 may be the request's fault (Apple answers
 * a bad VAPID token with 403), so a browser is dropped only once its push
 * service has refused this many deliveries in a row over at least a day. */
const refusalsBeforeRemoval = 5;
const refusalSpanMs = 24 * 60 * 60_000;
const recentLimit = 128;
const deviceSchema = z.strictObject({
  id: z.string(),
  userId: z.string(),
  deviceId: z.string(),
  subscription: pushSubscriptionSchema,
  inbox: z.boolean(),
  approvals: z.boolean(),
  since: z.number(),
  cursors: z.record(z.string(), z.number()),
  inboxSentAt: z.number().optional(),
  recent: z
    .array(z.tuple([z.string(), z.string()]))
    .max(recentLimit)
    .optional(),
});
type Device = z.output<typeof deviceSchema>;

type Projections = Map<string, Map<string, number>>;

/** Some sources use the last edit as receivedAt. Remember recently notified
 * items while they remain open, not their titles or the whole Inbox. Missing
 * projections (failed or not scanned) say nothing about resolution. */
function inboxBatch(
  device: Device,
  sources: Projections,
):
  | {
      changed: Set<string>;
      fresh: boolean;
      cursors: Device["cursors"];
      recent: [string, string][];
    }
  | undefined {
  const recent = (device.recent ?? []).filter(
    ([source, id]) => sources.get(source)?.has(id) !== false,
  );
  const cursors = { ...device.cursors };
  const changed = new Set<string>();
  let fresh = false;
  for (const [source, items] of sources) {
    const since = device.cursors[source] ?? device.since;
    for (const [id, time] of items) {
      if (time <= since) continue;
      changed.add(source);
      cursors[source] = Math.max(cursors[source] ?? since, time);
      if (recent.some(([s, item]) => s === source && item === id)) continue;
      fresh = true;
      recent.push([source, id]);
      if (recent.length > recentLimit) recent.shift();
    }
  }
  if (!changed.size && recent.length === (device.recent?.length ?? 0)) return;
  return { changed, fresh, cursors, recent };
}

const devicesSchema = z.array(deviceSchema).max(256);
/** Consecutive refused deliveries per registration, and when the first was.
 * Kept beside the registrations, not in them: a release that does not count
 * refusals still reads every registration this one writes. */
const refusalsSchema = z.record(
  z.string(),
  z.strictObject({ count: z.number().int().positive(), since: z.number() }),
);
type Refusals = z.output<typeof refusalsSchema>;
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
  private readonly recentTests = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private subscribed = true;
  /** Each failing source backs off on its own, so it never holds back another. */
  private readonly failures = new Map<string, number>();
  private readonly retries = new Map<string, ReturnType<typeof setTimeout>>();

  private readonly runtime: Runtime;
  private readonly store: Store;
  private readonly sealer: Sealer;
  private readonly deliver: typeof deliverPush;
  private readonly retryDelay: RetryDelay;
  private readonly now: () => number;

  constructor(
    runtime: Runtime,
    store: Store,
    sealer: Sealer,
    deliver: typeof deliverPush = deliverPush,
    retryDelay: RetryDelay = defaultRetryDelay,
    now: () => number = Date.now,
  ) {
    this.runtime = runtime;
    this.store = store;
    this.sealer = sealer;
    this.deliver = deliver;
    this.retryDelay = retryDelay;
    this.now = now;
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
    for (const retry of this.retries.values()) clearTimeout(retry);
    this.retries.clear();
  }

  /** A change to a source waiting for its retry is read by that retry. */
  private schedule(id: string, delay = 500): void {
    if (this.stopped || !this.subscribed || this.retries.has(id)) return;
    this.pending.add(id);
    this.flush(delay);
  }

  private flush(delay: number): void {
    if (this.timer || this.scanning || !this.pending.size) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const ids = new Set(this.pending);
      this.pending.clear();
      if (!ids.size) return;
      void this.scan(ids).then(
        (failed) => this.settle(ids, failed),
        () => {
          this.runtime.logger.warn("Studio notifications unavailable");
          this.settle(ids, ids);
        },
      );
    }, delay);
    this.timer.unref();
  }

  /** Sources whose read or delivery failed keep their cursor and are scanned
   * again on their own, later each time, until a scan settles them. */
  private settle(
    scanned: ReadonlySet<string>,
    failed: ReadonlySet<string>,
  ): void {
    for (const id of scanned) if (!failed.has(id)) this.failures.delete(id);
    for (const id of failed) this.retry(id);
  }

  private retry(id: string): void {
    if (this.stopped || this.retries.has(id)) return;
    const failures = (this.failures.get(id) ?? 0) + 1;
    const delay = this.retryDelay(failures);
    if (delay === undefined) {
      this.failures.delete(id);
      this.runtime.logger.warn(
        "Studio Inbox notification deferred until the next Inbox change",
      );
      return;
    }
    this.failures.set(id, failures);
    // A change queued while it failed is read by the retry, not sooner.
    this.pending.delete(id);
    const timer = setTimeout(() => {
      this.retries.delete(id);
      this.schedule(id, 0);
    }, delay);
    timer.unref();
    this.retries.set(id, timer);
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

  private async open<T>(
    key: "browsers" | "refusals",
    schema: z.ZodType<T>,
    empty: T,
  ): Promise<{ stored: string | null; value: T }> {
    const stored = await this.store.get(key);
    const value =
      stored === null
        ? empty
        : schema.parse(JSON.parse(this.sealer.open(stored, key)));
    return { stored, value };
  }

  private async read(): Promise<{ stored: string | null; devices: Device[] }> {
    const { stored, value } = await this.open("browsers", devicesSchema, []);
    return { stored, devices: value };
  }

  /** Apply a change to the latest sealed record; a lost race re-reads and
   * tries again, at most five times in all. An unchanged record is not
   * written. */
  private async change<T>(
    key: "browsers" | "refusals",
    schema: z.ZodType<T>,
    empty: T,
    change: (value: T) => T,
    attemptsLeft = 5,
  ): Promise<T> {
    if (attemptsLeft <= 0)
      throw new Error("Studio notifications changed concurrently");
    const { stored, value } = await this.open(key, schema, empty);
    const next = schema.parse(change(value));
    const json = JSON.stringify(next);
    if (json === JSON.stringify(value)) return next;
    const sealed = this.sealer.seal(json, key);
    const written =
      stored === null
        ? await this.store.setIfNotExists(key, sealed)
        : await this.store.compareAndSet(key, stored, sealed);
    if (!written)
      return this.change(key, schema, empty, change, attemptsLeft - 1);
    return next;
  }

  /** Apply a change to the latest registrations. A registration it removes
   * takes its refusal count along; a count left by a lost race or an earlier
   * release goes at the next change. */
  private async update(change: (devices: Device[]) => Device[]): Promise<void> {
    const next = await this.change("browsers", devicesSchema, [], change);
    this.subscribed = next.some((device) => device.inbox);
    const ids = new Set(next.map(({ id }) => id));
    await this.refusals((refusals) =>
      Object.fromEntries(
        Object.entries(refusals).filter(([id]) => ids.has(id)),
      ),
    ).catch(() =>
      this.runtime.logger.warn("Studio notification refusals not saved"),
    );
  }

  private async refusals(
    change: (refusals: Refusals) => Refusals,
  ): Promise<Refusals> {
    return this.change("refusals", refusalsSchema, {}, change);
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
    // Testing only reads the session binding. Never opt in or rotate a device.
    const binding = await auth.notificationDevice(
      request,
      userId,
      data.action === "test" ? "status" : data.action,
    );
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
    if (data.action === "status" || data.action === "test") {
      const { devices } = await this.read();
      const registration = devices.find(
        (device) =>
          current(device) && device.subscription.endpoint === data.endpoint,
      );
      if (data.action === "test") return this.testNotification(registration);
      return jsonResponse({
        available: true,
        publicKey,
        enabled: !!registration,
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

  /** Only the stored subscription is a destination. Give the person time to
   * leave Studio, then send once with the usual ownership and opt-out checks. */
  private async testNotification(
    device: Device | undefined,
  ): Promise<Response> {
    const unavailable = (): Response =>
      jsonResponse(
        { error: "Notifications are not enabled on this device" },
        409,
      );
    if (!device) return unavailable();
    if (this.recentTests.has(device.id))
      return jsonResponse({ error: "Wait before testing again" }, 429);
    this.recentTests.add(device.id);
    setTimeout(() => this.recentTests.delete(device.id), 30_000).unref();
    await new Promise<void>((resolve) => setTimeout(resolve, 5000));
    const result = await this.send(device, "test").catch(() => {
      // Never surface a provider error (it may include the endpoint) or retry.
      return undefined;
    });
    if (result === "expired" || result === "skipped") return unavailable();
    if (result !== "accepted")
      return jsonResponse({ error: "Test notification not confirmed" }, 502);
    return jsonResponse({ accepted: true });
  }

  private async remove(device: Device): Promise<void> {
    await this.update((devices) =>
      devices.filter((entry) => entry.id !== device.id),
    );
  }

  /** Count a refusal; drop the browser once refusals have lasted. A delivery
   * accepted in between starts the count again. */
  private async refused(device: Device): Promise<void> {
    const now = this.now();
    const refusals = await this.refusals((current) => ({
      ...current,
      [device.id]: {
        count: (current[device.id]?.count ?? 0) + 1,
        since: current[device.id]?.since ?? now,
      },
    }));
    const refusal = refusals[device.id];
    if (
      refusal &&
      refusal.count >= refusalsBeforeRemoval &&
      now - refusal.since >= refusalSpanMs
    )
      await this.remove(device);
  }

  private async accepted(device: Device): Promise<void> {
    await this.refusals((refusals) =>
      Object.fromEntries(
        Object.entries(refusals).filter(([id]) => id !== device.id),
      ),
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

  private async send(
    device: Device,
    kind: PushKind,
  ): Promise<PushResult | "skipped"> {
    const auth = this.runtime.auth();
    if (!auth || !(await this.active(device))) return "skipped";
    const keys = await this.keys();
    if (!(await this.read()).devices.some((entry) => entry.id === device.id))
      return "skipped";
    if (this.stopped) return "skipped";
    const result = await this.deliver(device.subscription, kind, {
      ...keys,
      subject: auth.getIssuer(),
    });
    if (result === "expired") await this.remove(device);
    if (result === "refused") await this.refused(device);
    if (result === "accepted") await this.accepted(device);
    return result;
  }

  /** Something in Chat waits for this person, on each browser they turned on. */
  async remind(
    userId: string,
    kind: Extract<PushKind, "approval" | "assignment">,
  ): Promise<void> {
    const { devices } = await this.read();
    for (const device of devices) {
      if (!device.approvals || device.userId !== userId) continue;
      try {
        await this.send(device, kind);
      } catch {
        // Provider errors can contain a private endpoint. Never log them.
        this.runtime.logger.warn("Studio Chat notification unavailable");
      }
    }
  }

  /** Inbox sources are live projections. Read each once, coalesce a batch
   * and advance only successful sources after the push service accepts it.
   * Resolves with the sources to retry: unread, or refused for some admin. */
  async scan(ids?: ReadonlySet<string>): Promise<ReadonlySet<string>> {
    const failed = new Set<string>();
    if (this.stopped) return failed;
    if (this.scanning) {
      // The running scan's finally picks these up as a new batch.
      for (const id of ids ?? []) this.pending.add(id);
      return failed;
    }
    this.scanning = true;
    try {
      const { devices } = await this.read();
      this.subscribed = devices.some((device) => device.inbox);
      const admins: Device[] = [];
      for (const device of devices) {
        if (device.inbox && (await this.active(device))) admins.push(device);
      }
      if (!admins.length || !this.runtime.hasPlugin("unified-inbox"))
        return failed;
      const sources: Projections = new Map();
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
            const items = new Map<string, number>();
            for (const item of await Promise.race([source.list(), deadline])) {
              const time = Date.parse(item.receivedAt);
              if (time <= now) items.set(item.id, time);
            }
            sources.set(source.sourceId, items);
          } catch {
            // A failing source keeps its cursor, cannot suppress other sources
            // and is read again on retry.
            failed.add(source.sourceId);
            this.runtime.logger.warn("Studio notification source unavailable");
          } finally {
            clearTimeout(timer);
          }
        }),
      );
      for (const device of admins) {
        const batch = inboxBatch(device, sources);
        if (!batch) continue;
        const { changed, fresh, cursors, recent } = batch;
        let { inboxSentAt } = device;
        // The first accepted reminder covers arrivals in this fixed window.
        // Advance their cursors too: don't replay the burst when it ends.
        if (
          fresh &&
          (inboxSentAt === undefined || now - inboxSentAt >= inboxWindowMs)
        ) {
          const result = await this.send(device, "inbox").catch(() => {
            // Provider errors can contain a private endpoint. Never log them.
            this.runtime.logger.warn("Studio Inbox notification unavailable");
            return "retry" as const;
          });
          // Refused is tried again as before; only lasting refusals drop it.
          if (result === "retry" || result === "refused")
            for (const id of changed) failed.add(id);
          if (result !== "accepted") continue;
          inboxSentAt = Date.now();
        }
        // Never retry an accepted push: a lost cursor write only means the
        // next Inbox change may notify this browser once more.
        await this.update((entries) =>
          entries.map((entry) =>
            entry.id === device.id
              ? { ...entry, cursors, recent, inboxSentAt }
              : entry,
          ),
        ).catch(() =>
          this.runtime.logger.warn("Studio notification cursor not saved"),
        );
      }
      return failed;
    } finally {
      this.scanning = false;
      // A write during source reads or delivery needs its own batch.
      this.flush(500);
    }
  }
}
