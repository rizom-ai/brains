import { FRONTMATTER_BLOCK } from "@brains/utils/markdown-frontmatter";
import { updateFrontmatterField } from "@brains/utils/markdown";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { BaseEntity, EntityAdapter } from "./types";

/**
 * Where an entry a job is to write is: `waiting` for the job, `filled` once
 * it holds what was made, `failed` when nothing could be made for it, and
 * `takenOver` once a person wrote in it instead.
 */
export type GenerationState = "waiting" | "filled" | "failed" | "takenOver";

export const generationMachine: StateMachine<
  GenerationState,
  "fill" | "fail" | "failAgain" | "failReplacement" | "takeOver"
> = defineStateMachine({
  name: "generated entry",
  initial: ["waiting"],
  states: ["waiting", "filled", "failed", "takenOver"],
  steps: {
    /** Over a failed one, a retry; over a filled one, a file made anew. */
    fill: { from: ["waiting", "failed", "filled"], to: "filled" },
    fail: { from: ["waiting"], to: "failed" },
    /** A retry failed too: only what it says went wrong changes. */
    failAgain: { from: ["failed"], to: "failed" },
    /** The file it holds could not be made anew: it stays, and is out of date. */
    failReplacement: { from: ["filled"], to: "failed" },
    takeOver: { from: ["waiting", "failed"], to: "takenOver" },
  },
});

/** The state an entry's own status gives; one without a status is filled. */
export function generationState(
  entity: Pick<BaseEntity, "metadata">,
): GenerationState {
  const status = entity.metadata["status"];
  if (status === "generating" || status === "pending") return "waiting";
  return status === "failed" ? "failed" : "filled";
}

/**
 * A waiting entry marked failed, with the reason; undefined for any other.
 * Files say it as a processing error, text as an error.
 */
export function failedGeneration(
  entity: BaseEntity,
  reason: string,
  adapter:
    | Pick<
        EntityAdapter<BaseEntity>,
        "metadataFromFrontmatter" | "contentIsDocument"
      >
    | undefined,
): BaseEntity | undefined {
  if (!generationMachine.can(generationState(entity), "fail")) {
    return undefined;
  }
  const field =
    entity.metadata["status"] === "pending" ? "processingError" : "error";
  // A read that carries its document has the failure written there; a
  // declared type's read is its body, and its metadata carries it, so the
  // stored header keeps its order.
  const readsDocument =
    adapter?.metadataFromFrontmatter !== true ||
    adapter.contentIsDocument === true;
  return {
    ...entity,
    content:
      readsDocument && FRONTMATTER_BLOCK.test(entity.content)
        ? updateFrontmatterField(
            updateFrontmatterField(entity.content, "status", "failed"),
            field,
            reason,
          )
        : entity.content,
    metadata: { ...entity.metadata, status: "failed", [field]: reason },
  };
}
