import { beforeEach, describe, expect, it } from "bun:test";
import type {
  AuthPrincipal,
  EntitySharingTarget,
  PeopleGroup,
} from "@brains/contracts";
import { baseEntitySchema } from "@brains/entity-service";
import { createTestEntityAdapter } from "@brains/entity-service/test";
import { z } from "@brains/utils/zod";
import {
  defineServicePlugin,
  instantiatePluginPackageDefinition,
  serviceRuntime,
  type ServiceRuntime,
} from "../src";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";
import { createMockShell } from "../src/test/mock-shell";

/** The one service that hosts record sharing, over a stubbed auth backend. */
describe("the kept records a person's reads may admit", () => {
  type Sharing = ReturnType<ServiceRuntime["entitySharing"]>;
  let sharing: Sharing;
  let groups: PeopleGroup[];
  let grants: Record<string, EntitySharingTarget[]>;
  let duringRead: () => void;

  const target = (
    entityType: string,
    entityId: string,
  ): EntitySharingTarget => ({
    entityType,
    entityId,
    sharingKey: crypto.randomUUID(),
  });
  const minutes = target("note", "minutes");
  const budget = target("note", "budget");
  const plan = target("post", "plan");
  const prompt = target("prompt", "house-style");
  const unloaded = target("retired-type", "old");

  const person = (
    personId: string,
    permissionLevel: AuthPrincipal["permissionLevel"] = "trusted",
    status: AuthPrincipal["status"] = "active",
  ): AuthPrincipal => ({
    userId: `user-${personId}`,
    personId,
    displayName: personId,
    role: permissionLevel,
    status,
    permissionLevel,
    isAnchor: false,
  });
  const group = (id: string, memberPersonIds: string[]): PeopleGroup => ({
    id,
    name: id,
    memberPersonIds,
    hasRoom: false,
  });

  beforeEach(async () => {
    groups = [group("board", ["alice", "bob"]), group("staff", ["alice"])];
    grants = {
      board: [minutes, plan, prompt, unloaded],
      staff: [minutes, budget],
    };
    duringRead = (): void => {};
    const shell = createMockShell();
    const registry = shell.getEntityRegistry();
    for (const type of ["note", "post"])
      registry.registerEntityType(
        type,
        baseEntitySchema,
        createTestEntityAdapter(type, { hasBody: true }),
      );
    registry.registerEntityType(
      "prompt",
      baseEntitySchema,
      createTestEntityAdapter("prompt", { hasBody: true }),
      { classification: "system" },
    );
    const backend = createMockAuthBackend();
    shell.getAuthRegistry().bindBackend({
      ...backend,
      entityReadGrants: {
        ...backend.entityReadGrants,
        forGroup: async (groupId) => {
          duringRead();
          return (grants[groupId] ?? []).map((one, index) => ({
            ...one,
            grantId: `${groupId}-${index}`,
          }));
        },
      },
      peopleGroups: { ...backend.peopleGroups, list: async () => groups },
    });
    let runtime: ServiceRuntime | undefined;
    const [plugin] = instantiatePluginPackageDefinition(
      defineServicePlugin(
        { id: "studio", config: z.object({}) },
        {
          subscriptions: (context) => {
            runtime = serviceRuntime(context);
            return [];
          },
        },
      ),
      {},
      { name: "@brains/studio", version: "0.1.0" },
      { pluginId: "studio" },
    );
    if (!plugin) throw new Error("No plugin");
    await plugin.register(shell);
    if (!runtime) throw new Error("No runtime");
    sharing = runtime.entitySharing();
  });

  it("are what a member's groups are given, without the grant's own ID", async () => {
    expect(await sharing.keptTargets(person("bob"))).toEqual([minutes, plan]);
  });

  it("name a record given to two groups once", async () => {
    expect(await sharing.keptTargets(person("alice"))).toEqual([
      minutes,
      plan,
      budget,
    ]);
  });

  it("can be of one type", async () => {
    const alice = person("alice");
    expect(await sharing.keptTargets(alice, "note")).toEqual([minutes, budget]);
    expect(await sharing.keptTargets(alice, "post")).toEqual([plan]);
    // A type that never reaches a reader stays out when asked for by name.
    expect(await sharing.keptTargets(alice, "prompt")).toEqual([]);
  });

  it("are none for anyone but an active Trusted member", async () => {
    expect(await sharing.keptTargets(person("carol"))).toEqual([]);
    // In the group, but read by role, or not reading at all.
    expect(await sharing.keptTargets(person("bob", "admin"))).toEqual([]);
    expect(await sharing.keptTargets(person("bob", "public"))).toEqual([]);
    expect(
      await sharing.keptTargets(person("bob", "trusted", "suspended")),
    ).toEqual([]);
  });

  it("end when someone leaves, even while they are being read", async () => {
    const bob = person("bob");
    expect(await sharing.keptTargets(bob)).not.toEqual([]);
    duringRead = (): void => {
      groups = [group("board", ["alice"])];
    };
    expect(await sharing.keptTargets(bob)).toEqual([]);
    duringRead = (): void => {};
    expect(await sharing.keptTargets(bob)).toEqual([]);
  });
});
