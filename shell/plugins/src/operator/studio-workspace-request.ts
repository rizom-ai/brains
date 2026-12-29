import { z } from "@brains/utils/zod";
import { type StudioWorkspaceActor } from "../types/studio-workspace";
import type {
  OperatorCaller,
  OperatorQueryReader,
  OperatorSchema,
} from "./operator-context-contract";
import {
  refusedInput,
  runtimeError,
  type OperatorRuntimeIdentity,
} from "./operator-runtime-errors";

/** What one Studio request reads: its query, its caller and its signal. */

export const jsonValueSchema: ReturnType<typeof z.json> = z.json();

export function createOperatorQueryReader(
  schema: OperatorSchema | undefined,
  rawQuery: unknown,
  identity: OperatorRuntimeIdentity,
): OperatorQueryReader {
  const parsed = schema?.safeParse(rawQuery ?? {});
  if (parsed && !parsed.success) {
    throw refusedInput(identity, "received invalid query state", parsed.error);
  }
  const value = parsed?.data;
  if (schema && !jsonValueSchema.safeParse(value).success) {
    throw runtimeError(identity, "query state must be JSON-native");
  }
  return Object.freeze({
    get<TSchema extends OperatorSchema>(requested: TSchema): z.output<TSchema> {
      if (requested !== schema) {
        throw runtimeError(
          identity,
          "query reader was called with a schema not declared by the workspace",
        );
      }
      return requested.parse(value);
    },
  });
}

export function operatorCaller(actor: StudioWorkspaceActor): OperatorCaller {
  return Object.freeze({
    actor: Object.freeze({
      id: actor.userId,
      ...(actor.displayName ? { displayName: actor.displayName } : {}),
    }),
    ref: actor.actor,
    permission: actor.userPermissionLevel,
    ...(actor.actorPermissionLevel && {
      actingPermission: actor.actorPermissionLevel,
    }),
    isAnchor: actor.isAnchor,
    ...(actor.conversation
      ? { conversation: Object.freeze({ ...actor.conversation }) }
      : {}),
  });
}

export function requestSignal(
  runtimeSignal: AbortSignal,
  signal: AbortSignal | undefined,
): AbortSignal {
  return signal ? AbortSignal.any([signal, runtimeSignal]) : runtimeSignal;
}
