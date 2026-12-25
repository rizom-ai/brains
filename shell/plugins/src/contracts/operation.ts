import type { ActorRef, AnswerReaders, JsonValue } from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/templates";
import type { z } from "@brains/utils/zod";

export interface AgentRoute {
  readonly tool: string;
  readonly description: string;
  readonly member: string;
  readonly family: object;
}

/** The public vocabulary shared by a declaration and its executable form. */
export interface OperationSignature<
  TName extends string = string,
  TInput extends z.ZodObject = z.ZodObject,
  TOutput extends z.ZodType = z.ZodType,
> {
  readonly name: TName;
  readonly description: string;
  readonly permission: UserPermissionLevel;
  /** For actions the input and output describe a single item. */
  readonly input: TInput;
  readonly output: TOutput;
}

/** Pass through the original authenticated request, including its routing metadata. */
export interface OperationCall {
  readonly actor: ActorRef;
  readonly interfaceType: string;
  readonly interfaceId?: string;
  readonly userPermissionLevel?: UserPermissionLevel;
  /** The caller's own level in a shared place, which only authorizes. */
  readonly actorPermissionLevel?: UserPermissionLevel;
  readonly isAnchor?: boolean;
  readonly displayName?: string;
  readonly conversationId?: string;
  readonly channelId?: string;
  readonly channelName?: string;
  /** Who reads the answer there, for a job's later report. */
  readonly readers?: AnswerReaders;
  readonly signal?: AbortSignal;
}

/** A capability can run a read but cannot bind it or access its loader. */
export interface ReadOperation {
  readonly definition: OperationSignature;
  readonly agentRoute?: AgentRoute | undefined;
  run(input: unknown, call: OperationCall): Promise<unknown>;
}

export const MAX_ACTION_ITEMS = 50;

export type ActionItemResult<T = unknown> =
  | { readonly item: number; readonly status: "done"; readonly output: T }
  | {
      readonly item: number;
      readonly status: "skipped" | "failed";
      readonly message: string;
    };

/** A proposal contains only the original items and their public summaries.
 * Revisions stay in the owning plugin's single-use confirmation store. */
export interface ActionProposal {
  readonly kind: "confirmation";
  readonly token: string;
  readonly items: JsonValue[];
  readonly summaries: readonly (string | null)[];
  readonly message?: string;
}

export type ActionOutcome =
  | ActionProposal
  | { readonly kind: "completed"; readonly results: ActionItemResult[] };

/** Select an independent request check for a whole chat batch, before execution. */
export type AgentRequest = string | ((items: unknown) => string | undefined);

/** A route can submit a batch or redeem its proposal, never set `confirmed`. */
export interface ActionOperation {
  readonly definition: OperationSignature & {
    readonly agentRequest?: AgentRequest;
    readonly confirmation?:
      { readonly kind: "static" | "prepared" } | undefined;
    readonly destructive?: true | undefined;
  };
  /** Consume a proposal without executing its items. */
  reject(proposal: ActionProposal, call: OperationCall): boolean;
  readonly agentRoute?: AgentRoute | undefined;
  run(
    request: {
      readonly items: unknown;
      /** Set by the agent projection, never parsed from model input. */
      readonly agent?: boolean;
      readonly confirmationToken?: string | undefined;
    },
    call: OperationCall,
  ): Promise<ActionOutcome>;
}
