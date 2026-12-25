/** What plugins see of the brain's people, sessions, audit log and A2A trust. */
import type {
  AuthAdminRole,
  AuthAdminStatus,
  AuthIdentitySourceKind,
  AuthIdentityVisibility,
  AuthInvitationSummary,
  AuthSetupDeliveryInput,
} from "./auth-admin";
import { z } from "@brains/utils/zod";
import { peopleGroupNameSchema } from "./entity-groups";
import { defineChannel, type Channel } from "./channel";
import type { JsonObject } from "./json";

export interface AuthPrincipal {
  userId: string;
  personId: string;
  displayName: string;
  role: AuthAdminRole;
  status: AuthAdminStatus;
  permissionLevel: AuthAdminRole;
  isAnchor: boolean;
  canonicalId?: string;
}

export type AuthIdentityAccessResolution =
  | { state: "resolved"; principal: AuthPrincipal }
  | { state: "denied" }
  | { state: "unbound" };

export interface VerifiedAccessToken {
  subject: string;
  issuer: string;
  audience: string | string[] | undefined;
  scope: string[];
  claims: Record<string, unknown>;
}

export interface AuthBearerGrant {
  principal: AuthPrincipal;
  token: VerifiedAccessToken;
}

/**
 * What an app password lets its client do: `read` never changes anything,
 * `write` acts with everything its owner's permission level allows.
 */
export type AuthAppPasswordAccess = "read" | "write";

/** The person an app password authenticated, and how much it may do. */
export interface AuthAppPasswordGrant {
  principal: AuthPrincipal;
  access: AuthAppPasswordAccess;
  appPasswordId: string;
}

type Strict<Shape extends z.ZodRawShape> = z.ZodObject<Shape, z.core.$strict>;

/** Internal only: neither the binding nor a grant is a bearer credential. */
export const entitySharingTargetSchema: Strict<{
  entityType: z.ZodString;
  entityId: z.ZodString;
  sharingKey: z.ZodUUID;
}> = z.strictObject({
  entityType: z.string().min(1),
  entityId: z.string().min(1),
  sharingKey: z.uuid(),
});

type EntitySharingTargetShape = (typeof entitySharingTargetSchema)["shape"];

export type EntitySharingTarget = z.output<typeof entitySharingTargetSchema>;

/** One Admin change to who may read a shared record. */
export const entityReadGrantOperationSchema: z.ZodDiscriminatedUnion<
  [
    Strict<
      EntitySharingTargetShape & {
        action: z.ZodLiteral<"grant">;
        operationId: z.ZodString;
        personId: z.ZodString;
      }
    >,
    Strict<
      EntitySharingTargetShape & {
        action: z.ZodLiteral<"grant-group">;
        operationId: z.ZodString;
        groupId: z.ZodString;
      }
    >,
    Strict<
      EntitySharingTargetShape & {
        action: z.ZodLiteral<"revoke">;
        operationId: z.ZodString;
        grantId: z.ZodString;
      }
    >,
  ]
> = z.discriminatedUnion("action", [
  entitySharingTargetSchema.extend({
    action: z.literal("grant"),
    operationId: z.string().min(1),
    personId: z.string().min(1),
  }),
  // Every current and later member of the group reads the record.
  entitySharingTargetSchema.extend({
    action: z.literal("grant-group"),
    operationId: z.string().min(1),
    groupId: z.string().min(1),
  }),
  entitySharingTargetSchema.extend({
    action: z.literal("revoke"),
    operationId: z.string().min(1),
    grantId: z.string().min(1),
  }),
]);

export type EntityReadGrantOperation = z.output<
  typeof entityReadGrantOperationSchema
>;

/** Who a grant names: one person, or a group and whoever is in it. */
export type EntityReadGrantReader =
  { id: string; personId: string } | { id: string; groupId: string };

export interface EntityReadGrantAccess {
  /**
   * A person's own grants and those of every group they are in now, one per
   * record. What a member holds through a group has its own ID for that stay
   * in the group: it is never the group grant's ID, and rejoining changes it.
   */
  forPerson(
    personId: string,
  ): Promise<(EntitySharingTarget & { grantId: string })[]>;
  /** What is shared with a group itself, for a place where it reads together. */
  forGroup(
    groupId: string,
  ): Promise<(EntitySharingTarget & { grantId: string })[]>;
  /**
   * Bring a record's group grants to the groups it names, for its instance
   * now and no other: a missing one is added, any other of the record's group
   * grants ends. A name without a group is skipped; without an instance none
   * is added. A person's own grant is never touched. No account does this, so
   * the audit names the service.
   */
  settleGroups(
    serviceId: string,
    record: Omit<EntitySharingTarget, "sharingKey"> & {
      sharingKey: string | null;
    },
    groupNames: readonly string[],
  ): Promise<void>;
  /**
   * A record a person made for a group they are in, kept for that group and
   * nobody else. Refused unless they are an active member now, or an Admin.
   */
  keepForGroup(
    actorUserId: string,
    groupId: string,
    target: EntitySharingTarget,
  ): Promise<void>;
  readers(
    actorUserId: string,
    target: EntitySharingTarget,
  ): Promise<EntityReadGrantReader[]>;
  /** An opaque change detector for an editor, never a list or count. */
  audience(
    target: EntitySharingTarget,
    visibility: "shared" | "restricted",
  ): Promise<string | null>;
  apply(
    actorUserId: string,
    operation: EntityReadGrantOperation,
    /** Recheck the entity instance after any wait for private delivery. */
    stillCurrent?: () => Promise<boolean>,
  ): Promise<{
    grantId: string;
    changed: boolean;
    replayed: boolean;
    /** Only a newly committed grant attempts delivery. */
    notified?: boolean;
  }>;
}

/** A named set of people an Admin shares records with at once. */
export interface PeopleGroup {
  id: string;
  name: string;
  /** Everyone in the group, whatever their account's status. */
  memberPersonIds: string[];
  /** Whether it has a room that its members are in. */
  hasRoom: boolean;
}

/** One Admin change to a group or to who is in it. */
export const peopleGroupOperationSchema: z.ZodDiscriminatedUnion<
  [
    Strict<{ action: z.ZodLiteral<"create">; name: z.ZodString }>,
    Strict<{ action: z.ZodLiteral<"delete">; groupId: z.ZodString }>,
    Strict<{
      action: z.ZodLiteral<"add-member">;
      groupId: z.ZodString;
      personId: z.ZodString;
    }>,
    Strict<{
      action: z.ZodLiteral<"remove-member">;
      groupId: z.ZodString;
      personId: z.ZodString;
    }>,
    Strict<{
      action: z.ZodLiteral<"set-room">;
      groupId: z.ZodString;
      hasRoom: z.ZodBoolean;
    }>,
  ]
> = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("create"),
    name: peopleGroupNameSchema,
  }),
  z.strictObject({
    action: z.literal("delete"),
    groupId: z.string().min(1),
  }),
  z.strictObject({
    action: z.literal("add-member"),
    groupId: z.string().min(1),
    personId: z.string().min(1),
  }),
  z.strictObject({
    action: z.literal("remove-member"),
    groupId: z.string().min(1),
    personId: z.string().min(1),
  }),
  z.strictObject({
    action: z.literal("set-room"),
    groupId: z.string().min(1),
    hasRoom: z.boolean(),
  }),
]);

export type PeopleGroupOperation = z.output<typeof peopleGroupOperationSchema>;

/**
 * Who has access changed: a role, a status, an account removed, or a group.
 * Heard by what keeps places in step with people, which reads them anew.
 */
export const peopleChangedChannel: Channel<
  Record<string, never>,
  unknown,
  "auth:people-changed"
> = defineChannel("auth:people-changed", z.strictObject({}));

export interface PeopleGroupAccess {
  list(): Promise<PeopleGroup[]>;
  /** The group after the change; a deleted group as it last was. */
  apply(
    actorUserId: string,
    operation: PeopleGroupOperation,
  ): Promise<PeopleGroup>;
}

export interface AuthMutationContext {
  /** Authenticated user performing the mutation, for audit attribution. */
  actorUserId?: string;
}

export interface AppendAuthAuditEventInput {
  actorUserId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuthAuditEvent {
  id: string;
  actorUserId?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface AuthAuditQuery {
  actorUserId?: string | undefined;
  action?: string | undefined;
  selectedId?: string | undefined;
  offset: number;
  limit: number;
}

export interface AuthAuditActionCount {
  action: string;
  count: number;
}

export interface AuthAuditQueryResult {
  events: AuthAuditEvent[];
  selectedEvent?: AuthAuditEvent | undefined;
  actions: AuthAuditActionCount[];
  total: number;
}

export interface A2APeerTrustRecord {
  domain: string;
  keyFingerprint: string;
  grantedLevel: "public" | "trusted";
}

export interface GrantA2APeerTrustInput {
  domain: string;
  keyFingerprint: string;
  grantedLevel: "public" | "trusted" | "admin";
}

export interface A2APublicJwk extends JsonObject {
  kty: "OKP";
  crv: "Ed25519";
  x: string;
  kid: string;
  use: "sig";
  alg: "EdDSA";
}

export interface A2APrivateJwk extends A2APublicJwk {
  d: string;
}

export interface A2ASigningKey {
  privateJwk: A2APrivateJwk;
  keyId: string;
}

export interface ResolveAuthIdentityInput {
  type: string;
  subject: string;
  issuer?: string;
}

export interface AttachAuthIdentityInput {
  userId: string;
  type: string;
  subject: string;
  issuer?: string;
  deliverySubject?: string;
  label?: string;
  visibility?: AuthIdentityVisibility;
  verifiedAt?: number;
  source?: { kind: AuthIdentitySourceKind; id?: string };
}

export interface CreateInvitationRequest {
  idempotencyKey: string;
  displayName: string;
  role: AuthAdminRole;
  delivery: AuthSetupDeliveryInput;
  peerId?: string;
}

export interface InviteExternalPeerPersonRequest {
  peerId: string;
  displayName: string;
  role: "admin" | "trusted";
  delivery: AuthSetupDeliveryInput;
}

export interface LinkExternalPeerRequest {
  peerId: string;
  userId: string;
}

export interface UnlinkExternalPeerRequest {
  peerId: string;
  userId: string;
}

export interface UserPasskeyRegistration {
  setupUrl: string;
  expiresAt: number;
  delivery: {
    type: string;
    label: string;
  };
}

/** A created or resent invitation, with its setup link when one was issued. */
export interface AuthInvitationAccess {
  invitation: AuthInvitationSummary;
  user: AuthPrincipal;
  registration?: {
    setupUrl: string;
    expiresAt: number;
    deliveryAttemptId: string;
  };
}

/** A person created for an external peer, linked and sent a passkey setup. */
export interface AuthExternalPeerInvitationAccess {
  user: AuthPrincipal;
  peer: { peerId: string };
  registration: UserPasskeyRegistration;
}

/** A brain member as people fields offer them: an id and a name. */
export interface AssignableMember {
  id: string;
  name: string;
}

/** An invited or active collaborator, never a read-only Public account. */
export function assignableMembers(
  people: readonly Pick<
    AuthPrincipal,
    "userId" | "displayName" | "status" | "role"
  >[],
): AssignableMember[] {
  return people
    .filter(
      (person) =>
        person.status !== "suspended" &&
        (person.role === "admin" || person.role === "trusted"),
    )
    .map((person) => ({ id: person.userId, name: person.displayName }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
