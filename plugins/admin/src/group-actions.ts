import { defineAction, type ActionDefinition } from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { statusResultSchema } from "./setup-forms";
import { type StatusResultSchema, type Strict } from "./workspace-format";

export type GroupNameSchema = Strict<{ name: z.ZodString }>;
export type GroupInputSchema = Strict<{ groupId: z.ZodString }>;
export type GroupMemberSchema = Strict<{
  groupId: z.ZodString;
  userId: z.ZodString;
}>;

export const groupNameSchema: GroupNameSchema = z.strictObject({
  name: z.string().trim().min(1).max(80).describe("The new group's name"),
});
export const groupInputSchema: GroupInputSchema = z.strictObject({
  groupId: z.string().min(1).describe("The group's groupId"),
});
export const groupMemberSchema: GroupMemberSchema = z.strictObject({
  groupId: z.string().min(1).describe("The group's groupId"),
  userId: z.string().min(1).describe("The person's userId"),
});

const GROUP =
  "The group is named by groupId and the person by userId, as admin_people lists them.";

type GroupAction<
  TName extends string,
  TInput extends z.ZodObject,
> = ActionDefinition<TName, TInput, StatusResultSchema>;

export const createPeopleGroup: GroupAction<
  "create-people-group",
  GroupNameSchema
> = defineAction({
  name: "create-people-group",
  description:
    "Create a named group of people, such as Board, to share records with at once. A new group has no members and reads nothing until a record is shared with it in Studio.",
  permission: "admin",
  input: groupNameSchema,
  output: statusResultSchema,
});
export const deletePeopleGroup: GroupAction<
  "delete-people-group",
  GroupInputSchema
> = defineAction({
  name: "delete-people-group",
  description: `Delete a group: its members stop reading everything shared with the group. Records shared with a person directly are unchanged. ${GROUP} The admin is asked to confirm.`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: groupInputSchema,
  output: statusResultSchema,
});
export const openGroupRoom: GroupAction<"open-group-room", GroupInputSchema> =
  defineAction({
    name: "open-group-room",
    description: `Give a group a room to talk in, in Studio's Chat and Element. Its members with a Trusted or Admin account are in it, and joining or leaving the group does the same in the room. Works on a brain with a Matrix homeserver. ${GROUP} The admin is asked to confirm.`,
    permission: "admin",
    confirmation: { kind: "prepared" },
    input: groupInputSchema,
    output: statusResultSchema,
  });
export const releaseGroupRoom: GroupAction<
  "release-group-room",
  GroupInputSchema
> = defineAction({
  name: "release-group-room",
  description: `Let a group's room go: the people in it keep it as a room of their own, and it no longer follows the group. ${GROUP} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: groupInputSchema,
  output: statusResultSchema,
});
export const addGroupMember: GroupAction<
  "add-group-member",
  GroupMemberSchema
> = defineAction({
  name: "add-group-member",
  description: `Add a person with an active account to a group: they can read everything already shared with the group and whatever is shared with it later. ${GROUP} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: groupMemberSchema,
  output: statusResultSchema,
});
export const removeGroupMember: GroupAction<
  "remove-group-member",
  GroupMemberSchema
> = defineAction({
  name: "remove-group-member",
  description: `Remove a person from a group: they stop reading what is shared with the group, unless it is also shared with them directly or they read it by role. ${GROUP} The admin is asked to confirm.`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: groupMemberSchema,
  output: statusResultSchema,
});
