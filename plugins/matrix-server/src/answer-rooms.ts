import {
  doorSpeakerContract,
  roomActivityContract,
  roomAddContract,
  roomFileContract,
  roomFileSendContract,
  roomGroupContract,
  roomInvitationContract,
  roomLeaveContract,
  roomMarkContract,
  roomMissedContract,
  roomOpenContract,
  roomReadContract,
  roomReadersContract,
  roomSeenContract,
  roomSendContract,
  roomsListContract,
  roomWaitContract,
  roomWithdrawContract,
} from "@brains/contracts";
import {
  SYSTEM_CHANNELS,
  type AuthBackend,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { DoorAccounts } from "./doors/door-accounts";
import type { DoorStore } from "./doors/door-store";
import { speakerIn } from "./doors/room-doors";
import { allInGroup } from "./group-rooms";
import type { PersonAccounts } from "./person-accounts";
import type { TeamRoomKeeper } from "./team-room-keeper";
import type { TeamRooms } from "./team-rooms";
import type { VisitingTeams } from "./visiting-teams";

export interface AnswerRoomsInput {
  runtime: Pick<ServiceRuntime, "answer" | "listen">;
  auth: Pick<AuthBackend, "listUsers" | "peopleGroups">;
  rooms: TeamRooms;
  visiting: VisitingTeams;
  keeper: TeamRoomKeeper;
  /** The project each room made for one belongs to, by room. */
  projectRooms: { get(roomId: string): Promise<string | null> };
  doorStore: DoorStore;
  doorAccounts: DoorAccounts;
  teamMember: PersonAccounts["teamMember"];
}

/** Answer what Studio and the brain's chat ask about the team's rooms. */
export function answerRooms(input: AnswerRoomsInput): void {
  const {
    runtime,
    auth,
    rooms,
    visiting,
    keeper,
    projectRooms,
    doorStore,
    doorAccounts,
    teamMember,
  } = input;
  runtime.answer(roomFileSendContract, async ({ request }) => ({
    messageId: await rooms.sendFile(request),
  }));
  runtime.answer(roomFileContract, async ({ request }) => ({
    file: await rooms.file(request),
  }));
  runtime.answer(roomActivityContract, ({ request }) =>
    rooms.activity(request),
  );
  runtime.answer(roomSeenContract, async ({ request }) => {
    await rooms.seen(request);
    return { marked: true as const };
  });
  runtime.answer(roomsListContract, ({ request }) =>
    rooms.list(request.userId),
  );
  runtime.answer(doorSpeakerContract, async ({ request }) => {
    const speaker = await speakerIn(doorStore, doorAccounts, request);
    return speaker ? { speaker } : {};
  });
  runtime.answer(roomGroupContract, async ({ request }) => {
    const groupId = keeper.groupRooms().get(request.roomId);
    const present = request.present.filter((id) => !doorAccounts.isOurs(id));
    const accounts = {
      doorAccounts: request.present.filter((id) => doorAccounts.isOurs(id)),
    };
    if (!groupId) {
      if (keeper.everyone()?.roomId === request.roomId)
        return { ...accounts, kept: true };
      const projectPickupId = await projectRooms.get(request.roomId);
      return projectPickupId
        ? { ...accounts, kept: true, projectPickupId }
        : { ...accounts, kept: false };
    }
    // Read anew: the room may be a moment behind the group.
    const [groups, users] = await Promise.all([
      auth.peopleGroups.list(),
      auth.listUsers(),
    ]);
    const group = groups.find(({ id }) => id === groupId);
    const members = await Promise.all(users.map(teamMember));
    return group?.hasRoom && allInGroup(group, members, present)
      ? { ...accounts, groupId, kept: true }
      : { ...accounts, kept: false };
  });
  runtime.answer(roomOpenContract, ({ request }) => rooms.open(request));
  runtime.answer(roomInvitationContract, async ({ request }) => {
    await visiting.answer(request);
    return { answered: true as const };
  });
  runtime.answer(roomReadersContract, ({ request }) => rooms.readers(request));
  runtime.answer(roomAddContract, ({ request }) => rooms.add(request));
  runtime.answer(roomLeaveContract, async ({ request }) => {
    await rooms.leave(request);
    return { left: true as const };
  });
  runtime.answer(roomWithdrawContract, async ({ request }) => {
    await rooms.withdraw(request);
    return { withdrawn: true as const };
  });
  runtime.answer(roomReadContract, ({ request }) => rooms.read(request));
  runtime.answer(roomMissedContract, ({ request }) => rooms.missed(request));
  runtime.answer(roomMarkContract, async ({ request }) => ({
    messageId: await rooms.mark(request),
  }));
  runtime.answer(roomSendContract, async ({ request }) => ({
    messageId: await rooms.send(request),
  }));
  runtime.answer(roomWaitContract, async ({ request }) => ({
    seen: await rooms.wait(request),
  }));
  runtime.listen(SYSTEM_CHANNELS.shuttingDown, () => rooms.close(), {
    mode: "observe",
  });
}
