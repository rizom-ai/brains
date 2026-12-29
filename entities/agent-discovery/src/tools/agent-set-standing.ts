import {
  a2aPeerTrustChangedChannel,
  authenticatedUserId,
} from "@brains/contracts";
import { keyFingerprint } from "@brains/http-signatures";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { AGENT_ENTITY_TYPE } from "../lib/constants";
import { createSafePublicFetch } from "@brains/utils/safe-public-fetch";
import { normalizeAgentLookup } from "../lib/extract-domain";
import { inboundTrustOf } from "../lib/inbound-trust";
import { agentEntitySchema, type AgentEntity } from "../schemas/agent";
import {
  ConfirmationArgsStore,
  internalFullScope,
  type AuthBackend,
  type Tool,
  type ToolResponse,
} from "@brains/sdk/internal/service-runtime";
import type { AgentContext, AgentNetwork } from "../lib/agent-context";
import type { ContactApprovals } from "../lib/contact-approvals";
import { standingAfter } from "../lib/contact-standing";
import { writeOnCurrent } from "@brains/utils/write-on-current";

const trustLevelSchema = z.enum(["public", "trusted"]);

const contactSchema = z.enum(["approved", "archived"]);

const agentSetStandingInputSchema = z.object({
  agent: z
    .string()
    .min(1)
    .describe("Saved agent id, domain, or URL whose standing to set."),
  contact: contactSchema
    .optional()
    .describe(
      "Whether this brain may contact the agent. Use approved to approve or restore it, archived to archive it and stop contacting it. Set this or level, not both.",
    ),
  level: trustLevelSchema
    .optional()
    .describe(
      "Inbound A2A trust level. Use trusted to grant trusted inbound access, public to revoke it. Set this or contact, not both.",
    ),
  confirmed: z.boolean().optional(),
  confirmationToken: z.string().optional(),
  keyFingerprint: z.string().optional(),
});

type AgentSetStandingInput = z.infer<typeof agentSetStandingInputSchema>;

type AgentSetStandingContext = Pick<
  AgentContext,
  "entityService" | "auth" | "messaging"
>;

const ONE_CHANGE =
  "Set either contact (approved or archived) or level (trusted or public), one per call.";

const jwksSchema = z.object({
  keys: z.array(z.unknown()),
});

const a2aPublicKeySchema = z
  .object({
    kty: z.literal("OKP"),
    crv: z.literal("Ed25519"),
    x: z.string(),
    kid: z.string().optional(),
    alg: z.literal("EdDSA").optional(),
  })
  .passthrough();

function readAgent(
  context: AgentSetStandingContext,
  id: string,
): Promise<AgentEntity | null> {
  return context.entityService.getEntity(
    {
      entityType: AGENT_ENTITY_TYPE,
      id,
      visibilityScope: internalFullScope(
        "agent_set_standing is admin-only and sets trust for agents saved at any visibility",
      ),
    },
    agentEntitySchema,
  );
}

async function resolveAgentDomain(
  context: AgentSetStandingContext,
  agent: string,
): Promise<{ domain: string; entity: AgentEntity } | null> {
  const entity = await readAgent(context, normalizeAgentLookup(agent));
  if (!entity) return null;

  const domain = normalizeAgentLookup(entity.metadata.url);
  if (!domain) return null;
  return { domain, entity };
}

/**
 * The peer's key set is fetched as the A2A key resolver fetches one: from a
 * public address only, each redirect checked, the wait and the size capped.
 */
async function fetchA2AKeyFingerprint(
  domain: string,
  network: AgentNetwork,
): Promise<string | null> {
  const fetchFn = createSafePublicFetch({
    fetchFn: network.fetch,
    resolveHostname: network.resolveHostname,
    timeoutMs: 5_000,
    maxResponseBytes: 64 * 1024,
    maxRedirects: 3,
  });
  try {
    const response = await fetchFn(`https://${domain}/.well-known/jwks.json`);
    if (!response.ok) return null;

    const parsedJwks = jwksSchema.safeParse(await response.json());
    if (!parsedJwks.success) return null;

    const parsedKey = parsedJwks.data.keys
      .map((key) => a2aPublicKeySchema.safeParse(key))
      .find((result) => result.success);
    if (!parsedKey?.success) return null;

    return keyFingerprint(parsedKey.data);
  } catch {
    // No reachable or usable key means no fingerprint to pin, which the
    // caller handles as an unverified agent rather than an error.
    return null;
  }
}

/** The auth service, which a trust change was admitted with. */
function trustBackend(backend: AuthBackend | undefined): AuthBackend {
  if (!backend)
    throw new Error("Auth service is required to set inbound A2A trust.");
  return backend;
}

/** An agent's entry rewritten to show whether the brain may contact it. */
async function showContact(
  context: AgentSetStandingContext,
  entity: AgentEntity,
  step: "approve" | "archive",
): Promise<void> {
  const outcome = await writeOnCurrent<AgentEntity>({
    from: entity,
    read: () => readAgent(context, entity.id),
    change: (current) => {
      const shown = standingAfter(current, step);
      return shown && { ...current, ...shown };
    },
    write: (changed, expectedContentHash) =>
      context.entityService.updateEntity({
        entity: changed,
        options: { expectedContentHash, carriesNoReadContent: true },
      }),
  });
  if (outcome === "gone") throw new Error(`${entity.id} was deleted meanwhile`);
}

/** The copies this brain took from a peer, which archiving it erases. */
export interface CopiesOfPeer {
  count(domain: string): Promise<number>;
  /** Erase each down to a stub: its text removed, a record of it kept. */
  erase(domain: string): Promise<number>;
}

export function createAgentSetStandingTool(
  context: AgentSetStandingContext,
  approvals: ContactApprovals,
  network: AgentNetwork = {},
  copies?: CopiesOfPeer,
): Tool {
  const toolName = "agent_set_standing";
  const confirmationArgsStore = new ConfirmationArgsStore();
  const inboundTrust = inboundTrustOf(context);

  return {
    name: toolName,
    description:
      "Set a saved contact's standing with this brain, one change per call. contact approves, restores or archives it: approved lets this brain contact the agent, archived stops that; this is the only way to approve or archive a contact. level grants or revokes inbound A2A trust: trusted resolves and pins the peer key, public revokes with no key fingerprint or lookup; this is the only tool for granting inbound trust. Archiving a contact also revokes its inbound trust; approving or restoring one never grants it, and setting a level does not add or remove directory contacts. Requires confirmation.",
    inputSchema: agentSetStandingInputSchema.shape,
    visibility: "admin",
    sideEffects: "external",
    handler: async (rawInput, toolContext): Promise<ToolResponse> => {
      const parsed = agentSetStandingInputSchema.safeParse(rawInput);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input: ${parsed.error.issues.map((error) => `${error.path.join(".")}: ${error.message}`).join(", ")}`,
        };
      }

      if (
        (parsed.data.contact === undefined) ===
        (parsed.data.level === undefined)
      ) {
        return { success: false, error: ONE_CHANGE };
      }

      // Inbound trust is the auth service's; who the brain contacts is not,
      // so a brain without one can still approve and archive.
      const authService = context.auth.get();
      const actorUserId = authenticatedUserId(toolContext);
      if (!authService && parsed.data.level !== undefined) {
        return {
          success: false,
          error: "Auth service is required to set inbound A2A trust.",
          code: "auth_service_unavailable",
        };
      }

      const resolved = await resolveAgentDomain(context, parsed.data.agent);
      if (!resolved) {
        return {
          success: false,
          error: `No saved agent contact found for ${parsed.data.agent}. Connect the agent before setting its standing.`,
          code: "agent_not_found",
        };
      }

      const input = parsed.data;
      // Trust ends when a contact is archived, so none is granted to one.
      if (
        input.level === "trusted" &&
        resolved.entity.metadata.status === "archived"
      ) {
        return {
          success: false,
          error: `${resolved.entity.id} is archived. Restore it before granting it trusted inbound access.`,
          code: "agent_archived",
        };
      }

      if (input.confirmed) {
        const validation = confirmationArgsStore.validate(
          input.confirmationToken,
          input,
        );
        if (validation.status === "missing") {
          return {
            success: false,
            error:
              "No pending agent trust confirmation found. Please request the trust change again and confirm the new approval.",
          };
        }
        if (validation.status === "mismatch") {
          return {
            success: false,
            error:
              "Confirmed agent trust arguments do not match the pending approval. Please request the trust change again and confirm the new approval.",
          };
        }

        if (input.contact) {
          const domain = resolved.entity.id;
          if (input.contact === "approved") {
            // Restoring a contact never restores the trust archiving ended.
            await approvals.approve(domain, actorUserId);
            try {
              await showContact(context, resolved.entity, "approve");
            } catch (error) {
              // Its entry does not say approved, so nobody is contacted on it.
              await approvals.revoke(domain, actorUserId);
              throw error;
            }
            return {
              success: true,
              data: { agent: domain, contact: input.contact },
            };
          }
          // A peer this brain archived keeps no trusted way in. First, so a
          // contact whose trust cannot be revoked is left as it was.
          let trustRevoked: boolean;
          try {
            trustRevoked = await inboundTrust.revoke(
              resolved.domain,
              actorUserId,
            );
          } catch (error) {
            return {
              success: false,
              error: `${domain} was not archived: its trusted inbound access could not be revoked (${getErrorMessage(error)}). Try again.`,
              code: "trust_not_revoked",
            };
          }
          await approvals.revoke(domain, actorUserId);
          // What it shared was shared with a peer this brain kept.
          await copies?.erase(domain);
          await showContact(context, resolved.entity, "archive");
          return {
            success: true,
            data: {
              agent: domain,
              contact: input.contact,
              ...(trustRevoked ? { trustRevoked } : {}),
            },
          };
        }

        if (input.level === "trusted") {
          if (!input.keyFingerprint) {
            return {
              success: false,
              error: "Missing key fingerprint for trusted A2A grant.",
            };
          }
          const grant = await trustBackend(authService).grantA2APeerTrust(
            {
              domain: resolved.domain,
              keyFingerprint: input.keyFingerprint,
              grantedLevel: "trusted",
            },
            actorUserId ? { actorUserId } : {},
          );
          await context.messaging.broadcast(a2aPeerTrustChangedChannel, {
            domain: resolved.domain,
            level: "trusted",
          });
          return {
            success: true,
            data: {
              agent: resolved.domain,
              level: grant.grantedLevel,
              keyFingerprint: grant.keyFingerprint,
            },
          };
        }

        await trustBackend(authService).revokeA2APeerTrust(
          resolved.domain,
          actorUserId ? { actorUserId } : {},
        );
        await context.messaging.broadcast(a2aPeerTrustChangedChannel, {
          domain: resolved.domain,
          level: "public",
        });
        return {
          success: true,
          data: {
            agent: resolved.domain,
            level: "public",
          },
        };
      }

      if (input.contact) {
        const domain = resolved.entity.id;
        const approving = input.contact === "approved";
        const held = approving ? 0 : ((await copies?.count(domain)) ?? 0);
        const erased =
          held === 0
            ? ""
            : ` The ${held} ${held === 1 ? "copy" : "copies"} this brain took from it ${held === 1 ? "is" : "are"} erased: ${held === 1 ? "its text is" : "their text is"} removed and a record that ${held === 1 ? "it" : "they"} existed is kept.`;
        const trusted =
          !approving && (await inboundTrust.isTrusted(resolved.domain));
        const untrusted = trusted
          ? " Its trusted inbound access is revoked, and restoring it later does not give that back."
          : "";
        return {
          needsConfirmation: true,
          toolName,
          summary: approving
            ? `Approve contacting ${domain}?`
            : `Archive ${domain} and stop contacting it?`,
          preview: approving
            ? `This brain will be allowed to contact ${domain}. Its inbound trust is not changed.`
            : `This brain will stop contacting ${domain}, and its entry will be archived.${erased}${untrusted}`,
          args: confirmationArgsStore.create<AgentSetStandingInput>(
            (confirmationToken) => ({
              agent: domain,
              contact: input.contact,
              confirmed: true,
              confirmationToken,
            }),
          ),
        };
      }

      const keyFingerprintForTrust =
        input.level === "trusted"
          ? await fetchA2AKeyFingerprint(resolved.domain, network)
          : undefined;
      if (input.level === "trusted" && !keyFingerprintForTrust) {
        return {
          success: false,
          error: `Could not fetch an A2A signing key from ${resolved.domain}.`,
          code: "jwks_unavailable",
        };
      }

      const confirmationArgs =
        confirmationArgsStore.create<AgentSetStandingInput>(
          (confirmationToken) => ({
            agent: resolved.domain,
            level: input.level,
            confirmed: true,
            confirmationToken,
            ...(keyFingerprintForTrust
              ? { keyFingerprint: keyFingerprintForTrust }
              : {}),
          }),
        );

      const isTrusted = input.level === "trusted";
      return {
        needsConfirmation: true,
        toolName,
        summary: isTrusted
          ? `Grant inbound trusted A2A access to ${resolved.domain}?`
          : `Revoke inbound trusted A2A access from ${resolved.domain}?`,
        preview: isTrusted
          ? `This will grant inbound trusted A2A access to ${resolved.domain} and pin key fingerprint ${keyFingerprintForTrust}. It will not add or remove the directory contact.`
          : `This will revoke inbound trusted A2A access from ${resolved.domain}. The directory contact remains saved for outbound calls.`,
        args: confirmationArgs,
      };
    },
  };
}
