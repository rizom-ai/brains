import {
  refreshTrustedSkills,
  waitForConnectRefresh,
} from "../lib/trusted-skills";
import { authenticatedUserId } from "@brains/contracts";
import {
  agentFromMarkdown,
  parseAgentEntity,
  rewriteAgentContent,
} from "../lib/agent-content";
import { z } from "@brains/utils/zod";
import { AGENT_ENTITY_TYPE } from "../lib/constants";
import { extractDomain } from "../lib/extract-domain";
import { buildAgentFromCard } from "../lib/build-agent-content";
import { agentEntitySchema, type AgentEntity } from "../schemas/agent";
import { getErrorMessage } from "@brains/utils/error";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import {
  ConfirmationArgsStore,
  fetchVerifiedAgentCard,
  internalFullScope,
  isEndpointRefusal,
  type ParsedAgentCard,
  type Tool,
  type ToolContext,
  type ToolResponse,
} from "@brains/sdk/internal/service-runtime";
import {
  canWriteVisibility,
  EntityActionPermissionError,
} from "@brains/sdk/internal/entity-runtime";
import type { AgentContext, AgentNetwork } from "../lib/agent-context";
import type { ContactApprovals } from "../lib/contact-approvals";

const agentConnectInputSchema = z.object({
  source: z.object({
    kind: z.literal("url"),
    url: z
      .string()
      .min(1)
      .describe(
        "Remote agent domain or URL to verify and connect. Preserve bare domains as bare domains.",
      ),
  }),
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
});

type AgentConnectInput = z.infer<typeof agentConnectInputSchema>;

type AgentConnectContext = Pick<
  AgentContext,
  "entityService" | "permissions" | "logger" | "messaging" | "runtimeState"
>;

/**
 * The host an agent is connected under: the one its card is fetched from,
 * over HTTPS. An http:// source is refused rather than upgraded.
 */
function normalizeSourceUrl(
  sourceUrl: string,
): { ok: true; domain: string } | { ok: false; error: string } {
  if (/^http:\/\//i.test(sourceUrl.trim())) {
    return {
      ok: false,
      error: "Invalid agent URL. Agent URLs must use https://.",
    };
  }
  const domain = extractDomain(sourceUrl).toLowerCase();
  if (!domain) {
    return {
      ok: false,
      error: "Provide a valid remote agent domain or URL to connect.",
    };
  }
  return { ok: true, domain };
}

/**
 * The agent already saved under `entityId`, at any visibility: whether
 * connecting creates or updates it depends on what is stored, not on what
 * the caller may read.
 */
function findSavedAgent(
  context: AgentConnectContext,
  entityId: string,
): Promise<AgentEntity | null> {
  return context.entityService.getEntity(
    {
      entityType: AGENT_ENTITY_TYPE,
      id: entityId,
      visibilityScope: internalFullScope(
        "agent_connect decides create or update; a refusal reveals only that the agent is saved",
      ),
    },
    agentEntitySchema,
  );
}

/**
 * Why connecting leaves a saved agent alone, if it does. What a caller may
 * not write is refused naming no content or status; and a contact's standing
 * is an admin's to set, so connecting refreshes an approved contact and
 * neither approves a discovered one nor restores an archived one.
 */
function refusalForSaved(
  saved: AgentEntity | null,
  toolContext: ToolContext,
): ToolResponse | undefined {
  if (!saved) return undefined;
  const refused = (error: string): ToolResponse => ({
    success: false,
    error,
    code: "agent_already_saved",
  });
  if (!canWriteVisibility(toolContext.userPermissionLevel, saved.visibility)) {
    return refused(
      `Agent ${saved.id} is already saved and can't be changed at your access.`,
    );
  }
  const { status } = saved.metadata;
  return status === "approved"
    ? undefined
    : refused(
        `Agent ${saved.id} is already saved as ${status}. Only an admin can approve or restore it, with agent_set_standing.`,
      );
}

/** What a contact's entry says once its card is read, with its standing. */
function contactFromCard(
  card: ParsedAgentCard,
  status: AgentEntity["metadata"]["status"],
): Pick<AgentEntity, "content" | "metadata"> {
  const built = buildAgentFromCard(card, { status });
  return {
    content: built.content,
    metadata: {
      ...agentFromMarkdown(built.content).metadata,
      ...built.metadata,
    },
  };
}

/** Save a contact nobody saved before, under the standing connecting gives. */
async function createConnectedAgent(
  context: AgentConnectContext,
  entityId: string,
  card: ParsedAgentCard,
): Promise<void> {
  const now = new Date().toISOString();
  const entity: AgentEntity = {
    id: entityId,
    entityType: AGENT_ENTITY_TYPE,
    ...contactFromCard(card, "approved"),
    contentHash: "",
    visibility: "public",
    created: now,
    updated: now,
  };
  // The entry is what the card says to anyone.
  await context.entityService.createEntity({
    entity,
    options: { carriesNoReadContent: true },
  });
}

/**
 * Refresh what a saved contact says of itself from its card. The name the
 * owner shows it under and the owner's notes are no part of the card; its
 * standing stays the one it has, and one changed meanwhile may refuse it.
 */
async function refreshConnectedAgent(
  context: AgentConnectContext,
  existing: AgentEntity,
  card: ParsedAgentCard,
  toolContext: ToolContext,
): Promise<ToolResponse | undefined> {
  let refused: ToolResponse | undefined;
  const outcome = await writeOnCurrent<AgentEntity>({
    from: existing,
    read: () => findSavedAgent(context, existing.id),
    change: (saved) => {
      refused = refusalForSaved(saved, toolContext);
      if (refused) return undefined;
      const built = contactFromCard(card, saved.metadata.status);
      const { frontmatter, body } = parseAgentEntity(saved);
      const { shownAs } = frontmatter;
      return {
        ...saved,
        content: rewriteAgentContent(parseAgentEntity(built), {
          shownAs,
          notes: body.notes,
        }),
        metadata: { ...built.metadata, ...(shownAs && { shownAs }) },
        updated: new Date().toISOString(),
      };
    },
    write: (entity, expectedContentHash) =>
      context.entityService.updateEntity({
        entity,
        options: { expectedContentHash, carriesNoReadContent: true },
      }),
  });
  if (outcome !== "gone") return refused;
  return {
    success: false,
    error: `Agent ${existing.id} was deleted while it was being connected, so nothing was saved.`,
    code: "agent_deleted",
  };
}

export function createAgentConnectTool(
  context: AgentConnectContext,
  approvals: ContactApprovals,
  network: AgentNetwork = {},
): Tool {
  const toolName = "agent_connect";
  const confirmationArgsStore = new ConfirmationArgsStore();

  return {
    name: toolName,
    description:
      "New A2A contact: if the domain or URL is unclear, ask what to connect before calling any tool. For URLs preserve the full URL including its path. Call this tool without confirmed on the initial request. Approval verifies /.well-known/agent-card.json and saves for outbound calls only; no message or inbound trust. Never use this tool for a request to approve or archive an existing saved contact; use agent_set_standing.",
    inputSchema: agentConnectInputSchema.shape,
    agentReceipt: "denial",
    visibility: "trusted",
    sideEffects: "external",
    handler: async (rawInput, toolContext): Promise<ToolResponse> => {
      const parsed = agentConnectInputSchema.safeParse(rawInput);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join(", ")}`,
        };
      }

      const input = parsed.data;
      const normalized = normalizeSourceUrl(input.source.url);
      if (!normalized.ok) {
        return {
          success: false,
          error: normalized.error,
          code: "invalid_agent_url",
        };
      }

      try {
        context.permissions.assertEntityActionAllowed(
          AGENT_ENTITY_TYPE,
          "create",
          toolContext,
        );
      } catch (error) {
        return {
          success: false,
          error: getErrorMessage(error),
          ...(toolContext.toolCallId &&
            EntityActionPermissionError.isDenial(error) && {
              code: "permission_denied",
            }),
        };
      }

      // Refused before any request or approval is asked for.
      const refusal = refusalForSaved(
        await findSavedAgent(context, normalized.domain),
        toolContext,
      );
      if (refusal) return refusal;

      if (input.confirmed) {
        const token = input.confirmationToken;
        const validation = confirmationArgsStore.validate(token, input);
        if (validation.status === "missing") {
          return {
            success: false,
            error:
              "No pending agent connection confirmation found. Please request connection again and confirm the new approval.",
          };
        }
        if (validation.status === "mismatch") {
          return {
            success: false,
            error:
              "Confirmed agent connection arguments do not match the pending approval. Please request connection again and confirm the new approval.",
          };
        }

        const verified = await fetchVerifiedAgentCard(normalized.domain, {
          fetch: network.fetch ?? globalThis.fetch,
          resolveHostname: network.resolveHostname,
          signal: toolContext.signal,
        });
        if (!verified.ok) {
          // A card that points elsewhere would save and approve the agent
          // under a host it was not fetched from; refuse it, naming both.
          if (isEndpointRefusal(verified.reason)) {
            return {
              success: false,
              error: verified.error,
              code: "untrusted_agent_card",
            };
          }
          if (verified.reason === "invalid_host") {
            return {
              success: false,
              error: verified.error,
              code: "invalid_agent_url",
            };
          }
          return {
            success: false,
            error: `Could not verify an A2A Agent Card for ${normalized.domain}.`,
            code: "not_an_agent",
          };
        }

        const { card } = verified;
        // Read again: the contact may have been saved or archived while its
        // card was fetched.
        const existing = await findSavedAgent(context, normalized.domain);
        const entityId = normalized.domain;
        if (existing) {
          const refusedSince = await refreshConnectedAgent(
            context,
            existing,
            card,
            toolContext,
          );
          if (refusedSince) return refusedSince;
        } else {
          // Connecting a new contact approves it; the saved entry shows it.
          await approvals.approve(entityId, authenticatedUserId(toolContext));
          await createConnectedAgent(context, entityId, card);
        }
        // What the peer shows only the brains it trusts, should it already
        // trust this one; the daily refresh hears it once it does.
        await waitForConnectRefresh(
          refreshTrustedSkills(context, entityId),
          context.logger,
          entityId,
        );

        return {
          success: true,
          data: {
            // Connecting refuses any contact that is not approved.
            status: "approved",
            entityId,
            connected: true,
            created: !existing,
            a2aEndpoint: card.url,
            skills: card.skills.map((skill) => ({
              name: skill.name,
              description: skill.description,
              tags: skill.tags,
            })),
          },
        };
      }

      const confirmationArgs = confirmationArgsStore.create<AgentConnectInput>(
        (confirmationToken) => ({
          source: input.source,
          confirmed: true,
          confirmationToken,
        }),
      );

      return {
        needsConfirmation: true,
        toolName,
        summary: `Verify and connect agent ${normalized.domain}?`,
        preview: `This will fetch and validate ${normalized.domain}'s A2A Agent Card, then save the verified contact as approved for future outbound calls. It will not message the remote agent or grant it inbound trusted access.`,
        args: confirmationArgs,
      };
    },
  };
}
