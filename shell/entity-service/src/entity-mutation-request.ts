import { entityMutationReceiptKeySchema } from "./entity-mutation-receipt";
import type {
  ApplyEntityMutationOnceRequest,
  BaseEntity,
  CreateEntityRequest,
  UpdateEntityRequest,
} from "./types";

function detachWriteRequest<
  T extends CreateEntityRequest<BaseEntity> | UpdateEntityRequest<BaseEntity>,
>(request: T): T {
  return {
    ...request,
    entity: structuredClone(request.entity),
    ...(request.options && {
      options: {
        ...request.options,
        ...(request.options.conditionalWrite && {
          conditionalWrite: { ...request.options.conditionalWrite },
        }),
        ...(request.options.eventContext && {
          eventContext: structuredClone(request.options.eventContext),
        }),
      },
    }),
  };
}

function followUpsOf(followUps: Record<string, unknown> | undefined): {
  followUps?: Record<string, unknown>;
} {
  return followUps ? { followUps: structuredClone(followUps) } : {};
}

/** Snapshot identities, guards, attribution and metadata before yielding. */
export function snapshotEntityMutation(
  input: ApplyEntityMutationOnceRequest,
): ApplyEntityMutationOnceRequest {
  const receipt = entityMutationReceiptKeySchema.parse(input.receipt);
  switch (input.operation) {
    case "none":
      return { operation: "none", receipt };
    case "create":
      return {
        operation: "create",
        receipt,
        ...followUpsOf(input.followUps),
        request: detachWriteRequest(input.request),
      };
    case "update":
      return {
        operation: "update",
        receipt,
        ...followUpsOf(input.followUps),
        request: detachWriteRequest(input.request),
      };
    default:
      throw new Error("Invalid once-only entity operation");
  }
}
