import { ENTITY_SHARING_EXTENSION_URI } from "@brains/contracts";
import type { AgentCard, AgentSkill, AgentExtension } from "@a2a-js/sdk";
import {
  type BrainCharacter,
  type AnchorProfile,
  type ResolvedProfileKind,
  type ToolInfo,
  type PublicSkill,
  ANCHOR_EXTENSION_URI,
} from "@brains/sdk/internal/interface-runtime";

/**
 * The agent's own version, which the protocol requires and leaves to the
 * provider to define. It names the agent, not the software it runs on, so a
 * new build does not change it and the card does not tell which build runs.
 */
const AGENT_VERSION = "1";

export interface AgentCardOptions {
  /** Brain character identity */
  character: BrainCharacter;
  /** Anchor (owner) profile */
  profile: AnchorProfile;
  /** Domain the brain is served at */
  domain?: string;
  /** Explicit public base URL override, used when mounted on a shared host */
  baseUrl?: string;
  /** Organization name for the provider field */
  organization?: string;
  /** Composition-selected semantic kind and derived structural category */
  profileKind?: ResolvedProfileKind | null;
  /** Registered tools (filtered by public permission) */
  tools: ToolInfo[];
  /** Canonical public skills — replaces tool-based skills when present */
  skills?: PublicSkill[];
  /** Whether bearer token auth is configured */
  authEnabled?: boolean;
}

/**
 * Build an A2A Agent Card from brain identity and registered tools.
 *
 * The card is generated dynamically at runtime after all plugins
 * have registered, so it always reflects the current capabilities.
 */
/**
 * Build a human-readable description for the Agent Card.
 * Includes who the agent belongs to and what it does.
 */
function buildDescription(
  character: BrainCharacter,
  profile: AnchorProfile,
): string {
  return `${character.name} is ${profile.name}'s ${character.role}. Its purpose is: ${character.purpose}.`;
}

/** The origin the card names as this brain's: its domain, else local dev. */
export function agentCardBaseUrl(domain?: string): string {
  return domain ? `https://${domain}` : "http://localhost:8080";
}

export function buildAgentCard(options: AgentCardOptions): AgentCard {
  const { character, profile, domain, organization, tools } = options;

  const baseUrl = options.baseUrl ?? agentCardBaseUrl(domain);
  const url = `${baseUrl}/a2a`;

  // Runtime card publishers supply the canonical extraction. Keep the tool
  // fallback for direct callers constructing a card in isolation.
  const cardSkills: AgentSkill[] =
    options.skills && options.skills.length > 0
      ? options.skills
      : tools.map((tool) => ({
          id: tool.name,
          name: tool.name,
          description: tool.description,
          tags: [],
          examples: [],
        }));

  // Build anchor-profile extension
  const anchorParams: Record<string, unknown> = {
    name: profile.name,
  };
  if (options.profileKind) {
    anchorParams["kind"] = options.profileKind.kind;
    anchorParams["category"] = options.profileKind.category;
  }
  if (profile.description) anchorParams["description"] = profile.description;
  if (organization) anchorParams["organization"] = organization;

  const extensions: AgentExtension[] = [
    {
      uri: ANCHOR_EXTENSION_URI,
      description: "Anchor identity for this brain",
      params: anchorParams,
    },
    {
      uri: ENTITY_SHARING_EXTENSION_URI,
      description:
        "Serves this brain's shared entities to peers it trusts, one by its type and id",
    },
  ];

  return {
    name: character.name,
    description: buildDescription(character, profile),
    url,
    version: AGENT_VERSION,
    protocolVersion: "0.2.2",
    capabilities: {
      streaming: true,
      pushNotifications: false,
      extensions,
    },
    skills: cardSkills,
    // Brains it trusts may ask for a fuller card with its shared skills.
    // Every brain says so, whether or not it has any, so the flag reveals
    // nothing.
    supportsAuthenticatedExtendedCard: true,
    defaultInputModes: ["text/plain"],
    defaultOutputModes: ["text/plain"],
    ...(organization && {
      provider: {
        organization,
        url,
      },
    }),
    ...(options.authEnabled && {
      securitySchemes: {
        bearerAuth: {
          type: "http" as const,
          scheme: "bearer",
        },
      },
      security: [{ bearerAuth: [] }],
    }),
  };
}
