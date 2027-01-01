import { parseAgentEntity } from "../lib/agent-content";
import { guestInterfaceType } from "@brains/contracts/chat";
import {
  a2aAskContract,
  consultationInterfaceType,
  networkAskMessage,
  toSdkError,
} from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { AGENT_ENTITY_TYPE } from "../lib/constants";
import {
  choosePeers,
  type PeerRouting,
  collectNetworkAnswers,
  type PeerCandidate,
  type PeerReply,
} from "../lib/network-ask";
import { normalizeCosineDistance } from "../lib/proximity-map";
import { agentEntitySchema } from "../schemas/agent";
import { trustedSkillsByAgent } from "../lib/trusted-skills";
import {
  createConfirmationGate,
  permissionToVisibilityScope,
  type ContentVisibility,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/sdk/internal/service-runtime";
import type { AgentContext } from "../lib/agent-context";
import type { ContactApprovals } from "../lib/contact-approvals";

const networkAskInputSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1)
    .max(4_000)
    .describe("The question, as the visitor asked it."),
});

type NetworkAskContext = Pick<
  AgentContext,
  "entityService" | "logger" | "messaging" | "semantic" | "runtimeState"
>;

const BRAIN_CHARACTER = {
  entityId: "brain-character",
  entityType: "brain-character",
} as const;

/** Each indexed agent's semantic distance from this brain; none when the index is unavailable. */
async function peerDistances(
  context: NetworkAskContext,
  visibilityScope: ContentVisibility,
): Promise<Map<string, number>> {
  try {
    const projection = await context.semantic.project({
      types: [AGENT_ENTITY_TYPE],
      origin: BRAIN_CHARACTER,
      visibilityScope,
    });
    return new Map(
      projection.points.map((point) => [
        point.entityId,
        normalizeCosineDistance(point.distanceToOrigin),
      ]),
    );
  } catch {
    // Distance only breaks ties and picks the fallback peers; a question is
    // still matched on skills while the semantic index is unavailable, which
    // is the same answer the proximity map gives before the index is built.
    return new Map();
  }
}

/**
 * The peers a question may go to, with the skills each shows: the contacts
 * the asker may read, so no other is asked or named. A peer's
 * trusted-only skills, which it shows this brain alone, count only for an
 * asker who may read what this brain keeps shared.
 */
async function listPeers(
  context: NetworkAskContext,
  callerLevel: ToolContext["userPermissionLevel"],
): Promise<PeerCandidate[]> {
  if (!context.entityService.hasEntityType(AGENT_ENTITY_TYPE)) return [];
  const visibilityScope = permissionToVisibilityScope(callerLevel);
  const [agents, distances, trusted] = await Promise.all([
    context.entityService.listEntities(
      {
        entityType: AGENT_ENTITY_TYPE,
        options: { filter: { visibilityScope } },
      },
      agentEntitySchema,
    ),
    peerDistances(context, visibilityScope),
    trustedSkillsByAgent(context, visibilityScope),
  ]);
  return agents.map((agent) => {
    const { frontmatter, body } = parseAgentEntity(agent);
    const distance = distances.get(agent.id);
    return {
      id: agent.id,
      // An answer is attributed to the name the owner shows its peer under.
      name: frontmatter.shownAs ?? frontmatter.name,
      url: frontmatter.url,
      status: frontmatter.status,
      about: body.about,
      skills: [...body.skills, ...(trusted.get(agent.id) ?? [])],
      ...(distance !== undefined ? { distance } : {}),
    };
  });
}

/** The offer, review and delivery all use the public directory and current
 * contact approvals. Proximity alone is not a reason to suggest a send. */
export async function consultationPeers(
  context: NetworkAskContext,
  approvals: Pick<ContactApprovals, "isApproved">,
  question: string,
  routing: PeerRouting,
): Promise<PeerCandidate[]> {
  const peers = await listPeers(context, "public");
  const allowed = await Promise.all(
    peers.map((peer) => approvals.isApproved(peer.id)),
  );
  const eligible = peers.filter(
    (peer, i) => allowed[i] && z.hostname().safeParse(peer.id).success,
  );
  const matches = choosePeers(question, eligible, { requireMatch: true });
  return matches.length && routing.askAllApproved
    ? choosePeers(question, eligible, routing)
    : matches;
}

/** Whether the caller may see a peer the network may ask: an approved one. */
async function hasApprovedPeer(
  context: NetworkAskContext,
  callerLevel: ToolContext["userPermissionLevel"],
): Promise<boolean> {
  if (!context.entityService.hasEntityType(AGENT_ENTITY_TYPE)) return false;
  const approved = await context.entityService.countEntities({
    entityType: AGENT_ENTITY_TYPE,
    options: {
      filter: {
        metadata: { status: "approved" },
        visibilityScope: permissionToVisibilityScope(callerLevel),
      },
    },
  });
  return approved > 0;
}

/** One peer's reply to the A2A ask contract; a refused question is a failure. */
async function askPeer(
  context: NetworkAskContext,
  peer: PeerCandidate,
  question: string,
  caller: Pick<ToolContext, "userPermissionLevel" | "signal">,
): Promise<PeerReply> {
  const { signal, userPermissionLevel } = caller;
  try {
    signal?.throwIfAborted();
    return await context.messaging.request(a2aAskContract, {
      agent: peer.id,
      question,
      userPermissionLevel,
      // A peer that trusts this brain answers its signed question from what it
      // shares with this brain, which is for those who may read shared entries
      // here; anyone else is answered as a stranger would be.
      ...(userPermissionLevel === "public" && { publicOnly: true }),
      ...(signal && { signal }),
    });
  } catch (error) {
    // The visitor's turn hears the failure's public form; the diagnostic
    // stays in this brain's log.
    context.logger.warn(`Could not ask ${peer.id}`, {
      error: getErrorMessage(error),
    });
    return { status: "failed", error: toSdkError(error).toJSON() };
  }
}

/**
 * Ask the network: the approved peers whose skills fit the question (three
 * at most, or the two nearest), or every approved peer on a brain set to ask
 * them all, in parallel, each within the A2A ask budget.
 * The agent must review the selected recipients and exact outgoing message.
 * Direct tool callers still request the network lookup themselves.
 */
export function createNetworkAskTool(
  context: NetworkAskContext,
  routing: PeerRouting = {},
  approvals?: Pick<ContactApprovals, "isApproved">,
): Tool {
  const gate = createConfirmationGate({
    label: "network question",
    requestNoun: "the question",
  });
  const reviewed = networkAskInputSchema
    .extend({
      confirmed: z.literal(true),
      confirmationToken: z.string(),
      recipients: z.array(z.hostname()),
    })
    .strict();
  // The model is told the routing in force, not one this brain does not use.
  const picks =
    routing.askAllApproved === true
      ? "Asks every approved peer (at most three, the nearest first)"
      : "Picks the approved peers whose skills fit it best (at most three, or the two nearest when none fit)";
  const tool: Tool = {
    name: "network_ask",
    description: `Ask the connected brains a question. ${picks}, asks them in parallel (each peer answers with its own model turn, so expect to wait up to half a minute), and returns every answer with its sources attributed to the brain that gave it, plus who did not answer. Use only when asked to consult the network. Never substitute it for a named recipient, a draft or a local lookup. Pass the question as asked.`,
    inputSchema: networkAskInputSchema.shape,
    agentVariant: (level) =>
      level === "public"
        ? {
            description: `Broadcast to multiple recipients ONLY on an explicit request for the network as a whole. You cannot message individual contacts at this access level. If asked to contact a name, URL or domain, refuse without calling any tool. ${picks}. The user must review the recipients and text before sending.`,
            inputSchema: networkAskInputSchema.shape,
            handler: tool.handler,
          }
        : undefined,
    visibility: "public",
    sideEffects: "none",
    annotations: { readOnlyHint: true, openWorldHint: true },
    isAvailable: (callerLevel) => hasApprovedPeer(context, callerLevel),
    handler: async (rawInput, caller): Promise<ToolResponse> => {
      if (
        caller.interfaceType === guestInterfaceType ||
        caller.interfaceType === "a2a"
      )
        return {
          success: false,
          error: "This caller cannot send peer messages.",
        };
      const parsed = networkAskInputSchema.safeParse(rawInput);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input: ${parsed.error.message}`,
        };
      }
      const { question } = parsed.data;
      const consultation = caller.interfaceType === consultationInterfaceType;
      if (
        consultation &&
        (!approvals ||
          caller.actor.kind !== "user" ||
          caller.userPermissionLevel !== "public" ||
          caller.peerMessageReview !== true)
      )
        return { success: false, error: "Account review required." };
      const peers =
        consultation && approvals
          ? await consultationPeers(context, approvals, question, routing)
          : choosePeers(
              question,
              await listPeers(context, caller.userPermissionLevel),
              routing,
            );
      const review =
        caller.peerMessageReview === true ||
        caller.interfaceType === "web-chat";
      if (review) {
        const recipients = peers.map((peer) => peer.id);
        const approved = reviewed.safeParse(rawInput);
        if (approved.success) {
          const refusal = gate.validateConfirmed(
            approved.data.confirmationToken,
            approved.data,
          );
          if (refusal) return refusal;
          // Selection can change with skills, standing or directory edits.
          // Never send to a replacement, not even for a partial match.
          if (
            recipients.length !== approved.data.recipients.length ||
            recipients.some((id, i) => id !== approved.data.recipients[i])
          ) {
            return {
              success: false,
              error:
                "The recipients changed. Ask again to review the new list.",
            };
          }
        } else {
          if (
            !recipients.length ||
            !recipients.every((id) => z.hostname().safeParse(id).success)
          )
            return { success: false, error: "No valid list of Brains to ask." };
          return {
            needsConfirmation: true,
            toolName: "network_ask",
            summary: `To: ${recipients.join(", ")}`,
            preview: networkAskMessage(question),
            completionSummary: "Network question",
            args: gate.buildArgs((confirmationToken) => ({
              question,
              recipients,
              confirmed: true,
              confirmationToken,
            })),
          };
        }
      }
      // Consume a reviewed decision even if selection outlived its caller.
      if (caller.signal?.aborted)
        return { success: false, error: "Question cancelled. Nothing sent." };
      const replies = await Promise.all(
        peers.map(async (peer) => ({
          peer,
          reply: await askPeer(context, peer, question, caller),
        })),
      );
      const data = collectNetworkAnswers(question, replies);
      if (!review) return { success: true, data };
      if (!data.answers.length)
        return {
          success: false,
          error: "None of the selected Brains returned an answer.",
        };
      return {
        success: true,
        data,
        completionDetail: [
          ...data.answers.map(({ agent, answer }) => `${agent}:\n${answer}`),
          ...data.unanswered.map(({ agent }) => `${agent} did not answer.`),
        ].join("\n\n"),
      };
    },
  };
  return tool;
}
