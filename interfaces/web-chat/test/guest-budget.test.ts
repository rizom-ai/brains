import { describe, expect, it } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { guestInterfaceType } from "@brains/contracts/chat";
import { webChatConfigSchema } from "../src/config";
import { resolveGuestPreset } from "../src/guest-preset";
import { createDefaultGuestPolicy } from "../src/guest-preset";
import { GuestAdmission } from "../src/guest-admission";
import {
  guestAdmissionNamespace,
  guestAdmissionStateSchema,
} from "../src/guest-admission-state";
import { GuestStateMaintenance } from "../src/guest-maintenance";
import type { EnabledGuestPolicy } from "../src/guest-policy";
import type { GuestVisitor } from "../src/guest-access";
import type { WebChatConversation } from "../src/conversation-access";
import { FakeGuestSpend } from "./guest-spend-fake";

const start = Date.parse("2026-09-10T12:00:00Z");
const minute = 60_000;
const dollars = (usd: number): number => Math.round(usd * 1_000_000);

/** The managed preview policy, as GuestAccessControl builds it. */
function budgeted(origin = "https://preview.brain.test"): EnabledGuestPolicy {
  const defaults = createDefaultGuestPolicy(origin, "gpt-5.6-luna");
  if (!defaults.enabled) throw new Error("Expected shared guest defaults");
  return { ...defaults, budgeted: true };
}

function request(
  policy: EnabledGuestPolicy,
  now: number,
): { owner: GuestVisitor; chat: WebChatConversation; submission: string } {
  const owner: GuestVisitor = {
    kind: "guest",
    id: randomUUID(),
    createdAt: now,
    expiresAt: now + policy.retention.idleSeconds * 1000,
  };
  const id = randomUUID();
  const timestamp = new Date(now).toISOString();
  return {
    owner,
    submission: randomUUID(),
    chat: {
      id,
      sessionId: id,
      channelId: id,
      interfaceType: guestInterfaceType,
      startedAt: timestamp,
      lastActiveAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
      metadata: { guest: { visitorId: owner.id, retention: policy.retention } },
    },
  };
}

async function ask(
  admission: GuestAdmission,
  policy: EnabledGuestPolicy,
  now: number,
): ReturnType<GuestAdmission["reserve"]> {
  const r = request(policy, now);
  return admission.reserve(r.owner, r.chat, r.submission, "question");
}

function ledger(
  spend = new FakeGuestSpend(dollars(10)),
  policy = budgeted(),
): {
  admission: GuestAdmission;
  policy: EnabledGuestPolicy;
  spend: FakeGuestSpend;
  clock: { now: number };
} {
  const clock = { now: start };
  const admission = new GuestAdmission(
    createMemoryRuntimeStateNamespace(),
    policy,
    { now: (): number => clock.now, requireAuthorization: true, spend },
  );
  return { admission, policy, spend, clock };
}

/** Settles an admitted question; without a cost, the answer cap is charged. */
async function answer(
  admission: GuestAdmission,
  policy: EnabledGuestPolicy,
  now: number,
  measuredMicroUsd?: number,
): Promise<boolean> {
  const admitted = await ask(admission, policy, now);
  if (admitted.kind !== "reserved") return false;
  return admission.settle(admitted.lease, "completed", measuredMicroUsd);
}

describe("guest chat on the brain's one budget", () => {
  it("does not take a budget from product configuration", () => {
    // Unset is off, and leaves the owner's runtime switch available.
    expect(
      resolveGuestPreset(webChatConfigSchema.parse({}).guest, "gpt-5.6-luna"),
    ).toEqual({ enabled: false });
    for (const guest of [
      { origin: "https://preview.brain.test", budgeted: true },
      { origin: "https://preview.brain.test", monthlyUsd: 10 },
      { origin: "https://preview.brain.test", allowance: { requests: 2 } },
    ])
      expect(webChatConfigSchema.safeParse({ guest }).success).toBe(false);
  });

  it("admits nothing until switched on, then holds one answer's cap on the brain's budget", async () => {
    const { admission, policy, spend, clock } = ledger();
    expect(await ask(admission, policy, clock.now)).toEqual({
      kind: "denied",
      reason: "unavailable",
    });
    expect(spend.leases.size).toBe(0);
    expect(await admission.authorize()).toBe(true);
    const admitted = await ask(admission, policy, clock.now);
    if (admitted.kind !== "reserved") throw new Error("Expected admission");
    expect(admitted.lease.execution.maxCostMicroUsd).toBe(dollars(0.05));
    // Held until the answer settles, a minute past its timeout at most.
    expect([...spend.leases.values()]).toEqual([
      {
        quote: dollars(0.05),
        leaseMs: policy.limits.requestTimeoutSeconds * 1000 + minute,
      },
    ]);
    expect(await admission.accessStatus()).toMatchObject({
      authorized: true,
      enabled: true,
      month: "2026-09",
      budgetMicroUsd: dollars(10),
      chargedMicroUsd: 0,
      answerCapMicroUsd: dollars(0.05),
    });
  });

  it("refuses while the brain has no budget, or its budget cannot be reached", async () => {
    const { admission, policy, spend, clock } = ledger(new FakeGuestSpend());
    await admission.authorize();
    expect(await ask(admission, policy, clock.now)).toEqual({
      kind: "denied",
      reason: "unavailable",
    });
    expect(await admission.accessStatus()).toMatchObject({
      authorized: true,
      enabled: false,
      budgetMicroUsd: 0,
    });
    spend.monthlyMicroUsd = dollars(10);
    spend.reachable = false;
    expect(await ask(admission, policy, clock.now)).toEqual({
      kind: "denied",
      reason: "unavailable",
    });
    expect(await admission.accessStatus()).toBeNull();
  });

  it("charges each answer its measured cost, or the answer cap when it is unknown", async () => {
    const { admission, policy, spend, clock } = ledger();
    await admission.authorize();
    expect(await answer(admission, policy, clock.now, 12_000)).toBe(true);
    clock.now += minute;
    for (const outcome of ["failed", "interrupted"] as const) {
      const admitted = await ask(admission, policy, clock.now);
      if (admitted.kind !== "reserved") throw new Error("Expected admission");
      expect(await admission.settle(admitted.lease, outcome)).toBe(true);
      // Settling twice charges once.
      expect(await admission.settle(admitted.lease, outcome)).toBe(true);
    }
    expect(spend.chargedMicroUsd).toBe(12_000 + 2 * dollars(0.05));
    expect(spend.leases.size).toBe(0);
  });

  it("stops at the brain's budget, counting answers in flight", async () => {
    const { admission, policy, spend, clock } = ledger(
      new FakeGuestSpend(dollars(0.1)),
    );
    await admission.authorize();
    expect(await answer(admission, policy, clock.now)).toBe(true);
    const running = await ask(admission, policy, clock.now);
    expect(running.kind).toBe("reserved");
    expect(await ask(admission, policy, clock.now)).toEqual({
      kind: "denied",
      reason: "budget-exhausted",
    });
    if (running.kind === "reserved")
      await admission.settle(running.lease, "completed");
    expect(spend.chargedMicroUsd).toBe(dollars(0.1));
    expect((await admission.accessStatus())?.enabled).toBe(false);
  });

  it("gives back the brain's hold when guest chat itself turns a question away", async () => {
    const { admission, policy, spend, clock } = ledger();
    await admission.authorize();
    const r = request(policy, clock.now);
    expect(
      (await admission.reserve(r.owner, r.chat, r.submission, "question")).kind,
    ).toBe("reserved");
    // The same visitor asking again while the first answer runs.
    const again = await admission.reserve(
      r.owner,
      r.chat,
      randomUUID(),
      "another",
    );
    expect(again).toEqual({ kind: "denied", reason: "visitor-busy" });
    expect(spend.leases.size).toBe(1);
    expect(spend.chargedMicroUsd).toBe(0);
  });

  it("answers a retried submission from its receipt, even once the budget is used", async () => {
    const { admission, policy, spend, clock } = ledger(
      new FakeGuestSpend(dollars(0.05)),
    );
    await admission.authorize();
    const r = request(policy, clock.now);
    const first = await admission.reserve(
      r.owner,
      r.chat,
      r.submission,
      "question",
    );
    expect(first.kind).toBe("reserved");
    expect(
      await admission.reserve(r.owner, r.chat, r.submission, "question"),
    ).toEqual({ kind: "duplicate", state: "active" });
    expect(spend.leases.size).toBe(1);
  });

  it("stops holding answers past their deadline; the brain charges their lapsed holds", async () => {
    const { admission, policy, spend, clock } = ledger();
    await admission.authorize();
    const stuck = await Promise.all(
      Array.from({ length: policy.limits.globalConcurrency }, () =>
        ask(admission, policy, clock.now),
      ),
    );
    expect(stuck.every((result) => result.kind === "reserved")).toBe(true);
    expect(await ask(admission, policy, clock.now)).toEqual({
      kind: "denied",
      reason: "deployment-busy",
    });
    clock.now += policy.limits.requestTimeoutSeconds * 1000;
    spend.expireAll();
    expect((await ask(admission, policy, clock.now)).kind).toBe("reserved");
    expect(spend.chargedMicroUsd).toBe(stuck.length * dollars(0.05));
  });

  it("never limits by the number of questions or sessions, only by money", async () => {
    const { admission, policy, spend, clock } = ledger(
      new FakeGuestSpend(dollars(1)),
    );
    await admission.authorize();
    const answered = await Array.from({ length: 12 }).reduce<Promise<number>>(
      async (count) => {
        const done = await count;
        clock.now += minute;
        return (await answer(admission, policy, clock.now, 10_000))
          ? done + 1
          : done;
      },
      Promise.resolve(0),
    );
    expect(answered).toBe(12);
    expect(spend.chargedMicroUsd).toBe(120_000);
  });

  it("keeps the owner's switch through a change of limits", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const spend = new FakeGuestSpend(dollars(1));
    const options = {
      now: (): number => start,
      requireAuthorization: true,
      spend,
    };
    const before = budgeted();
    await new GuestAdmission(state, before, options).authorize();
    const after: EnabledGuestPolicy = {
      ...before,
      limits: { ...before.limits, userTurns: before.limits.userTurns + 1 },
    };
    const admission = new GuestAdmission(state, after, options);
    expect((await admission.accessStatus())?.enabled).toBe(true);
    expect((await ask(admission, after, start)).kind).toBe("reserved");
  });

  it("does not carry the switch to another origin", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const spend = new FakeGuestSpend(dollars(1));
    const options = {
      now: (): number => start,
      requireAuthorization: true,
      spend,
    };
    const preview = budgeted();
    await new GuestAdmission(state, preview, options).authorize();
    const moved = budgeted("https://preview.other.test");
    const second = new GuestAdmission(state, moved, options);
    expect(await ask(second, moved, start)).toEqual({
      kind: "denied",
      reason: "unavailable",
    });
    expect(spend.leases.size).toBe(0);
  });

  it("bounds answers in flight across SQLite connections and a restart", async () => {
    const directory = await mkdtemp(join(tmpdir(), "guest-budget-"));
    const config = { url: `file:${join(directory, "state.db")}` };
    await migrateRuntimeState(config);
    const first = RuntimeStateService.createFresh(config);
    const second = RuntimeStateService.createFresh(config);
    const policy = budgeted();
    const spend = new FakeGuestSpend(dollars(10));
    const options = {
      now: (): number => start,
      requireAuthorization: true,
      spend,
    };
    try {
      await Promise.all([first.initialize(), second.initialize()]);
      const a = new GuestAdmission(first, policy, options);
      const b = new GuestAdmission(second, policy, options);
      expect(await a.authorize()).toBe(true);
      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) => ask(i % 2 ? a : b, policy, start)),
      );
      const admitted = results.flatMap((r) =>
        r.kind === "reserved" ? [r.lease] : [],
      );
      expect(admitted).toHaveLength(policy.limits.globalConcurrency);
      // Every turned-away question gave its hold back.
      expect(spend.leases.size).toBe(admitted.length);
      for (const lease of admitted) await a.settle(lease, "completed");
      first.close();
      second.close();
      const restarted = RuntimeStateService.createFresh(config);
      try {
        await restarted.initialize();
        const admission = new GuestAdmission(restarted, policy, options);
        expect(await admission.accessStatus()).toMatchObject({
          authorized: true,
          chargedMicroUsd: admitted.length * dollars(0.05),
        });
      } finally {
        restarted.close();
      }
    } finally {
      first.close();
      second.close();
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("hands a budget it kept itself to the brain once, with this month's charge", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const store = state.scoped({
      namespace: guestAdmissionNamespace,
      schema: guestAdmissionStateSchema,
    });
    const key = createHash("sha256")
      .update(JSON.stringify(["guest-budget"]))
      .digest("hex");
    const policy = budgeted();
    const legacy = {
      version: 1 as const,
      revision: 1,
      policy: "a".repeat(64),
      enabled: true,
      lastSeenAt: start,
      receipts: {},
      budget: { origin: policy.origin, monthlyMicroUsd: dollars(20) },
      month: { key: "2026-09", chargedMicroUsd: dollars(1.5) },
    };
    await store.set(key, legacy);
    const unreachable = new FakeGuestSpend();
    unreachable.reachable = false;
    const options = { now: (): number => start, requireAuthorization: true };
    await new GuestAdmission(state, policy, {
      ...options,
      spend: unreachable,
    }).adoptLegacyBudget();
    expect((await store.get(key))?.budget?.monthlyMicroUsd).toBe(dollars(20));

    const spend = new FakeGuestSpend();
    const admission = new GuestAdmission(state, policy, { ...options, spend });
    await admission.adoptLegacyBudget();
    await admission.adoptLegacyBudget();
    expect(spend.adopted).toEqual([
      { monthly: dollars(20), charged: dollars(1.5) },
    ]);
    const after = await store.get(key);
    expect(after?.budget).toEqual({ origin: policy.origin });
    expect(after?.month).toBeUndefined();
    expect(await admission.accessStatus()).toMatchObject({
      authorized: true,
      enabled: true,
      budgetMicroUsd: dollars(20),
      chargedMicroUsd: dollars(1.5),
    });
  });

  it("carries no charge from a month that has passed", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const policy = budgeted();
    await state
      .scoped({
        namespace: guestAdmissionNamespace,
        schema: guestAdmissionStateSchema,
      })
      .set(
        createHash("sha256")
          .update(JSON.stringify(["guest-budget"]))
          .digest("hex"),
        {
          version: 1,
          revision: 1,
          policy: "a".repeat(64),
          enabled: true,
          lastSeenAt: start,
          receipts: {},
          budget: { origin: policy.origin, monthlyMicroUsd: dollars(20) },
          month: { key: "2026-08", chargedMicroUsd: dollars(3) },
        },
      );
    const spend = new FakeGuestSpend();
    await new GuestAdmission(state, policy, {
      now: (): number => start,
      requireAuthorization: true,
      spend,
    }).adoptLegacyBudget();
    expect(spend.adopted).toEqual([{ monthly: dollars(20), charged: 0 }]);
  });

  it("leaves an old trial ledger unread, and still sweeps it", async () => {
    const state = createMemoryRuntimeStateNamespace();
    const trialKey = createHash("sha256")
      .update(JSON.stringify(["guest-allowance"]))
      .digest("hex");
    await state
      .scoped({
        namespace: guestAdmissionNamespace,
        schema: guestAdmissionStateSchema,
      })
      .set(trialKey, {
        version: 1,
        revision: 3,
        policy: "a".repeat(64),
        enabled: true,
        lastSeenAt: start,
        receipts: {},
        lifetime: { requests: 2, reservedMicroUsd: dollars(4) },
        authorization: {
          origin: "https://preview.brain.test",
          requests: 2,
          maxCostMicroUsd: dollars(4),
        },
      });
    const policy = budgeted();
    const admission = new GuestAdmission(state, policy, {
      now: (): number => start,
      requireAuthorization: true,
      spend: new FakeGuestSpend(dollars(10)),
    });
    expect((await admission.accessStatus())?.authorized).toBe(false);
    expect(await ask(admission, policy, start)).toEqual({
      kind: "denied",
      reason: "unavailable",
    });
    expect(
      await new GuestStateMaintenance(state, (): number => start)
        .run()
        .then(() => "swept"),
    ).toBe("swept");
  });
});
