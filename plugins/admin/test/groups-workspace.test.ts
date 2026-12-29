import type { Plugin } from "@brains/plugins";
import { afterEach, describe, expect, it } from "bun:test";
import { peopleChangedChannel } from "@brains/contracts";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";

import {
  actionRequest,
  administrationTab,
  adminActor,
  captureAdminWorkspaces,
  findAction,
  resultField,
} from "./studio-workspace-test-helpers";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of authPlugins.splice(0)) await plugin.shutdown?.();
});

describe("Administration Groups tab", () => {
  it("creates a group, says what joining and leaving it means, and deletes it", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-groups-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
    await service.initialize();
    const admin = await service.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const chloe = await service.createUser({
      displayName: "Chloe Reader",
      role: "public",
    });
    let announced = 0;
    shell.getMessageBus().subscribe(peopleChangedChannel.name, async () => {
      announced += 1;
      return { success: true };
    });
    const actor = {
      ...adminActor,
      userId: admin.userId,
      actor: { kind: "user" as const, userId: admin.userId },
    };
    const workspace = administrationTab(
      await captureAdminWorkspaces(shell),
      "groups",
    );
    const run = async (
      action: unknown,
      input: Record<string, unknown>,
    ): Promise<string> => {
      const prepared = await workspace.actionHandler?.(
        actionRequest(action, input, { mode: "prepare" }),
        actor,
      );
      const token = resultField(prepared, "token");
      if (typeof token !== "string") throw new Error("Expected a token");
      await workspace.actionHandler?.(
        actionRequest(action, input, { mode: "execute", token }),
        actor,
      );
      return JSON.stringify(prepared);
    };

    const empty = await workspace.dataProvider(actor, {});
    expect(JSON.stringify(empty)).toContain("No groups yet.");
    // A new group reads nothing, so creating one asks nothing.
    await workspace.actionHandler?.(
      actionRequest(findAction(empty, "New group"), { name: "Board" }),
      actor,
    );
    const [board] = await service.peopleGroups.list();
    if (!board) throw new Error("Expected the Board group");
    expect(board).toMatchObject({ name: "Board", memberPersonIds: [] });

    const open = await workspace.dataProvider(actor, { selected: board.id });
    expect(JSON.stringify(open)).toContain("No members yet");
    const member = { groupId: board.id, userId: chloe.userId };
    expect(await run(findAction(open, "Add to group"), member)).toContain(
      "Add Chloe Reader to Board? They can read everything already shared with Board, and whatever is shared with it later.",
    );
    expect((await service.peopleGroups.list())[0]?.memberPersonIds).toEqual([
      chloe.personId,
    ]);

    const joined = await workspace.dataProvider(actor, { selected: board.id });
    // Nothing is offered that this brain cannot give.
    expect(JSON.stringify(joined)).not.toContain("Give it a room");
    shell.getMessageBus().subscribe("rooms:list", async () => ({
      success: true,
      data: { rooms: [], people: [], teams: [], invitations: [] },
    }));
    const offered = await workspace.dataProvider(actor, { selected: board.id });
    const group = { groupId: board.id };
    expect(await run(findAction(offered, "Give it a room"), group)).toContain(
      "Open a room for Board? Its members with a Trusted or Admin account are in it, and it follows who joins or leaves the group.",
    );
    expect((await service.peopleGroups.list())[0]?.hasRoom).toBe(true);
    const roomed = await workspace.dataProvider(actor, { selected: board.id });
    expect(await run(findAction(roomed, "Let the room go"), group)).toContain(
      "Let the room of Board go? The people in it keep it as a room of their own, and it no longer follows the group.",
    );
    expect((await service.peopleGroups.list())[0]?.hasRoom).toBe(false);
    expect(JSON.stringify(joined)).toContain("1 member");
    expect(JSON.stringify(joined)).toContain("Chloe Reader");
    expect(
      await run(findAction(joined, "Remove from group"), member),
    ).toContain(
      "Remove Chloe Reader from Board? They stop reading what is shared with Board, unless it is also shared with them directly.",
    );
    expect((await service.peopleGroups.list())[0]?.memberPersonIds).toEqual([]);

    expect(
      await run(findAction(joined, "Delete group"), { groupId: board.id }),
    ).toContain(
      "Delete Board? Its members stop reading everything shared with the group.",
    );
    expect(await service.peopleGroups.list()).toEqual([]);
    // Created, joined, given a room, let it go, left, deleted.
    expect(announced).toBe(6);
  });
});
