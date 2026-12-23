import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  defineStudioWorkspace,
  workspaceActionOf,
  type OperatorCaller,
  type OperatorRegionBlock,
  type OperatorViewBlock,
} from "@brains/sdk/services";
import {
  roomsListContract,
  type PeopleGroup,
  type PeopleGroupOperation,
} from "@brains/contracts";
import { capitalize } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import {
  addGroupMember,
  createPeopleGroup,
  deletePeopleGroup,
  openGroupRoom,
  releaseGroupRoom,
  removeGroupMember,
  type GroupInputSchema,
  type GroupMemberSchema,
  type GroupNameSchema,
} from "./group-actions";
import { peopleQuerySchema, type SelectedSchema } from "./people-actions";
import {
  adminWorkspaceSource,
  announcePeople,
  mutationContext,
  requireAuthBackend,
  type AdminWorkspaceSource,
  type PreparedConfirmation,
  type StatusResultSchema,
  type Strict,
} from "./workspace-format";

type MemberSchema = Strict<{
  userId: z.ZodString;
  displayName: z.ZodString;
  role: z.ZodEnum<{ admin: "admin"; trusted: "trusted"; public: "public" }>;
  status: z.ZodEnum<{ active: "active"; suspended: "suspended" }>;
}>;
type GroupSchema = Strict<{
  groupId: z.ZodString;
  name: z.ZodString;
  members: z.ZodArray<MemberSchema>;
  hasRoom: z.ZodBoolean;
}>;
type GroupsDataSchema = Strict<{
  query: SelectedSchema;
  groups: z.ZodArray<GroupSchema>;
  people: z.ZodArray<Strict<{ userId: z.ZodString; displayName: z.ZodString }>>;
  /** Whether this brain has rooms to give. */
  offersRooms: z.ZodBoolean;
}>;
export type GroupsData = z.output<GroupsDataSchema>;

const memberSchema: MemberSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  role: z.enum(["admin", "trusted", "public"]),
  status: z.enum(["active", "suspended"]),
});
export const groupSchema: GroupSchema = z.strictObject({
  groupId: z.string(),
  name: z.string(),
  members: z.array(memberSchema),
  hasRoom: z.boolean(),
});
const groupsDataSchema: GroupsDataSchema = z.strictObject({
  query: peopleQuerySchema,
  groups: z.array(groupSchema),
  people: z.array(
    z.strictObject({ userId: z.string(), displayName: z.string() }),
  ),
  offersRooms: z.boolean(),
});

type StatusResult = z.output<StatusResultSchema>;

/** What the Groups tab and the agent's admin tools run, one place for both. */
export interface GroupHandlers {
  read(
    caller: OperatorCaller | null,
    input: z.output<SelectedSchema>,
  ): Promise<GroupsData>;
  create(
    caller: OperatorCaller | null,
    input: z.output<GroupNameSchema>,
  ): Promise<StatusResult>;
  remove(
    caller: OperatorCaller | null,
    input: z.output<GroupInputSchema>,
  ): Promise<StatusResult>;
  prepareRemove(
    input: z.output<GroupInputSchema>,
  ): Promise<PreparedConfirmation>;
  setRoom(
    caller: OperatorCaller | null,
    input: z.output<GroupInputSchema>,
    hasRoom: boolean,
  ): Promise<StatusResult>;
  prepareSetRoom(
    input: z.output<GroupInputSchema>,
    hasRoom: boolean,
  ): Promise<PreparedConfirmation>;
  addMember(
    caller: OperatorCaller | null,
    input: z.output<GroupMemberSchema>,
  ): Promise<StatusResult>;
  prepareAddMember(
    input: z.output<GroupMemberSchema>,
  ): Promise<PreparedConfirmation>;
  removeMember(
    caller: OperatorCaller | null,
    input: z.output<GroupMemberSchema>,
  ): Promise<StatusResult>;
  prepareRemoveMember(
    input: z.output<GroupMemberSchema>,
  ): Promise<PreparedConfirmation>;
}

export function createGroupHandlers(
  runtime: Pick<ServiceRuntime, "auth" | "messaging">,
): GroupHandlers {
  const auth = (): AuthBackend => requireAuthBackend(runtime);
  const read = async (): Promise<Pick<GroupsData, "groups" | "people">> => {
    const [groups, users] = await Promise.all([
      auth().peopleGroups.list(),
      auth().listAdminUsers(),
    ]);
    const byPerson = new Map(users.map((user) => [user.personId, user]));
    return {
      groups: groups.map((group) => ({
        groupId: group.id,
        name: group.name,
        hasRoom: group.hasRoom,
        members: group.memberPersonIds.flatMap((personId) => {
          const user = byPerson.get(personId);
          return user && user.status !== "invited"
            ? [
                {
                  userId: user.userId,
                  displayName: user.displayName,
                  role: user.role,
                  status: user.status,
                },
              ]
            : [];
        }),
      })),
      people: users.flatMap((user) =>
        user.status === "active"
          ? [{ userId: user.userId, displayName: user.displayName }]
          : [],
      ),
    };
  };
  /** The group and person an action names, as they are right now. */
  const named = async (input: {
    groupId: string;
    userId?: string;
  }): Promise<{ group: string; person: string; personId: string }> => {
    const [groups, users] = await Promise.all([
      auth().peopleGroups.list(),
      auth().listAdminUsers(),
    ]);
    const group = groups.find((candidate) => candidate.id === input.groupId);
    if (!group) throw new Error("Group not found");
    const user = users.find((candidate) => candidate.userId === input.userId);
    if (input.userId !== undefined && !user)
      throw new Error(`Auth user not found: ${input.userId}`);
    return {
      group: group.name,
      person: user?.displayName ?? "person",
      personId: user?.personId ?? "",
    };
  };
  const apply = async (
    actorUserId: string,
    operation: PeopleGroupOperation,
  ): Promise<PeopleGroup> => {
    const group = await auth().peopleGroups.apply(actorUserId, operation);
    await announcePeople(runtime);
    return group;
  };
  const actor = (caller: OperatorCaller | null): string =>
    mutationContext(caller).actorUserId;
  return {
    read: async (caller, query): Promise<GroupsData> => ({
      query,
      ...(await read()),
      offersRooms:
        (
          await runtime.messaging.request(roomsListContract, {
            userId: actor(caller),
          })
        ).status === "answered",
    }),
    create: async (caller, input): Promise<StatusResult> => {
      const group = await apply(actor(caller), {
        action: "create",
        name: input.name,
      });
      return {
        status: `Group ${group.name} created. Add its members, then share records with it from Studio.`,
      };
    },
    remove: async (caller, input): Promise<StatusResult> => {
      const group = await apply(actor(caller), {
        action: "delete",
        groupId: input.groupId,
      });
      return { status: `Group ${group.name} deleted.` };
    },
    prepareRemove: async (input): Promise<PreparedConfirmation> => ({
      summary: `Delete ${(await named(input)).group}? Its members stop reading everything shared with the group.`,
      revision: input.groupId,
    }),
    setRoom: async (caller, { groupId }, hasRoom): Promise<StatusResult> => {
      const { name } = await apply(actor(caller), {
        action: "set-room",
        groupId,
        hasRoom,
      });
      return {
        status: hasRoom
          ? `${name} has a room. Its members find it in Chat.`
          : `The room of ${name} belongs to the people in it now.`,
      };
    },
    prepareSetRoom: async (input, hasRoom): Promise<PreparedConfirmation> => {
      const { group } = await named(input);
      return {
        summary: hasRoom
          ? `Open a room for ${group}? Its members with a Trusted or Admin account are in it, and it follows who joins or leaves the group.`
          : `Let the room of ${group} go? The people in it keep it as a room of their own, and it no longer follows the group.`,
        revision: `${input.groupId}:room:${hasRoom}`,
      };
    },
    addMember: async (caller, input): Promise<StatusResult> => {
      const { group, person, personId } = await named(input);
      await apply(actor(caller), {
        action: "add-member",
        groupId: input.groupId,
        personId,
      });
      return { status: `${person} added to ${group}.` };
    },
    prepareAddMember: async (input): Promise<PreparedConfirmation> => {
      const { group, person } = await named(input);
      return {
        summary: `Add ${person} to ${group}? They can read everything already shared with ${group}, and whatever is shared with it later.`,
        revision: `${input.groupId}:${input.userId}:add`,
      };
    },
    removeMember: async (caller, input): Promise<StatusResult> => {
      const { group, person, personId } = await named(input);
      await apply(actor(caller), {
        action: "remove-member",
        groupId: input.groupId,
        personId,
      });
      return { status: `${person} removed from ${group}.` };
    },
    prepareRemoveMember: async (input): Promise<PreparedConfirmation> => {
      const { group, person } = await named(input);
      return {
        summary: `Remove ${person} from ${group}? They stop reading what is shared with ${group}, unless it is also shared with them directly.`,
        revision: `${input.groupId}:${input.userId}:remove`,
      };
    },
  };
}

const createGroup = workspaceActionOf(createPeopleGroup, {
  label: "New group",
});
const deleteGroup = workspaceActionOf(deletePeopleGroup, {
  label: "Delete group",
});
const openRoom = workspaceActionOf(openGroupRoom, {
  label: "Give it a room",
});
const releaseRoom = workspaceActionOf(releaseGroupRoom, {
  label: "Let the room go",
});
const addMember = workspaceActionOf(addGroupMember, {
  label: "Add to group",
});
const removeMember = workspaceActionOf(removeGroupMember, {
  label: "Remove from group",
});

type GroupAction =
  | typeof createGroup
  | typeof deleteGroup
  | typeof openRoom
  | typeof releaseRoom
  | typeof addMember
  | typeof removeMember;
type GroupBlock = OperatorViewBlock<GroupAction>;
type GroupRegion = OperatorRegionBlock<GroupAction>;

function memberCount(count: number): string {
  return count === 0
    ? "No members yet"
    : count === 1
      ? "1 member"
      : `${count} members`;
}

const groupsWorkspace = defineStudioWorkspace({
  id: "groups",
  label: "Groups",
  // The agent reads groups in admin_people and acts through admin_act.
  agent: false,
  priority: 10,
  permission: "admin",
  query: peopleQuerySchema,
  data: groupsDataSchema,
  actions: [
    createGroup,
    deleteGroup,
    openRoom,
    releaseRoom,
    addMember,
    removeMember,
  ],
  view: ({ data }) => {
    const selected = data.groups.find(
      (group) => group.groupId === data.query.selected,
    );
    const openBlocks: GroupRegion[] = [];
    if (selected) {
      const inGroup = new Set(selected.members.map((member) => member.userId));
      const addable = data.people.filter(
        (person) => !inGroup.has(person.userId),
      );
      openBlocks.push({
        type: "notice",
        tone: "neutral",
        text: `Whoever is in ${selected.name} reads every record shared with it, from the moment they are added until they are removed. Share a record with the group from its Share button in Studio.`,
      });
      openBlocks.push({
        type: "card",
        id: "group-members",
        label: "Members",
        blocks: [
          {
            type: "list",
            id: "group-member-list",
            empty: "No one is in this group yet.",
            items: selected.members.map((member) => ({
              id: member.userId,
              title: member.displayName,
              description:
                member.status === "active"
                  ? capitalize(member.role)
                  : "Suspended · reads nothing until reactivated",
              actions: [
                {
                  action: removeMember,
                  input: { groupId: selected.groupId, userId: member.userId },
                },
              ],
            })),
          },
          ...(addable.length > 0
            ? [
                {
                  type: "action" as const,
                  action: addMember,
                  input: { groupId: selected.groupId },
                  form: {
                    submitLabel: "Add to group",
                    fields: {
                      userId: {
                        label: "Person",
                        control: "select" as const,
                        options: addable.map((person) => ({
                          value: person.userId,
                          label: person.displayName,
                        })),
                      },
                    },
                  },
                },
              ]
            : [
                {
                  type: "notice" as const,
                  tone: "neutral" as const,
                  text: "Everyone with an active account is in this group. Invite someone new under Invitations.",
                },
              ]),
        ],
      });
      if (data.offersRooms) {
        const { groupId, name, hasRoom } = selected;
        openBlocks.push({
          type: "card",
          id: "group-room",
          label: "Room",
          blocks: [
            {
              type: "notice",
              tone: "neutral",
              text: hasRoom
                ? `${name} talks in a room of its own, in Chat. Members with a Trusted or Admin account are in it for as long as they are in the group.`
                : `A room in Chat for ${name}, which follows who is in the group.`,
            },
            {
              type: "actions",
              items: [
                hasRoom
                  ? { action: releaseRoom, input: { groupId } }
                  : { action: openRoom, input: { groupId } },
              ],
            },
          ],
        });
      }
      openBlocks.push({
        type: "card",
        id: "group-removal",
        label: "Delete",
        blocks: [
          {
            type: "actions",
            items: [
              { action: deleteGroup, input: { groupId: selected.groupId } },
            ],
          },
        ],
      });
    }
    const blocks: GroupBlock[] = [
      {
        type: "detail",
        id: "groups",
        queryKey: "selected",
        empty: "Select a group to see who is in it.",
        master: {
          type: "list",
          id: "group-list",
          presentation: "standard",
          empty:
            "No groups yet. Create one, such as Board, to share records with several people at once.",
          items: data.groups.map((group) => ({
            id: group.groupId,
            title: group.name,
            description: memberCount(group.members.length),
            link: { detail: { itemId: group.groupId } },
            links: [
              {
                label: "Manage group",
                target: { detail: { itemId: group.groupId } },
              },
            ],
          })),
        },
        ...(selected
          ? {
              open: {
                forId: selected.groupId,
                title: selected.name,
                blocks: openBlocks,
              },
            }
          : {}),
      },
      {
        type: "card",
        id: "group-create",
        label: "New group",
        blocks: [
          {
            type: "action",
            action: createGroup,
            input: {},
            form: {
              submitLabel: "Create group",
              fields: { name: { label: "Name", control: "text" } },
            },
          },
        ],
      },
    ];
    return {
      kicker: "Access administration",
      title: "Groups",
      description:
        "Name a set of people once, then share records with all of them at once.",
      blocks,
    };
  },
});

export function createGroupsTabSource(
  runtime: ServiceRuntime,
  handlers: GroupHandlers = createGroupHandlers(runtime),
): AdminWorkspaceSource {
  const registration = runtime.studio.source({
    definition: groupsWorkspace,
    bind: (bindingContext) =>
      groupsWorkspace.bind(bindingContext, {
        actions: [
          createGroup.bind(bindingContext, ({ input, caller }) =>
            handlers.create(caller, input),
          ),
          deleteGroup.bind(
            bindingContext,
            ({ input, caller }) => handlers.remove(caller, input),
            ({ input }) => handlers.prepareRemove(input),
          ),
          openRoom.bind(
            bindingContext,
            ({ input, caller }) => handlers.setRoom(caller, input, true),
            ({ input }) => handlers.prepareSetRoom(input, true),
          ),
          releaseRoom.bind(
            bindingContext,
            ({ input, caller }) => handlers.setRoom(caller, input, false),
            ({ input }) => handlers.prepareSetRoom(input, false),
          ),
          addMember.bind(
            bindingContext,
            ({ input, caller }) => handlers.addMember(caller, input),
            ({ input }) => handlers.prepareAddMember(input),
          ),
          removeMember.bind(
            bindingContext,
            ({ input, caller }) => handlers.removeMember(caller, input),
            ({ input }) => handlers.prepareRemoveMember(input),
          ),
        ],
        load: ({ query, caller }) =>
          handlers.read(caller, query.get(peopleQuerySchema)),
      }),
  });
  return adminWorkspaceSource(registration, groupsWorkspace.actions);
}
