import type { ActorRef, AnswerReaders, SdkErrorCode } from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/templates";
import type { z } from "@brains/utils/zod";
import type {
  AnyEntityDefinition,
  EntityReader,
} from "../entity/entity-definition-contract";
import type {
  AccountSettingsReader,
  AnyAccountSettingsDefinition,
  RedactedAccountSettingsValue,
} from "./account-settings-definition-contract";

export type OperatorSchema = z.ZodType<unknown, unknown>;

declare const operatorBindingContext: unique symbol;
declare const ownedEntityTypes: unique symbol;

export interface OperatorBindingBrand<
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> {
  readonly [operatorBindingContext]?: (
    value: OperatorBaseContext<TConfig, TState, TAccountSettings>,
  ) => void;
}

export interface OperatorActor {
  readonly id: string;
  readonly displayName?: string | undefined;
}

/** The conversation the brain's agent was asked in, when it acts in one. */
export interface OperatorConversation {
  readonly conversationId: string;
  /** The interface the conversation runs on, such as `matrix`. */
  readonly interfaceType: string;
  readonly channelId: string;
  readonly channelName?: string | undefined;
  /** Who reads the answer there, for a job's later report. */
  readonly readers?: AnswerReaders | undefined;
}

export interface OperatorCaller {
  readonly actor: OperatorActor;
  /**
   * The caller as the brain knows them: a person's account, or for the
   * brain's agent acting for a caller with none, such as a chat speaker or a
   * local operator, that caller. What an action records as done by its caller
   * names this.
   */
  readonly ref: ActorRef;
  /** What the caller may be shown: in a shared place, no more than the place. */
  readonly permission: UserPermissionLevel;
  /**
   * The caller's own level when they asked in a shared place. It only
   * authorizes what they do; never read or show anything by it.
   */
  readonly actingPermission?: UserPermissionLevel | undefined;
  readonly isAnchor: boolean;
  /**
   * Where the brain's agent was asked to act, so what it writes can say so;
   * none for a person in Studio.
   */
  readonly conversation?: OperatorConversation | undefined;
}

/**
 * Why a workspace's data is read: for the page a person opened, for the
 * navigation, which counts the page's badge and lists what needs the person
 * without anyone having opened it, or for the brain's agent, reading it on
 * someone's behalf in a conversation. A loader that remembers a visit records
 * one only for the page.
 */
export type OperatorReading = "page" | "navigation" | "agent";

export interface OperatorQueryReader {
  /** Read the host-validated query through the exact schema declared by the workspace. */
  get<TSchema extends OperatorSchema>(schema: TSchema): z.output<TSchema>;
}

export interface OperatorPermissions {
  allows<TDefinition extends AnyEntityDefinition>(
    definition: TDefinition,
    action: "create" | "update" | "delete" | "extract" | "publish",
  ): boolean;
}

export interface OperatorJobDefinition<
  TInputSchema extends OperatorSchema = OperatorSchema,
  TOutputSchema extends OperatorSchema = OperatorSchema,
> {
  readonly kind: "rizom-service-job";
  readonly name: string;
  readonly input: TInputSchema;
  readonly output: TOutputSchema;
}

export interface OperatorJobStatus<TOutput> {
  readonly id: string;
  readonly status: "pending" | "processing" | "completed" | "failed";
  readonly result?: TOutput | undefined;
  /**
   * Why the last attempt failed, as its public message: never the message
   * the failure was thrown with, which stays in the brain's logs.
   */
  readonly error?: string | undefined;
  /** The code of the last attempt's failure, when it failed. */
  readonly code?: SdkErrorCode | undefined;
}

export interface OperatorJobReference<
  TDefinition extends OperatorJobDefinition,
> {
  readonly id: string;
  status(): Promise<OperatorJobStatus<z.output<TDefinition["output"]>> | null>;
}

export interface OperatorJobs {
  enqueue<TDefinition extends OperatorJobDefinition>(
    definition: TDefinition,
    input: z.input<TDefinition["input"]>,
  ): Promise<OperatorJobReference<TDefinition>>;
  status<TDefinition extends OperatorJobDefinition>(
    definition: TDefinition,
    id: string,
  ): Promise<OperatorJobStatus<z.output<TDefinition["output"]>> | null>;
}

/**
 * What a slot binds its operator definitions to. A service's carries the
 * entity types its header owns, which its workspace actions write; an entity
 * type's and a first-party binding's own none.
 */
export interface OperatorBindingContext<
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
  TOwned extends AnyEntityDefinition = never,
> {
  readonly config: TConfig;
  readonly state: TState;
  readonly accountSettings: TAccountSettings;
  /**
   * Type-only: the entity types the binding package owns. A method, so a
   * binding context is read for its types without constraining which slot
   * may hand it.
   */
  [ownedEntityTypes]?(owned: TOwned): void;
}

export interface OperatorBaseContext<
  TConfig,
  TState extends object,
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> {
  readonly config: TConfig;
  readonly state: TState;
  readonly caller: OperatorCaller | null;
  /**
   * The current caller's settings, minus every field declared `secret`.
   * Operator data reaches the browser, so secrets are excluded from the type
   * rather than left to author discipline.
   */
  readonly settings: RedactedAccountSettingsValue<
    NonNullable<TAccountSettings>
  > | null;
  /**
   * Reads the package's own settings for the caller's account, every field
   * and each secret sealed until revealed, for the server-side call that
   * needs it. A sealed secret serializes as a redacted marker.
   */
  readonly accountSettings: AccountSettingsReader<
    NonNullable<TAccountSettings>
  >;
  /**
   * Definition-typed reads as the caller, at their visibility. Inside a
   * service, the package's other capabilities act as the caller too.
   */
  readonly entities: EntityReader;
  readonly jobs: OperatorJobs;
  readonly permissions: OperatorPermissions;
  readonly signal: AbortSignal;
}
