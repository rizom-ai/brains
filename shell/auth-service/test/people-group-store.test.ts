import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthAuditStore } from "../src/audit-store";
import { EntityReadGrantStore } from "../src/entity-read-grant-store";
import { PeopleGroupStore } from "../src/people-group-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import type { AuthUser } from "../src/runtime-schema";
import { AuthUserStore } from "../src/user-store";

const target = {
  entityType: "note",
  entityId: "budget",
  sharingKey: randomUUID(),
};

describe("people groups and the records shared with them", () => {
  let dir: string;
  let database: AuthRuntimeDatabase;
  let groups: PeopleGroupStore;
  let grants: EntityReadGrantStore;
  let users: AuthUserStore;
  let admin: AuthUser;
  let anna: AuthUser;
  let chloe: AuthUser;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "people-groups-"));
    database = new AuthRuntimeDatabase({ storageDir: dir });
    await database.start();
    users = new AuthUserStore(database.db);
    admin = await users.ensureFirstAdminUser({ displayName: "Admin" });
    anna = await users.createUser({ displayName: "Anna", role: "public" });
    chloe = await users.createUser({ displayName: "Chloe", role: "public" });
    groups = new PeopleGroupStore(database.db);
    grants = new EntityReadGrantStore(database.db);
  });
  afterEach(async () => {
    await database.stop();
    await rm(dir, { recursive: true, force: true });
  });

  const board = async (): Promise<string> => {
    const { id } = await groups.apply(admin.id, {
      action: "create",
      name: "Board",
    });
    await groups.apply(admin.id, {
      action: "add-member",
      groupId: id,
      personId: anna.personId,
    });
    return id;
  };
  const share = (
    groupId: string,
    operationId = "share",
  ): ReturnType<EntityReadGrantStore["apply"]> =>
    grants.apply(admin.id, {
      ...target,
      action: "grant-group",
      operationId,
      groupId,
    });

  test("only an active Admin manages groups, and a name is used once", async () => {
    await expect(
      groups.apply(anna.id, { action: "create", name: "Board" }),
    ).rejects.toThrow("active Admin");
    const groupId = await board();
    await expect(
      groups.apply(admin.id, { action: "create", name: " board " }),
    ).rejects.toThrow("already a group named");
    await expect(
      groups.apply(anna.id, {
        action: "add-member",
        groupId,
        personId: chloe.personId,
      }),
    ).rejects.toThrow("active Admin");
    const invited = await users.createUser({
      displayName: "Waiting",
      status: "invited",
    });
    await expect(
      groups.apply(admin.id, {
        action: "add-member",
        groupId,
        personId: invited.personId,
      }),
    ).rejects.toThrow("active account");
    await groups.apply(admin.id, { action: "create", name: "Advisors" });
    expect(await groups.list()).toEqual([
      {
        id: expect.any(String),
        name: "Advisors",
        memberPersonIds: [],
        hasRoom: false,
      },
      {
        id: groupId,
        name: "Board",
        memberPersonIds: [anna.personId],
        hasRoom: false,
      },
    ]);
  });

  test("an Admin gives a group a room and lets it go, recorded once", async () => {
    const groupId = await board();
    const room = { action: "set-room" as const, groupId, hasRoom: true };
    await expect(groups.apply(anna.id, room)).rejects.toThrow("active Admin");
    expect((await groups.apply(admin.id, room)).hasRoom).toBe(true);
    await groups.apply(admin.id, room);
    expect((await groups.list())[0]).toMatchObject({ hasRoom: true });
    await groups.apply(admin.id, { ...room, hasRoom: false });
    expect((await groups.list())[0]).toMatchObject({ hasRoom: false });
    const recorded = (await new AuthAuditStore(database.db).list()).filter(
      ({ action }) => action.startsWith("auth.people_group.room"),
    );
    expect(recorded.map(({ action }) => action).sort()).toEqual([
      "auth.people_group.room_given",
      "auth.people_group.room_released",
    ]);
  });

  test("what is shared with a group is known without going through a member", async () => {
    const groupId = await board();
    expect(await grants.forGroup(groupId)).toEqual([]);
    const { grantId } = await share(groupId);
    expect(await grants.forGroup(groupId)).toEqual([{ ...target, grantId }]);
    expect(await grants.forGroup("grp_other")).toEqual([]);
  });

  const settle = (
    names: string[],
    sharingKey: string | null = target.sharingKey,
  ): Promise<void> =>
    grants.settleGroups("record-groups", { ...target, sharingKey }, names);

  test("a record's group grants follow the groups it names", async () => {
    const boardId = await board();
    const { id: financeId } = await groups.apply(admin.id, {
      action: "create",
      name: "Finance",
    });
    // Whatever the case; a name no group has yet gives nobody access.
    await settle(["board", "Later"]);
    await settle(["board", "Later"]);
    expect(await grants.forGroup(boardId)).toMatchObject([target]);
    expect(await grants.forPerson(anna.personId)).toHaveLength(1);
    expect(await grants.forPerson(chloe.personId)).toEqual([]);

    await settle(["Finance"]);
    expect(await grants.forGroup(boardId)).toEqual([]);
    expect(await grants.forGroup(financeId)).toMatchObject([target]);

    await settle([]);
    expect(await grants.forGroup(financeId)).toEqual([]);
    const audit = await new AuthAuditStore(database.db).list();
    expect(
      audit
        .filter(({ action }) => action.startsWith("auth.entity_read"))
        .map(({ action, actorUserId, metadata }) => [
          action,
          actorUserId ?? null,
          metadata,
        ])
        .reverse(),
    ).toEqual(
      [
        ["auth.entity_read.granted", boardId],
        ["auth.entity_read.revoked", boardId],
        ["auth.entity_read.granted", financeId],
        ["auth.entity_read.revoked", financeId],
      ].map(([action, groupId]) => [
        action,
        null,
        { groupId, serviceId: "record-groups" },
      ]),
    );
  });

  test("a new instance of a record takes its group grants over, and no one's own", async () => {
    const boardId = await board();
    await settle(["Board"]);
    await grants.apply(admin.id, {
      action: "grant",
      ...target,
      operationId: "person",
      personId: chloe.personId,
    });
    const next = randomUUID();
    await settle(["Board"], next);
    expect(await grants.forGroup(boardId)).toMatchObject([
      { ...target, sharingKey: next },
    ]);
    // Bound to the instance it was given for, and left to end with it.
    expect(await grants.forPerson(chloe.personId)).toMatchObject([target]);

    // Without an instance to bind to, nothing is granted and what was ends.
    await settle(["Board"], null);
    expect(await grants.forGroup(boardId)).toEqual([]);
    expect(await grants.forPerson(chloe.personId)).toHaveLength(1);
  });

  test("a member keeps a record for their own group; anyone else is refused", async () => {
    const groupId = await board();
    await expect(
      grants.keepForGroup(chloe.id, groupId, target),
    ).rejects.toThrow("member of the group");
    expect(await grants.forGroup(groupId)).toEqual([]);
    await grants.keepForGroup(anna.id, groupId, target);
    await grants.keepForGroup(anna.id, groupId, target);
    expect(await grants.forGroup(groupId)).toMatchObject([target]);
    // An Admin keeps for any group, a member or not.
    const other = { ...target, entityId: "minutes" };
    await grants.keepForGroup(admin.id, groupId, other);
    expect(await grants.forGroup(groupId)).toHaveLength(2);
    await expect(
      grants.keepForGroup(anna.id, "grp_gone", target),
    ).rejects.toThrow("member of the group");
    await users.updateUserStatus(anna.id, "suspended");
    await expect(
      grants.keepForGroup(anna.id, groupId, { ...target, entityId: "late" }),
    ).rejects.toThrow("member of the group");
    const audit = await new AuthAuditStore(database.db).list();
    expect(
      audit
        .filter(({ action }) => action === "auth.entity_read.granted")
        .map(({ actorUserId, metadata }) => [actorUserId, metadata]),
    ).toEqual([
      // Newest first.
      [admin.id, { groupId }],
      [anna.id, { groupId }],
    ]);
  });

  test("membership changes are recorded once and repeat safely", async () => {
    const groupId = await board();
    const add = {
      action: "add-member" as const,
      groupId,
      personId: anna.personId,
    };
    expect(await groups.apply(admin.id, add)).toEqual({
      id: groupId,
      name: "Board",
      memberPersonIds: [anna.personId],
      hasRoom: false,
    });
    const remove = { ...add, action: "remove-member" as const };
    expect((await groups.apply(admin.id, remove)).memberPersonIds).toEqual([]);
    await groups.apply(admin.id, remove);
    await groups.apply(admin.id, { action: "delete", groupId });
    await expect(groups.apply(admin.id, add)).rejects.toThrow(
      "Group not found",
    );
    expect(await groups.list()).toEqual([]);
    const audit = await new AuthAuditStore(database.db).list();
    // One event per change: the repeated add and remove recorded nothing.
    expect(audit.map((event) => event.action).sort()).toEqual([
      "auth.people_group.created",
      "auth.people_group.deleted",
      "auth.people_group.member_added",
      "auth.people_group.member_removed",
    ]);
  });

  test("a record shared with a group reaches whoever is in it now", async () => {
    const groupId = await board();
    const { grantId } = await share(groupId);
    const held = async (user: AuthUser): Promise<string | undefined> => {
      const [grant, ...rest] = await grants.forPerson(user.personId);
      expect(rest).toEqual([]);
      if (grant) expect(grant).toEqual({ ...target, grantId: grant.grantId });
      return grant?.grantId;
    };
    const annas = await held(anna);
    expect(annas).toStartWith(`${grantId}.`);
    expect(await held(chloe)).toBeUndefined();
    expect(await grants.readers(admin.id, target)).toEqual([
      { id: grantId, groupId },
    ]);

    // Chloe joins later and reads what Board was already given.
    await groups.apply(admin.id, {
      action: "add-member",
      groupId,
      personId: chloe.personId,
    });
    const chloes = await held(chloe);
    expect(chloes).toStartWith(`${grantId}.`);
    expect(chloes).not.toBe(annas);

    await groups.apply(admin.id, {
      action: "remove-member",
      groupId,
      personId: anna.personId,
    });
    expect(await held(anna)).toBeUndefined();
    // Rejoining is a new stay: nothing kept under the earlier ID returns.
    await groups.apply(admin.id, {
      action: "add-member",
      groupId,
      personId: anna.personId,
    });
    const rejoined = await held(anna);
    expect(rejoined).toStartWith(`${grantId}.`);
    expect(rejoined).not.toBe(annas);

    await users.updateUserStatus(chloe.id, "suspended");
    expect(await grants.forPerson(chloe.personId)).toEqual([]);
  });

  test("sharing with a group repeats safely and needs a real group", async () => {
    const groupId = await board();
    const first = await share(groupId, "a");
    expect(first).toMatchObject({ changed: true, replayed: false });
    expect(await share(groupId, "b")).toMatchObject({
      grantId: first.grantId,
      changed: false,
    });
    expect(await share(groupId, "a")).toEqual({ ...first, replayed: true });
    await expect(share("missing", "c")).rejects.toThrow("Group not found");
  });

  test("a person named directly and through a group has one grant per record", async () => {
    const groupId = await board();
    const viaGroup = await share(groupId);
    const direct = await grants.apply(admin.id, {
      ...target,
      action: "grant",
      operationId: "direct",
      personId: anna.personId,
    });
    expect(await grants.forPerson(anna.personId)).toEqual([
      { ...target, grantId: direct.grantId },
    ]);
    await grants.apply(admin.id, {
      ...target,
      action: "revoke",
      operationId: "end-direct",
      grantId: direct.grantId,
    });
    expect(await grants.forPerson(anna.personId)).toEqual([
      { ...target, grantId: expect.stringContaining(viaGroup.grantId) },
    ]);
  });

  test("ending a group's access, or the group, ends it for every member", async () => {
    const groupId = await board();
    const { grantId } = await share(groupId);
    const revoked = await grants.apply(admin.id, {
      ...target,
      action: "revoke",
      operationId: "end",
      grantId,
    });
    expect(revoked.changed).toBe(true);
    expect(await grants.forPerson(anna.personId)).toEqual([]);

    await share(groupId, "again");
    expect(await grants.forPerson(anna.personId)).toHaveLength(1);
    await groups.apply(admin.id, { action: "delete", groupId });
    expect(await grants.forPerson(anna.personId)).toEqual([]);
    expect(await grants.readers(admin.id, target)).toEqual([]);
  });

  test("an editor's audience check changes when the group gains a reader", async () => {
    const groupId = await board();
    expect(await grants.audience(target, "restricted")).toBeNull();
    await share(groupId);
    const before = await grants.audience(target, "restricted");
    expect(before).toEqual(expect.any(String));
    await groups.apply(admin.id, {
      action: "add-member",
      groupId,
      personId: chloe.personId,
    });
    const after = await grants.audience(target, "restricted");
    expect(after).toEqual(expect.any(String));
    expect(after).not.toBe(before);
    // A member who already reads the record by role adds no one.
    await groups.apply(admin.id, {
      action: "add-member",
      groupId,
      personId: admin.personId,
    });
    expect(await grants.audience(target, "restricted")).toBe(after);
  });
});
