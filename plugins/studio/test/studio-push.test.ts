import { expect, it, jest, spyOn } from "bun:test";
import { generateVAPIDKeys } from "web-push";
import {
  ENTITY_CHANNELS,
  inboxChangedChannel,
  type AuthPrincipal,
} from "@brains/contracts";
import {
  type MockShell,
  createMockAuthBackend,
  createMockShell,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { StudioPush } from "../src/studio-push";
import {
  deliverPush,
  pushSubscriptionSchema,
  type PushResult,
  type StudioPushSubscription,
} from "../src/push-delivery";
import { studioPlugin, studioRuntime } from "./studio-plugins";

const origin = "https://brain.test";
function subscription(id: string): StudioPushSubscription {
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    keys: {
      p256dh: generateVAPIDKeys().publicKey,
      auth: Buffer.alloc(16).toString("base64url"),
    },
  };
}
function person(
  userId: string,
  role: "admin" | "trusted" = "admin",
): AuthPrincipal {
  return {
    userId,
    role,
    permissionLevel: role,
    personId: userId,
    displayName: userId,
    isAnchor: false,
    status: "active",
  };
}
function post(data: unknown, user: AuthPrincipal, from = origin): Request {
  return new Request(`${origin}/studio/api/push`, {
    method: "POST",
    headers: {
      Origin: from,
      "Content-Type": "application/json",
      "x-test-user": user.userId,
    },
    body: JSON.stringify(data),
  });
}
interface PushHarness {
  shell: MockShell;
  admin: AuthPrincipal;
  trusted: AuthPrincipal;
  users: Map<string, AuthPrincipal>;
  store: {
    get(key: string): Promise<string | null>;
    setIfNotExists(key: string, value: string): Promise<boolean>;
  };
  create(
    retryDelay?: (failures: number) => number | undefined,
    now?: () => number,
  ): StudioPush;
  handle(user: AuthPrincipal, data: unknown): Promise<Response>;
  enable(user: AuthPrincipal): Promise<void>;
  push: StudioPush;
  times: number[];
  noticeTimes: number[];
  reads: string[];
  sent: string[];
  setResult(result: PushResult | Error): void;
  failSource(times: number): void;
}
/** `open` leaves the Inbox open for a plugin that registers its sources. */
function setup(open = false): PushHarness {
  const shell = createMockShell({
    domain: "brain.test",
    encryptionKey: "test encryption key for private browser registrations",
  });
  const store = shell
    .getRuntimeState()
    .scoped({ namespace: "push", schema: z.string() });
  const sealer = shell.getSealing().forPurpose("studio-push");
  if (!sealer) throw new Error("Expected a deployment key");
  const admin = person("first");
  const trusted = person("second", "trusted");
  const users = new Map([admin, trusted].map((user) => [user.userId, user]));
  const auth = createMockAuthBackend({
    getIssuer: () => origin,
    notificationDevice: async (request, id) =>
      request.headers.get("x-test-user") === id
        ? { deviceId: request.headers.get("x-test-device") ?? `device-${id}` }
        : undefined,
    resolveNotificationOwner: async (id, device) =>
      device === `device-${id}` || device === `second-device-${id}`
        ? users.get(id)
        : undefined,
    resolveSession: async (request) =>
      users.get(request.headers.get("x-test-user") ?? ""),
  });
  shell.getAuthRegistry().bindBackend(auth);
  const inbox = shell.getInboxRegistry();
  const times = [Date.now() - 10000];
  const noticeTimes: number[] = [];
  const reads: string[] = [];
  inbox.registerSource("notices", {
    sourceId: "notices",
    displayName: "Notices",
    act: async () => undefined,
    list: async () => {
      reads.push("notices");
      return noticeTimes.map((time, index) => ({
        id: `notice-${index}`,
        receivedAt: new Date(time).toISOString(),
        title: "private text",
        actions: [{ id: "read", label: "Read" }],
        urgency: "normal",
      }));
    },
  });
  inbox.registerSource("alerts", {
    sourceId: "alerts",
    watchedEntityType: "alert",
    displayName: "Alerts",
    act: async () => undefined,
    list: async () => {
      reads.push("alerts");
      if (sourceFailures > 0) {
        sourceFailures -= 1;
        throw new Error("source unavailable");
      }
      return times.map((time, index) => ({
        id: `item-${index}`,
        receivedAt: new Date(time).toISOString(),
        title: "private text",
        actions: [{ id: "read", label: "Read" }],
        urgency: "normal",
      }));
    },
  });
  if (!open) inbox.finalize();
  const sent: string[] = [];
  let outcome: PushResult | Error = "accepted";
  let sourceFailures = 0;
  const runtime = {
    auth: (): typeof auth => auth,
    hasPlugin: (): boolean => true,
    logger: createSilentLogger(),
    inbox,
  };
  const create = (
    retryDelay?: (failures: number) => number | undefined,
    now?: () => number,
  ): StudioPush =>
    new StudioPush(
      runtime,
      store,
      sealer,
      async (device, kind) => {
        sent.push(`${device.endpoint.split("/").at(-1)}:${kind}`);
        if (outcome instanceof Error) throw outcome;
        return outcome;
      },
      retryDelay,
      now,
    );
  const push = create();
  const handle = (user: AuthPrincipal, data: unknown): Promise<Response> =>
    push.handle(post(data, user), user);
  const enable = async (user: AuthPrincipal): Promise<void> => {
    expect(
      (
        await handle(user, {
          action: "enable",
          subscription: subscription(user.userId),
        })
      ).status,
    ).toBe(200);
  };
  return {
    shell,
    admin,
    trusted,
    users,
    store,
    create,
    handle,
    enable,
    push,
    times,
    noticeTimes,
    reads,
    sent,
    setResult: (result: PushResult | Error): void => {
      outcome = result;
    },
    failSource: (count: number): void => {
      sourceFailures = count;
    },
  };
}

it("guards the route and issues a stable public key without subscribing", async () => {
  const { shell, admin } = setup(true);
  spyOn(shell, "getPluginPackageName").mockImplementation((id) =>
    id === "web-chat" ? "@brains/web-chat" : undefined,
  );
  const plugin = studioPlugin();
  await plugin.register(shell);
  const route = plugin
    .getWebRoutes()
    .find((entry) => entry.path === "/studio/api/push");
  if (!route) throw new Error("Missing push route");
  const data = { action: "status", endpoint: null };
  expect(
    (await route.handler(post(data, admin, "https://other.test"))).status,
  ).toBe(403);
  const response = await route.handler(post(data, admin));
  expect(response.headers.get("cache-control")).toBe("no-store");
  const result = await response.json();
  expect(result).toMatchObject({
    enabled: false,
    available: true,
    approvals: true,
  });
  expect(result).not.toHaveProperty("privateKey");
  expect(await (await route.handler(post(data, admin))).json()).toEqual(result);
});

it("isolates approvals, skips old Inbox items and keeps a sealed cursor across restarts", async () => {
  const { admin, trusted, store, enable, create, push, times, sent, handle } =
    setup();
  await push.remind(admin.userId, "approval");
  await enable(admin);
  await enable(trusted);
  expect(await store.get("browsers")).not.toContain("fcm.googleapis.com");
  await push.scan();
  expect(sent).toEqual([]);
  await push.remind(trusted.userId, "approval");
  await Bun.sleep(5);
  times.push(Date.now(), Date.now());
  await Promise.all([push.scan(), push.scan()]);
  await create().scan();
  expect(sent).toEqual(["second:approval", "first:inbox"]);
  await handle(trusted, { action: "disable" });
  await push.remind(trusted.userId, "approval");
  expect(sent).toHaveLength(2);
});

it("tests only this signed-in browser without consuming the Inbox window or sending twice", async () => {
  const { admin, trusted, enable, push, handle, times, sent } = setup();
  const other = subscription("other-browser");
  const request = post({ action: "enable", subscription: other }, admin);
  request.headers.set("x-test-device", `second-device-${admin.userId}`);
  const test = {
    action: "test",
    endpoint: subscription(admin.userId).endpoint,
  };
  await enable(admin);
  await enable(trusted);
  expect((await push.handle(request, admin)).status).toBe(200);
  expect(
    (await handle(admin, { ...test, endpoint: other.endpoint })).status,
  ).toBe(409);
  expect((await handle(trusted, test)).status).toBe(409);
  expect((await handle(admin, { ...test, message: "private" })).status).toBe(
    400,
  );
  expect((await handle(admin, { action: "test" })).status).toBe(400);
  jest.useFakeTimers();
  try {
    const first = handle(admin, test);
    await jest.advanceTimersByTimeAsync(4999);
    expect(sent).toEqual([]);
    expect((await handle(admin, test)).status).toBe(429);
    await jest.advanceTimersByTimeAsync(1);
    expect(await (await first).json()).toEqual({ accepted: true });
    expect(sent).toEqual(["first:test"]);
    times.push(Date.now());
    await push.scan();
    expect(sent).toEqual(["first:test", "first:inbox", "other-browser:inbox"]);
  } finally {
    jest.useRealTimers();
  }
});

it("drops a pending test on opt-out and never retries or exposes a provider error", async () => {
  const { trusted, users, enable, handle, sent, setResult } = setup();
  const test = {
    action: "test",
    endpoint: subscription(trusted.userId).endpoint,
  };
  expect((await handle(trusted, test)).status).toBe(409);
  await enable(trusted);
  jest.useFakeTimers();
  try {
    const pending = handle(trusted, test);
    await jest.advanceTimersByTimeAsync(1000);
    await handle(trusted, { action: "disable" });
    await jest.advanceTimersByTimeAsync(4000);
    expect((await pending).status).toBe(409);
    expect(sent).toEqual([]);
    await enable(trusted);
    setResult(new Error(test.endpoint));
    const failed = handle(trusted, test);
    await jest.advanceTimersByTimeAsync(5000);
    const response = await failed;
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(test.endpoint);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(sent).toEqual(["second:test"]);
    setResult("expired");
    const expired = handle(trusted, test);
    await jest.advanceTimersByTimeAsync(5000);
    expect((await expired).status).toBe(409);
    expect((await handle(trusted, test)).status).toBe(409);
    expect(sent).toEqual(["second:test", "second:test"]);
    await enable(trusted);
    const revoked = handle(trusted, test);
    await jest.advanceTimersByTimeAsync(1000);
    users.delete(trusted.userId);
    await jest.advanceTimersByTimeAsync(4000);
    expect((await revoked).status).toBe(409);
    expect(sent).toHaveLength(2);
  } finally {
    jest.useRealTimers();
  }
});

it("groups Inbox bursts per browser across restarts without delaying approvals or replaying the burst", async () => {
  const { admin, users, enable, push, create, times, sent } = setup();
  const other = person("other");
  users.set(other.userId, other);
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  try {
    await enable(admin);
    clock.mockReturnValue(now + 10);
    times.push(Date.now());
    await push.scan();
    await enable(other);
    clock.mockReturnValue(now + 60_000);
    times.push(Date.now());
    await create().scan();
    await push.remind(admin.userId, "approval");
    expect(sent).toEqual(["first:inbox", "other:inbox", "first:approval"]);
    clock.mockReturnValue(now + 600_010);
    await create().scan();
    expect(sent).toHaveLength(3);
    times.push(Date.now());
    await create().scan();
    expect(sent.slice(3)).toEqual(["first:inbox"]);
  } finally {
    clock.mockRestore();
  }
});

it("does not repeat an open item's reminder on edits, but allows it after it leaves and returns", async () => {
  const { admin, enable, push, create, times, sent, store } = setup();
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  try {
    await enable(admin);
    clock.mockReturnValue(now + 10);
    times.push(Date.now());
    await push.scan();
    expect(await store.get("browsers")).not.toContain("item-1");
    clock.mockReturnValue(now + 900_000);
    times[1] = Date.now();
    await create().scan();
    expect(sent).toEqual(["first:inbox"]);
    times.pop();
    await create().scan();
    clock.mockReturnValue(now + 901_000);
    times.push(Date.now());
    await create().scan();
    expect(sent).toEqual(["first:inbox", "first:inbox"]);
  } finally {
    clock.mockRestore();
  }
});

it("batches peer changes, skips unrelated and unsubscribed sources, and stops on cleanup", async () => {
  const { shell, admin, enable, push, times, sent, reads, handle } = setup();
  const runtime = await studioRuntime(shell);
  const bus = shell.getMessageBus();
  const changed = (): Promise<void> =>
    bus.deliverPeer(ENTITY_CHANNELS.created, {
      entityType: "alert",
      entityId: "example",
    });
  push.listen({
    listen: runtime.listen,
    ready: (fn) => {
      void fn();
    },
  });
  try {
    await Bun.sleep(600);
    expect(reads).toEqual([]);
    await enable(admin);
    await Bun.sleep(5);
    times.push(Date.now());
    await bus.deliverPeer(ENTITY_CHANNELS.updated, {
      entityType: "other",
      entityId: "ignored",
    });
    await changed();
    await changed();
    await Bun.sleep(600);
    expect(reads).toEqual(["alerts"]);
    expect(sent).toEqual(["first:inbox"]);
    await bus.deliverPeer(inboxChangedChannel.name, { sourceId: "notices" });
    await Bun.sleep(600);
    expect(reads).toEqual(["alerts", "notices"]);
    await handle(admin, { action: "disable" });
    await changed();
    await Bun.sleep(600);
    expect(reads).toHaveLength(2);
    await enable(admin);
    await changed();
    push.stop();
    await Bun.sleep(600);
    expect(reads).toHaveLength(2);
  } finally {
    push.stop();
  }
});

it("retries a refused, failed or unread Inbox delivery on its own, boundedly and without resending", async () => {
  const {
    shell,
    admin,
    enable,
    create,
    times,
    sent,
    reads,
    setResult,
    failSource,
  } = setup();
  const runtime = await studioRuntime(shell);
  const delays: number[] = [];
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  // Each failure picks the next outcome, so the sequence is deterministic.
  let next: (PushResult | Error)[] = [];
  const push = create((failures) => {
    delays.push(failures);
    const outcome = next.shift();
    if (outcome) setResult(outcome);
    return failures > 2 ? undefined : 20;
  });
  const start = (): void =>
    push.listen({
      listen: runtime.listen,
      ready: (fn) => {
        void fn();
      },
    });
  try {
    await enable(admin);
    clock.mockReturnValue(now + 10);
    times.push(Date.now());
    setResult("retry");
    next = [new Error("timeout"), "accepted"];
    start();
    await Bun.sleep(800);
    // Refused, then thrown, then accepted once: the cursor moved, no resend.
    expect(sent).toEqual(["first:inbox", "first:inbox", "first:inbox"]);
    expect(delays).toEqual([1, 2]);

    // A source that cannot be read is read again without a new change.
    delays.length = 0;
    clock.mockReturnValue(now + 900_000);
    times.push(Date.now());
    failSource(1);
    reads.length = 0;
    start();
    await Bun.sleep(800);
    expect(reads.filter((id) => id === "alerts")).toEqual(["alerts", "alerts"]);
    expect(sent).toHaveLength(4);
    expect(delays).toEqual([1]);

    // Persistent refusal stops after the bound instead of polling forever.
    delays.length = 0;
    clock.mockReturnValue(now + 1_800_000);
    times.push(Date.now());
    setResult("retry");
    start();
    await Bun.sleep(900);
    expect(delays).toEqual([1, 2, 3]);
    expect(sent).toHaveLength(7);
  } finally {
    clock.mockRestore();
    push.stop();
  }
}, 15_000);

it("pushes a healthy source's change at once while a failing source waits for its own retry", async () => {
  const { shell, admin, enable, create, noticeTimes, sent, reads, failSource } =
    setup();
  const runtime = await studioRuntime(shell);
  const push = create(() => 2000);
  try {
    await enable(admin);
    failSource(1);
    push.listen({
      listen: runtime.listen,
      ready: (fn) => {
        void fn();
      },
    });
    await Bun.sleep(700);
    // Alerts could not be read and waits two seconds for its retry.
    expect(reads.filter((id) => id === "alerts")).toEqual(["alerts"]);
    noticeTimes.push(Date.now());
    await shell
      .getMessageBus()
      .deliverPeer(inboxChangedChannel.name, { sourceId: "notices" });
    await Bun.sleep(700);
    expect(sent).toEqual(["first:inbox"]);
    expect(reads.filter((id) => id === "alerts")).toEqual(["alerts"]);
    await Bun.sleep(1800);
    expect(reads.filter((id) => id === "alerts")).toEqual(["alerts", "alerts"]);
    expect(sent).toEqual(["first:inbox"]);
  } finally {
    push.stop();
  }
}, 15_000);

it("respects revocation and role changes and drops expired subscriptions", async () => {
  const { users, admin, trusted, enable, push, sent, setResult } = setup();
  await enable(admin);
  await enable(trusted);
  users.delete(trusted.userId);
  users.set(admin.userId, person(admin.userId, "trusted"));
  await push.remind(trusted.userId, "approval");
  await push.scan();
  users.set(admin.userId, admin);
  await push.remind(admin.userId, "approval");
  expect(sent).toEqual([]);
  await enable(admin);
  setResult("expired");
  await push.remind(admin.userId, "approval");
  await push.remind(admin.userId, "approval");
  expect(sent).toEqual(["first:approval"]);
});

// A refusal other than 404 or 410 may be the request's fault as much as the
// subscription's (Apple answers a bad VAPID token with 403), so one never
// drops a browser; a push service that keeps refusing for a day does.
it("drops a subscription its push service keeps refusing, never for a transient failure", async () => {
  const { admin, enable, create, sent, setResult } = setup();
  const hour = 60 * 60_000;
  let clock = Date.now();
  const push = create(undefined, () => clock);
  const approve = async (result: PushResult, after: number): Promise<void> => {
    clock += after;
    setResult(result);
    await push.remind(admin.userId, "approval");
  };
  await enable(admin);

  for (const _ of Array.from({ length: 6 })) await approve("retry", 24 * hour);
  // Refused all day long, a single burst is not yet a day of refusals.
  for (const _ of Array.from({ length: 8 })) await approve("refused", hour / 8);
  await approve("accepted", hour);
  // Accepted in between: counting starts again.
  for (const _ of Array.from({ length: 4 }))
    await approve("refused", 12 * hour);
  await approve("retry", hour);
  expect(sent).toHaveLength(20);
  await approve("refused", hour);
  expect(sent).toHaveLength(21);

  await approve("accepted", hour);
  expect(sent).toHaveLength(21);
});

// The browser registration record exactly as a release before refusal
// counts parses it, so a rollback reads what this version wrote.
const previousDeviceSchema = z.strictObject({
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
    .max(128)
    .optional(),
});

it("keeps refusal counts outside the registration record, across restarts, until the subscription goes", async () => {
  const { shell, admin, trusted, enable, create, sent, setResult, store } =
    setup();
  const sealer = shell.getSealing().forPurpose("studio-push");
  if (!sealer) throw new Error("Expected a deployment key");
  const open = async (key: string): Promise<unknown> => {
    const stored = await store.get(key);
    return stored === null ? null : JSON.parse(sealer.open(stored, key));
  };
  const hour = 60 * 60_000;
  let clock = Date.now();
  const restart = (): StudioPush => create(undefined, () => clock);
  const refuse = async (push: StudioPush): Promise<void> => {
    clock += 12 * hour;
    setResult("refused");
    await push.remind(admin.userId, "approval");
  };
  await enable(admin);
  await enable(trusted);

  const first = restart();
  for (const _ of Array.from({ length: 4 })) await refuse(first);
  // Each refusal rewrote nothing an earlier release cannot read.
  expect(
    z.array(previousDeviceSchema).safeParse(await open("browsers")).success,
  ).toBe(true);
  expect(JSON.stringify(await open("browsers"))).not.toContain("refus");

  // The count persists: the fifth refusal after a restart drops the browser.
  await refuse(restart());
  expect(sent).toHaveLength(5);
  const after = restart();
  await refuse(after);
  expect(sent).toHaveLength(5);
  // Its count went with it; the other browser's registration stays.
  expect(await open("refusals")).toEqual({});
  expect(
    z
      .array(previousDeviceSchema)
      .parse(await open("browsers"))
      .map(({ userId }) => userId),
  ).toEqual([trusted.userId]);
});

it("rejects untrusted destinations and malformed subscription keys", async () => {
  const { handle, admin } = setup();
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/foo",
    "https://fcm.googleapis.com.other.test/fcm/send/foo",
    "https://localhost/push",
    "https://web.push.apple.com:4443/x",
  ]) {
    expect(
      (
        await handle(admin, {
          action: "enable",
          subscription: { ...subscription("a"), endpoint },
        })
      ).status,
    ).toBe(400);
  }
  expect(
    pushSubscriptionSchema.safeParse({
      ...subscription("a"),
      keys: { auth: "no", p256dh: "no" },
    }).success,
  ).toBe(false);
});

it("encrypts a generic category, signs the request, refuses redirects and retires a gone endpoint", async () => {
  const fetch = spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, { status: 410 }),
  );
  try {
    const device = subscription("test");
    expect(
      await deliverPush(device, "inbox", {
        ...generateVAPIDKeys(),
        subject: origin,
      }),
    ).toBe("expired");
    const call = fetch.mock.calls[0];
    expect(call?.[0]).toBe(device.endpoint);
    const options = call?.[1];
    expect(options?.redirect).toBe("error");
    const headers = new Headers(options?.headers);
    expect(headers.get("Content-Encoding")).toBe("aes128gcm");
    expect(headers.get("Authorization")).toStartWith("vapid ");
    expect(headers.get("TTL")).toBe("120");
    expect(await new Response(options?.body).text()).not.toContain("inbox");
  } finally {
    fetch.mockRestore();
  }
});

// RFC 8030: 404 and 410 say the subscription is gone. Other 4xx refuse this
// request; 408, 429 and 5xx ask for a later try.
it("tells a gone subscription, a refused request and a transient failure apart", async () => {
  const outcomes = new Map<number, PushResult>([
    [201, "accepted"],
    [404, "expired"],
    [410, "expired"],
    [400, "refused"],
    [401, "refused"],
    [403, "refused"],
    [413, "refused"],
    [408, "retry"],
    [429, "retry"],
    [500, "retry"],
    [503, "retry"],
  ]);
  const fetch = spyOn(globalThis, "fetch");
  try {
    const keys = { ...generateVAPIDKeys(), subject: origin };
    for (const [code, expected] of outcomes) {
      fetch.mockResolvedValue(new Response(null, { status: code }));
      expect([
        code,
        await deliverPush(subscription("test"), "inbox", keys),
      ]).toEqual([code, expected]);
    }
  } finally {
    fetch.mockRestore();
  }
});

it("retries a lost registration race a bounded number of times", async () => {
  const { store, admin, handle } = setup();
  const register = (): Promise<unknown> =>
    handle(admin, {
      action: "enable",
      subscription: subscription(admin.userId),
    }).catch((error: unknown) => error);
  const real = store.setIfNotExists.bind(store);
  const losing = (losses: number): { calls: () => number } => {
    let calls = 0;
    // Only the registrations race; the signing key is written normally.
    spyOn(store, "setIfNotExists").mockImplementation(async (key, value) => {
      if (key !== "browsers") return real(key, value);
      calls += 1;
      return calls > losses ? real(key, value) : false;
    });
    return { calls: (): number => calls };
  };
  const always = losing(Number.POSITIVE_INFINITY);
  const refused = await register();
  expect(refused).toBeInstanceOf(Error);
  expect(always.calls()).toBe(5);
  const fourth = losing(4);
  const accepted = await register();
  expect(accepted instanceof Response && accepted.status).toBe(200);
  expect(fourth.calls()).toBe(5);
});
