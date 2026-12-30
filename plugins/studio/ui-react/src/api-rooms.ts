import {
  roomDoorChangeContract,
  roomDoorsContract,
  type RoomDoorChangeInput,
  type RoomDoorChanged,
  type RoomDoorsView,
  roomFileSendContract,
  roomPageSchema,
  spaceNoticeContentSchema,
  type SpaceNoticeContent,
  roomActivityContract,
  type RoomActivityInput,
  type RoomActivityView,
  roomSendContract,
  roomReadersContract,
  roomsListContract,
  roomWaitContract,
  roomAddContract,
  roomOpenContract,
  type RoomInvitationInput,
  type RoomInvitedView,
  type RoomLeaveInput,
  type RoomWithdrawInput,
  type RoomOpenedView,
  type RoomAddInput,
  type RoomOpenInput,
  type RoomsView,
  type RoomPageView,
  type RoomEntry,
  type RoomReadersView,
  type RoomMissedInput,
  type RoomSeenInput,
  type RoomSendInput,
  type RoomMarkInput,
  roomMarkContract,
} from "@brains/contracts";
import {
  roomNoteLinksSchema,
  type RoomNoteLink,
} from "../../src/room-notes-contract";
import {
  roomAssignmentView,
  type AssignmentUpdate,
  type RoomAssignmentAction,
  type AssignmentOrigin,
  type RoomAssignmentView,
} from "../../src/room-assignment-contract";
import {
  roomMissedAnswerSchema,
  type RoomMissedAnswer,
} from "../../src/room-missed";
import {
  preferenceSchema,
  type RoomPreference,
} from "../../src/room-preference-contract";
import {
  planView,
  type PlanView,
  type PlanAction,
} from "../../src/room-plan-contract";
import type { RequestAction } from "../../src/chat-request";
import {
  styleResult,
  type StyleResult,
  type StyleRequest,
} from "../../src/review-style";
import {
  reviewView,
  type ReviewView,
  type ReviewInput,
} from "../../src/room-review-contract";
import type { StudioRequests } from "./api-request";

/** The rooms people talk in: who is in them, what is said and what is agreed. */
export class StudioRoomsApi {
  private readonly requests: StudioRequests;

  constructor(requests: StudioRequests) {
    this.requests = requests;
  }

  async reviewRoom(
    expectedUserId: string,
    roomId: string,
    review: ReviewInput,
    signal: AbortSignal,
  ): Promise<ReviewView> {
    return reviewView.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-review"),
        { expectedUserId, roomId, review },
        { signal },
      ),
    );
  }
  async reviewStyle(
    expectedUserId: string,
    plan: StyleRequest,
  ): Promise<StyleResult> {
    return styleResult.parse(
      await this.requests.sendJson<unknown>(this.requests.path("room-plan"), {
        expectedUserId,
        plan,
      }),
    );
  }
  async roomPlan(
    expectedUserId: string,
    plan: PlanAction | RequestAction,
  ): Promise<PlanView> {
    return planView.parse(
      await this.requests.sendJson<unknown>(this.requests.path("room-plan"), {
        expectedUserId,
        plan,
      }),
    );
  }

  /** The rooms this person talks in; none in a brain that carries none. */
  async listRooms(): Promise<
    RoomsView & {
      owner?: string | undefined;
      preferences?: RoomPreference[] | null | undefined;
    }
  > {
    const raw = await this.requests.requestJson<{
      owner?: unknown;
      preferences?: unknown;
    }>(this.requests.path("rooms"));
    const rooms = roomsListContract.response.parse(raw);
    if (typeof raw.owner !== "string") return rooms;
    return {
      ...rooms,
      owner: raw.owner,
      preferences:
        preferenceSchema.array().safeParse(raw.preferences).data ?? null,
    };
  }
  async savePreference(
    expectedUserId: string,
    preference: RoomPreference,
  ): Promise<RoomPreference> {
    return preferenceSchema.parse(
      await this.requests.sendJson<unknown>(this.requests.path("rooms"), {
        expectedUserId,
        preference,
      }),
    );
  }

  /** Who can be in a room about an entry. */
  async roomReaders(about: RoomEntry): Promise<RoomReadersView> {
    const query = new URLSearchParams({
      type: about.entityType,
      id: about.entityId,
    });
    return roomReadersContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`room-readers?${query}`),
      ),
    );
  }

  /** Open a room or the chat with someone; answers where it is. */
  async openRoom(input: RoomOpenInput): Promise<RoomOpenedView> {
    return roomOpenContract.response.parse(
      await this.requests.sendJson<unknown>(this.requests.path("rooms"), input),
    );
  }

  async addToRoom(input: RoomAddInput): Promise<RoomInvitedView> {
    return roomAddContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-people"),
        input,
      ),
    );
  }

  async leaveRoom(input: RoomLeaveInput): Promise<void> {
    await this.requests.sendJson<unknown>(
      this.requests.path("room-leave"),
      input,
    );
  }

  async withdrawInvitation(input: RoomWithdrawInput): Promise<void> {
    await this.requests.sendJson<unknown>(
      this.requests.path("room-withdraw"),
      input,
    );
  }

  /** Come into another team's room with some of the team, or decline. */
  async answerRoomInvitation(input: RoomInvitationInput): Promise<void> {
    await this.requests.sendJson<unknown>(
      this.requests.path("room-invitation"),
      input,
    );
  }

  /** What the room is or can be connected to. */
  async roomDoors(roomId: string): Promise<RoomDoorsView> {
    const query = new URLSearchParams({ room: roomId });
    return roomDoorsContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`room-doors?${query}`),
      ),
    );
  }

  async changeRoomDoor(input: RoomDoorChangeInput): Promise<RoomDoorChanged> {
    return roomDoorChangeContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-doors"),
        input,
      ),
    );
  }

  /** The notes made from what someone said in a room. */
  async roomNotesOf(roomId: string, name: string): Promise<RoomNoteLink[]> {
    const query = new URLSearchParams({ room: roomId, name });
    return roomNoteLinksSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`room-notes?${query}`),
      ),
    ).notes;
  }

  async undoRoomPickup(
    roomId: string,
    messageId: string,
    value: string,
    before?: string,
  ): Promise<SpaceNoticeContent> {
    return spaceNoticeContentSchema.parse(
      await this.requests.sendJson<unknown>(this.requests.path("room-pickup"), {
        roomId,
        messageId,
        value,
        before,
      }),
    );
  }

  async readRoom(
    roomId: string,
    page: { before?: string | undefined },
    signal?: AbortSignal,
  ): Promise<RoomPageView> {
    const query = new URLSearchParams({ room: roomId });
    if (page.before) query.set("before", page.before);
    return roomPageSchema.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`room-messages?${query}`),
        {
          ...(signal && { signal }),
        },
      ),
    );
  }

  /** Resolves when the room has news since `seen`, or after a while. */
  async waitForRoom(
    roomId: string,
    seen: string | undefined,
    signal: AbortSignal,
  ): Promise<string> {
    const query = new URLSearchParams({ room: roomId, ...(seen && { seen }) });
    return roomWaitContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path(`room-news?${query}`),
        {
          signal,
        },
      ),
    ).seen;
  }

  async shareAssignment(
    roomId: string,
    expectedUserId: string,
    update: AssignmentUpdate,
  ): Promise<string> {
    return roomSendContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-assignment-update"),
        {
          roomId,
          expectedUserId,
          update,
        },
      ),
    ).messageId;
  }
  async roomAssignment(
    roomId: string,
    expectedUserId: string,
    assignment: RoomAssignmentAction,
    origin?: AssignmentOrigin,
  ): Promise<RoomAssignmentView> {
    return roomAssignmentView.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-assignment"),
        {
          roomId,
          expectedUserId,
          assignment,
          origin,
        },
      ),
    );
  }

  async missedInRoom(
    input: RoomMissedInput,
    signal: AbortSignal,
  ): Promise<RoomMissedAnswer> {
    return roomMissedAnswerSchema.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-missed"),
        input,
        { signal },
      ),
    );
  }

  async roomActivity(input: RoomActivityInput): Promise<RoomActivityView[]> {
    return roomActivityContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-activity"),
        input,
      ),
    );
  }

  async markRoomSeen(input: RoomSeenInput): Promise<void> {
    await this.requests.sendJson<unknown>(
      this.requests.path("room-seen"),
      input,
    );
  }

  async markInRoom(input: RoomMarkInput): Promise<string> {
    return roomMarkContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-messages"),
        input,
      ),
    ).messageId;
  }

  async sendToRoom(message: RoomSendInput): Promise<string> {
    return roomSendContract.response.parse(
      await this.requests.sendJson<unknown>(
        this.requests.path("room-messages"),
        message,
      ),
    ).messageId;
  }

  async sendRoomFile(input: {
    roomId: string;
    sendId: string;
    file: File;
  }): Promise<string> {
    const form = new FormData();
    form.set("room", input.roomId);
    form.set("sendId", input.sendId);
    form.set("file", input.file);
    return roomFileSendContract.response.parse(
      await this.requests.requestJson<unknown>(
        this.requests.path("room-files"),
        {
          method: "POST",
          body: form,
        },
      ),
    ).messageId;
  }

  /** Where the browser finds the file of a message. */
  roomFileUrl(roomId: string, messageId: string): string {
    const query = new URLSearchParams({ room: roomId, message: messageId });
    return this.requests.path(`room-file?${query}`);
  }
}
