import {
  defineAction,
  defineRead,
  type ActionDefinition,
  type ReadDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { statusResultSchema } from "./setup-forms";
import { type StatusResultSchema, type Strict } from "./workspace-format";

type RoleEnum = z.ZodEnum<{
  admin: "admin";
  trusted: "trusted";
  public: "public";
}>;
type StatusEnum = z.ZodEnum<{ active: "active"; suspended: "suspended" }>;
export type SelectedSchema = Strict<{ selected: z.ZodOptional<z.ZodString> }>;
export type UserInputSchema = Strict<{ userId: z.ZodString }>;

export const peopleQuerySchema: SelectedSchema = z.strictObject({
  selected: z.string().trim().min(1).max(200).optional(),
});
export const userInputSchema: UserInputSchema = z.strictObject({
  userId: z.string().min(1).describe("The person's userId"),
});
export const roleInputSchema: Strict<{ userId: z.ZodString; role: RoleEnum }> =
  z.strictObject({
    userId: z.string().min(1),
    role: z.enum(["admin", "trusted", "public"]),
  });
export const statusInputSchema: Strict<{
  userId: z.ZodString;
  status: StatusEnum;
}> = z.strictObject({
  userId: z.string().min(1),
  status: z.enum(["active", "suspended"]),
});

export const passkeyInputSchema: Strict<{
  userId: z.ZodString;
  credentialId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  credentialId: z.string().min(1),
});
export const identityInputSchema: Strict<{
  userId: z.ZodString;
  type: z.ZodString;
  subject: z.ZodString;
  issuer: z.ZodOptional<z.ZodString>;
  label: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  userId: z.string().min(1),
  type: z.string().trim().min(1).max(64),
  subject: z.string().trim().min(1).max(2_000),
  issuer: z.string().trim().min(1).max(2_000).optional(),
  label: z.string().trim().min(1).max(200).optional(),
});
export const identityIdInputSchema: Strict<{
  userId: z.ZodString;
  identityId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  identityId: z.string().min(1),
});
export const unlinkPeerInputSchema: Strict<{
  userId: z.ZodString;
  peerId: z.ZodString;
}> = z.strictObject({
  userId: z.string().min(1),
  peerId: z.string().trim().min(1).max(2_000),
});

type PersonAction<
  TName extends string,
  TInput extends z.ZodObject,
> = ActionDefinition<TName, TInput, StatusResultSchema>;

const PERSON = "The person is named by userId, as admin_people lists them.";

export const updatePersonRole: PersonAction<
  "update-person-role",
  typeof roleInputSchema
> = defineAction({
  name: "update-person-role",
  description: `Change a person's role to admin, trusted or public. ${PERSON} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: roleInputSchema,
  output: statusResultSchema,
});
export const updatePersonStatus: PersonAction<
  "update-person-status",
  typeof statusInputSchema
> = defineAction({
  name: "update-person-status",
  description: `Suspend a person (status suspended), or reactivate a suspended one (status active). ${PERSON} The admin is asked to confirm.`,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: statusInputSchema,
  output: statusResultSchema,
});
export const deletePerson: PersonAction<"delete-person", UserInputSchema> =
  defineAction({
    name: "delete-person",
    description: `Permanently delete a suspended person; their audit history is kept. ${PERSON}`,
    destructive: true,
    permission: "admin",
    confirmation: { kind: "prepared" },
    input: userInputSchema,
    output: statusResultSchema,
  });
export const revokePersonPasskey: PersonAction<
  "revoke-person-passkey",
  typeof passkeyInputSchema
> = defineAction({
  name: "revoke-person-passkey",
  description: `Revoke one of a person's passkeys at once: credentialId is the passkey's id in admin_people. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: passkeyInputSchema,
  output: statusResultSchema,
});
export const revokePersonSessions: PersonAction<
  "revoke-person-sessions",
  UserInputSchema
> = defineAction({
  name: "revoke-person-sessions",
  description: `Sign a person out everywhere: revoke all their sessions and refresh tokens. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: userInputSchema,
  output: statusResultSchema,
});
export const attachPersonIdentity: PersonAction<
  "attach-person-identity",
  typeof identityInputSchema
> = defineAction({
  name: "attach-person-identity",
  description: `Attach a verified channel identity, such as a chat account, to a person: type is one of the channel types admin_people lists, subject the account on that channel. ${PERSON}`,
  permission: "admin",
  confirmation: {
    kind: "static",
    message: "Attach this verified channel identity to the selected person?",
  },
  input: identityInputSchema,
  output: statusResultSchema,
});
export const detachPersonIdentity: PersonAction<
  "detach-person-identity",
  typeof identityIdInputSchema
> = defineAction({
  name: "detach-person-identity",
  description: `Detach a linked identity from a person: identityId is the identity's id in admin_people. Detaching a linked brain also ends all their sessions, Claude connections and app passwords, and is refused while it is their only way to sign in. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: identityIdInputSchema,
  output: statusResultSchema,
});
export const unlinkExternalPeer: PersonAction<
  "unlink-external-peer",
  typeof unlinkPeerInputSchema
> = defineAction({
  name: "unlink-external-peer",
  description: `Unlink an external brain peer from a local person; local access does not change. ${PERSON}`,
  destructive: true,
  permission: "admin",
  confirmation: { kind: "prepared" },
  input: unlinkPeerInputSchema,
  output: statusResultSchema,
});

type PersonSchema = Strict<{
  userId: z.ZodString;
  displayName: z.ZodString;
  role: RoleEnum;
  status: StatusEnum;
  isAnchor: z.ZodBoolean;
  isSelf: z.ZodBoolean;
  profileEntityId: z.ZodOptional<z.ZodString>;
  passkeys: z.ZodArray<
    Strict<{ id: z.ZodString; kind: z.ZodString; createdAt: z.ZodNumber }>
  >;
  identities: z.ZodArray<
    Strict<{
      id: z.ZodString;
      type: z.ZodString;
      displayName: z.ZodString;
      label: z.ZodString;
      verified: z.ZodBoolean;
    }>
  >;
  peers: z.ZodArray<
    Strict<{
      peerId: z.ZodString;
      verificationStatus: z.ZodEnum<{
        unverified: "unverified";
        verified: "verified";
      }>;
    }>
  >;
}>;
type PeopleDataSchema = Strict<{
  query: SelectedSchema;
  anchor: Strict<{
    kind: z.ZodEnum<{ person: "person"; collective: "collective" }>;
    configuredKind: z.ZodEnum<{
      person: "person";
      team: "team";
      organization: "organization";
    }>;
    displayName: z.ZodString;
    administeredBy: z.ZodNumber;
  }>;
  people: z.ZodArray<PersonSchema>;
  groups: z.ZodArray<
    Strict<{
      groupId: z.ZodString;
      name: z.ZodString;
      memberUserIds: z.ZodArray<z.ZodString>;
    }>
  >;
  activeCount: z.ZodNumber;
  activeAdminCount: z.ZodNumber;
  suspendedCount: z.ZodNumber;
  channelTypes: z.ZodArray<
    Strict<{ type: z.ZodString; displayName: z.ZodString }>
  >;
}>;
export type PeopleData = z.output<PeopleDataSchema>;

const personSchema: PersonSchema = z.strictObject({
  userId: z.string(),
  displayName: z.string(),
  role: z.enum(["admin", "trusted", "public"]),
  status: z.enum(["active", "suspended"]),
  isAnchor: z.boolean(),
  isSelf: z.boolean(),
  profileEntityId: z.string().optional(),
  passkeys: z.array(
    z.strictObject({
      id: z.string(),
      kind: z.string(),
      createdAt: z.number(),
    }),
  ),
  identities: z.array(
    z.strictObject({
      id: z.string(),
      type: z.string(),
      displayName: z.string(),
      label: z.string(),
      verified: z.boolean(),
    }),
  ),
  peers: z.array(
    z.strictObject({
      peerId: z.string(),
      verificationStatus: z.enum(["unverified", "verified"]),
    }),
  ),
});
export const peopleDataSchema: PeopleDataSchema = z.strictObject({
  query: peopleQuerySchema,
  anchor: z.strictObject({
    kind: z.enum(["person", "collective"]),
    configuredKind: z.enum(["person", "team", "organization"]),
    displayName: z.string(),
    administeredBy: z.number().int().nonnegative(),
  }),
  people: z.array(personSchema),
  groups: z.array(
    z.strictObject({
      groupId: z.string(),
      name: z.string(),
      memberUserIds: z.array(z.string()),
    }),
  ),
  activeCount: z.number().int().nonnegative(),
  activeAdminCount: z.number().int().nonnegative(),
  suspendedCount: z.number().int().nonnegative(),
  channelTypes: z.array(
    z.strictObject({ type: z.string(), displayName: z.string() }),
  ),
});

/** The people with access to this brain, as the People tab lists them. */
export const peopleRead: ReadDefinition<
  "people",
  SelectedSchema,
  PeopleDataSchema
> = defineRead({
  name: "people",
  description:
    "Read the people with access to this brain: each one's userId, role, status, passkeys, linked channel identities and external brain peers, plus the groups records are shared with and who is in each, the brain's anchor, how many are active, and the channel types an identity can be attached on. Pass selected, a userId, to mark one. Change them with admin_act.",
  permission: "admin",
  input: peopleQuerySchema,
  output: peopleDataSchema,
});
