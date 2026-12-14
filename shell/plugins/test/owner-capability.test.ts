import { expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import {
  ownerCapability,
  type OwnerCapability,
} from "../src/internal/owner-capability";
import { ownerSettingsFor } from "../src/internal/owner-setting";
import { createSealing } from "../src/internal/sealing";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";

it("gates web and worker from durable operator-approved policy and never reopens a pause on key loss", async () => {
  const dir = await mkdtemp(join(tmpdir(), "owner-automation-"));
  const url = `file:${join(dir, "state.db")}`;
  await migrateRuntimeState({ url });
  const web = RuntimeStateService.createFresh({ url });
  const worker = RuntimeStateService.createFresh({ url });
  try {
    const auth = createMockAuthBackend({
      resolveSession: async (req) =>
        req.headers.has("cookie")
          ? {
              userId: "admin",
              personId: "person",
              permissionLevel: "admin",
              role: "admin",
              isAnchor: true,
              displayName: "Admin",
              status: "active",
            }
          : undefined,
    });
    const key = "a".repeat(32);
    const surface = {
      kind: "capability",
      id: "topic-extraction",
      title: "Topics",
      group: "Knowledge",
      description: "Find topics",
      resume: "Can catch up",
    } as const;
    const gate = (
      db: RuntimeStateService,
      secret: string | undefined,
      overrides: Partial<Parameters<typeof ownerCapability>[1]> = {},
    ): OwnerCapability =>
      ownerCapability(
        {
          auth: () => auth,
          ownerSetting: ownerSettingsFor(db, createSealing(secret)),
          classRuntimeState: db,
        },
        {
          surface,
          policy: "enabled",
          scope: "public",
          ...overrides,
        },
      );
    const main = gate(web, key);
    const sending = gate(worker, key);
    const lost = gate(worker, undefined);
    const request = async (
      target: OwnerCapability,
      body?: unknown,
      origin = "https://brain.test",
      admin = true,
    ): Promise<Response> => {
      const method = body ? "POST" : "GET";
      const route = target.routes().find((route) => route.method === method);
      if (!route) throw new Error("missing route");
      return route.handler(
        new Request(`https://brain.test${route.path}`, {
          method,
          headers: {
            origin,
            "content-type": "application/json",
            ...(admin ? { cookie: "session=admin" } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        { remoteAddress: "127.0.0.1" },
      );
    };
    const pause = { action: "pause", revision: 0 };
    expect(await lost.enabled()).toBe(true);
    expect((await request(lost, pause)).status).toBe(403);
    expect((await request(main, undefined, undefined, false)).status).toBe(403);
    expect((await request(main, pause, "https://other.test")).status).toBe(403);
    expect((await request(main, { ...pause, package: "other" })).status).toBe(
      400,
    );
    expect(await sending.enabled()).toBe(true);
    const change = await Promise.all([
      request(main, pause),
      request(sending, pause),
    ]);
    expect(change.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await sending.enabled()).toBe(false);
    expect(await lost.enabled()).toBe(false);
    expect(await gate(worker, "w".repeat(32)).enabled()).toBe(false);
    expect(
      await gate(worker, key, {
        surface: { ...surface, id: "faq-capture" },
      }).enabled(),
    ).toBe(true);
    const operator = gate(worker, key, { policy: undefined });
    expect(operator.routes()).toEqual([]);
    expect(await operator.enabled()).toBe(true);
    const enable = { action: "enable", revision: 1 };
    expect(
      (await request(gate(web, key, { allowed: false }), enable)).status,
    ).toBe(403);
    expect(
      (await request(gate(web, key, { prerequisite: "No spaces" }), enable))
        .status,
    ).toBe(422);
    expect(await (await request(main)).json()).toEqual({
      management: "owner",
      enabled: false,
      revision: 1,
      scope: "public",
    });
    expect((await request(main, enable)).status).toBe(200);
    expect(await sending.enabled()).toBe(true);
    expect(await gate(worker, "w".repeat(32)).enabled()).toBe(false);
    expect(await lost.enabled()).toBe(false);
  } finally {
    web.close();
    worker.close();
    await rm(dir, { recursive: true, force: true });
  }
});
