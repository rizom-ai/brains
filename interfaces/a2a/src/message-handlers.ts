import {
  a2aEntryResolveContract,
  a2aEntrySearchContract,
  a2aSharedEntityContract,
  a2aSharedEntityListContract,
  a2aTrustedSkillsContract,
} from "@brains/contracts";
import {
  fetchEntrySearch,
  fetchResolvedEntry,
  fetchSharedEntity,
  fetchSharedEntityListing,
} from "./shared-entity-client";
import { fetchTrustedSkills } from "./trusted-skills-client";
import {
  type InterfaceRuntime,
  permissionToVisibilityScope,
} from "@brains/sdk/internal/interface-runtime";
import {
  SdkError,
  a2aAgentsContract,
  a2aAskContract,
  networkAskMessage,
  a2aCallContract,
  a2aPeerAnswerSchema,
  a2aTurnContract,
  clipPublicMessage,
  type A2ADirectoryAgent,
  type A2APeerAnswer,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import {
  executeAgentCall,
  type A2AClientDeps,
  type ExecuteAgentCallOptions,
} from "./client";

/** The directory's refusals to contact an agent, before any network contact. */
const directoryRefusals = new Set([
  "agent_not_saved",
  "agent_not_approved",
  "agent_archived",
]);

/**
 * An outbound call that did not succeed, as the asker hears it. Its message
 * is written for the caller, as agent_call returns it: a refusal by the
 * directory is `permission_denied`, anything else a failed call.
 */
function callRefusal(
  result: Awaited<ReturnType<typeof executeAgentCall>>,
  fallback: string,
): SdkError {
  const code =
    "code" in result && directoryRefusals.has(result.code ?? "")
      ? "permission_denied"
      : "handler_failed";
  const message = "error" in result ? result.error : fallback;
  return new SdkError(code, { publicMessage: clipPublicMessage(message) });
}

export interface A2AMessageHandlerOptions {
  /** The whole budget for one peer: Agent Card fetch and answer, one attempt. */
  networkAskTimeoutMs: number;
  /** The same for one peer's turn in an exchange. */
  turnTimeoutMs: number;
}

/**
 * One saved, approved peer's completed answer to `message`, in one attempt
 * within `budgetMs`: running out of it, a refusal and an answer the peer did
 * not complete are each a failure with the reason.
 */
async function answerWithinBudget(
  deps: A2AClientDeps,
  agent: string,
  message: string,
  budgetMs: number,
  asker: {
    signal?: AbortSignal | undefined;
    userPermissionLevel?: ExecuteAgentCallOptions["userPermissionLevel"];
  } = {},
): Promise<A2APeerAnswer> {
  const { signal, userPermissionLevel } = asker;
  const budget = AbortSignal.timeout(budgetMs);
  const timedOut = (cause?: unknown): SdkError =>
    new SdkError("deadline_exceeded", {
      publicMessage: `${agent} did not answer within ${budgetMs} ms`,
      cause,
    });
  let result: Awaited<ReturnType<typeof executeAgentCall>>;
  try {
    result = await executeAgentCall(
      { agent, message },
      { ...deps, maxNetworkAttempts: 1 },
      {
        requireSaved: true,
        userPermissionLevel,
        signal: signal ? AbortSignal.any([signal, budget]) : budget,
      },
    );
  } catch (error) {
    if (budget.aborted) throw timedOut(error);
    throw new SdkError("handler_failed", {
      message: getErrorMessage(error, `${agent} did not answer`),
      publicMessage: `${agent} did not answer`,
      cause: error,
    });
  }
  if (budget.aborted) throw timedOut();
  if (!("success" in result) || result.success !== true) {
    throw callRefusal(result, `${agent} did not answer`);
  }
  const answer = a2aPeerAnswerSchema.safeParse(result.data);
  if (!answer.success) {
    throw new SdkError("handler_failed", {
      publicMessage: `${agent} gave no readable answer`,
    });
  }
  if (answer.data.state !== "completed") {
    // The peer's own words, written for whoever asked.
    throw new SdkError("handler_failed", {
      publicMessage: clipPublicMessage(
        `${agent} did not answer: ${answer.data.response}`,
      ),
    });
  }
  return answer.data;
}

/**
 * What a package asks a peer is answered in the worker too: a background
 * job asks from there. What a Studio author asks is answered where Studio
 * is served.
 */
const PEER_ASKS = { everyProcess: true } as const;

/**
 * Register the in-process A2A surface used by packages that must not depend
 * on this interface directly. Calls use the exact outbound validation,
 * Agent Card verification, signing, and network path as agent_call, but are
 * restricted to saved approved agents the requester can see: a Studio call,
 * the agent list and a network ask carry the asker's level. An ask without
 * one, and a turn of an exchange, see agents saved public.
 */
export function registerA2ACallMessageHandlers(
  runtime: Pick<InterfaceRuntime, "answer" | "entityReads">,
  deps: A2AClientDeps,
  options: A2AMessageHandlerOptions = {
    networkAskTimeoutMs: 30_000,
    turnTimeoutMs: 90_000,
  },
): void {
  // A visitor must never inherit the Brain's trust grants on a peer.
  // Use the public caller from the start (no retry as another identity).
  // This keeps the saved-contact, approval, endpoint and timeout checks.
  const publicCaller = { ...deps };
  delete publicCaller.requestSigner;
  runtime.answer(
    a2aAskContract,
    ({
      request: { agent, question, signal, userPermissionLevel, publicOnly },
    }) =>
      answerWithinBudget(
        publicOnly ? publicCaller : deps,
        agent,
        networkAskMessage(question),
        options.networkAskTimeoutMs,
        {
          signal,
          userPermissionLevel: publicOnly ? "public" : userPermissionLevel,
        },
      ),
    PEER_ASKS,
  );

  // A turn of an exchange: the message as its author wrote it.
  runtime.answer(
    a2aTurnContract,
    ({ request: { agent, message } }) =>
      answerWithinBudget(deps, agent, message, options.turnTimeoutMs),
    PEER_ASKS,
  );

  // One shared entity from a saved, approved peer: a signed request with
  // no model on either side.
  runtime.answer(
    a2aSharedEntityContract,
    ({ request }) => fetchSharedEntity(request, deps),
    PEER_ASKS,
  );
  // What that peer shares with this brain, so no id has to be guessed.
  runtime.answer(
    a2aSharedEntityListContract,
    ({ request }) => fetchSharedEntityListing(request, deps),
    PEER_ASKS,
  );
  // The skills a peer shows only the brains it trusts: its fuller card,
  // asked with this brain's signature.
  runtime.answer(
    a2aTrustedSkillsContract,
    ({ request }) => fetchTrustedSkills(request, deps),
    PEER_ASKS,
  );
  // Where any brain's public entry is, for a link to it: no model, and no
  // need to be connected.
  runtime.answer(
    a2aEntryResolveContract,
    ({ request }) => fetchResolvedEntry(request, deps),
    PEER_ASKS,
  );
  // Which of any brain's entries match the words a person typed: no
  // language model, and only the words leave this brain, with their vector
  // when the asker made one.
  runtime.answer(
    a2aEntrySearchContract,
    ({ request }) => fetchEntrySearch(request, deps),
    PEER_ASKS,
  );

  runtime.answer(
    a2aCallContract,
    async ({
      request: { agent, instruction, selection, userPermissionLevel },
    }): Promise<A2APeerAnswer> => {
      const result = await executeAgentCall(
        {
          agent,
          message: [
            "A Studio author is asking about selected markdown.",
            `Instruction: ${instruction}`,
            "",
            "Selected markdown:",
            selection,
          ].join("\n"),
        },
        deps,
        { requireSaved: true, userPermissionLevel },
      );
      if (!("success" in result) || result.success !== true) {
        throw callRefusal(result, "Agent call failed");
      }
      const answer = a2aPeerAnswerSchema.safeParse(result.data);
      if (!answer.success) {
        throw new SdkError("handler_failed", {
          publicMessage: "Invalid response from agent",
        });
      }
      return answer.data;
    },
  );

  runtime.answer(
    a2aAgentsContract,
    async ({ request: { userPermissionLevel } }) => {
      if (!runtime.entityReads.hasEntityType("agent")) return { agents: [] };

      // The agents a Studio author may ask: the ones a2a:call:request
      // resolves for the same level.
      const entities = await runtime.entityReads.listEntities({
        entityType: "agent",
        options: {
          filter: {
            visibilityScope: permissionToVisibilityScope(userPermissionLevel),
          },
        },
      });
      const agents: A2ADirectoryAgent[] = entities
        .filter((entity) => entity.metadata["status"] === "approved")
        .map((entity) => {
          const name = entity.metadata["name"];
          return {
            id: entity.id,
            label:
              typeof name === "string" && name.length > 0 ? name : entity.id,
          };
        })
        .sort((left, right) => left.label.localeCompare(right.label));

      return { agents };
    },
  );
}
