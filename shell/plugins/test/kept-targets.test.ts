import { beforeEach, describe, expect, it, mock, spyOn } from "bun:test";
import type {
  AuthPrincipal,
  EntitySharingTarget,
  PeopleGroup,
} from "@brains/contracts";
import { baseEntitySchema } from "@brains/entity-service";
import { createTestEntityAdapter } from "@brains/entity-service/test";
import { PermissionService } from "@brains/templates";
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
  let permissions: PermissionService;
  let list: ReturnType<typeof mock<() => Promise<PeopleGroup[]>>>;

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
    permissions = new PermissionService({
      groupActions: { board: { note: ["update"] } },
    });
    list = mock(async () => groups);
    const shell = createMockShell();
    shell.getPermissionService = (): PermissionService => permissions;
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
      peopleGroups: { ...backend.peopleGroups, list },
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

  it("are the same for a guest: a Public account in the group", async () => {
    expect(await sharing.keptTargets(person("bob", "public"))).toEqual([
      minutes,
      plan,
    ]);
    expect(await sharing.groups(person("bob", "public"))).toEqual([
      { groupId: "board", name: "board" },
    ]);
    groups = [group("board", ["alice"])];
    expect(await sharing.keptTargets(person("bob", "public"))).toEqual([]);
    expect(await sharing.groups(person("bob", "public"))).toEqual([]);
  });

  it("are none for anyone but an active member who reads below an Admin", async () => {
    expect(await sharing.keptTargets(person("carol"))).toEqual([]);
    expect(await sharing.keptTargets(person("carol", "public"))).toEqual([]);
    // In the group, but read by role, or not reading at all.
    expect(await sharing.keptTargets(person("bob", "admin"))).toEqual([]);
    for (const level of ["trusted", "public"] as const) {
      const inactive = person("bob", level, "suspended");
      expect(await sharing.keptTargets(inactive)).toEqual([]);
      expect(await sharing.groups(inactive)).toEqual([]);
    }
  });

  it("are apart from the groups a right to act is asked of", async () => {
    const reads = (): number => list.mock.calls.length;
    // While nothing is granted to a group, nobody's memberships are read.
    const granting = spyOn(permissions, "hasGroupActions");
    granting.mockReturnValue(false);
    expect(await sharing.memberGroupNames(person("alice"))).toEqual([]);
    expect(reads()).toBe(0);
    granting.mockRestore();

    expect(await sharing.memberGroupNames(person("alice"))).toEqual([
      "board",
      "staff",
    ]);
    // An Admin is in the groups they are in, not in every one.
    expect(await sharing.memberGroupNames(person("bob", "admin"))).toEqual([
      "board",
    ]);
    // What a group may do holds for a guest in it.
    expect(await sharing.memberGroupNames(person("bob", "public"))).toEqual([
      "board",
    ]);
    for (const other of [
      person("carol"),
      person("carol", "public"),
      person("bob", "trusted", "suspended"),
      person("bob", "public", "suspended"),
    ])
      expect(await sharing.memberGroupNames(other)).toEqual([]);
    // Read at each call.
    groups = [];
    expect(await sharing.memberGroupNames(person("alice"))).toEqual([]);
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
