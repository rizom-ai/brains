import {
  EntityWriteConflictError,
  generateMarkdownWithFrontmatter,
  parseMarkdownWithFrontmatter,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  type ClaimedSystemType,
  internalFullScope,
  brainCharacterBodySchema,
  readBrainCharacterDocument,
  type ProfileCategory,
  type BrainCharacter,
} from "@brains/sdk/internal/service-runtime";
import { createHash } from "node:crypto";
import type { Logger } from "@brains/utils/logger";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import { z } from "@brains/utils/zod";

/**
 * The identity records a starter identity reads and writes: the brain's
 * character and its anchor's profile, as their steward keeps them.
 */
export type StarterIdentityStore = Pick<
  ClaimedSystemType,
  "getEntity" | "createEntity" | "updateEntity"
>;

const rawFrontmatterSchema = z.record(z.string(), z.unknown());

export const STARTER_ALIAS_REGISTER = {
  first: [
    "Arcane",
    "Astonishing",
    "Bold",
    "Cosmic",
    "Daring",
    "Deep",
    "Dynamic",
    "Electric",
    "Endless",
    "Fearless",
    "Hidden",
    "Infinite",
    "Keen",
    "Lucky",
    "Midnight",
    "Mighty",
    "Mystic",
    "Noble",
    "Phantom",
    "Profound",
    "Quiet",
    "Radiant",
    "Silent",
    "Solar",
    "Sonic",
    "Supreme",
    "Swift",
    "Thunderous",
    "Uncommon",
    "Vivid",
  ],
  second: [
    "Architect",
    "Cipher",
    "Diplomat",
    "Dreamer",
    "Explorer",
    "Genius",
    "Guide",
    "Herald",
    "Inventor",
    "Luminary",
    "Magician",
    "Mastermind",
    "Navigator",
    "Observer",
    "Operator",
    "Oracle",
    "Pioneer",
    "Sage",
    "Scholar",
    "Scribe",
    "Seeker",
    "Specialist",
    "Strategist",
    "Thinker",
    "Voyager",
    "Watcher",
    "Weaver",
    "Wizard",
  ],
} as const;

const LEGACY_BRAIN_CHARACTER_FINGERPRINTS = [
  {
    id: "brain-v2",
    character: {
      name: "Brain",
      role: "Knowledge assistant",
      purpose:
        "Help organize, understand, and retrieve information from your knowledge base",
      values: ["clarity", "accuracy", "helpfulness"],
    },
  },
  {
    id: "personal-brain-v1",
    character: {
      name: "Personal Brain",
      role: "Personal knowledge assistant",
      purpose:
        "Help organize, understand, and retrieve information from your personal knowledge base",
      values: ["clarity", "accuracy", "helpfulness"],
    },
  },
] as const satisfies readonly {
  id: string;
  character: BrainCharacter;
}[];

const LEGACY_ANCHOR_PROFILE_FINGERPRINTS = [
  {
    id: "unknown-person-v1",
    name: "Unknown",
    kind: "person",
  },
] as const;

export interface StarterIdentitySource {
  domain?: string | undefined;
  didWeb?: string | undefined;
}

export interface StarterIdentity {
  name: string;
}

export interface StarterCharacterGenerationRequest {
  starterName: string;
  profileKind?: string | undefined;
  profileCategory?: ProfileCategory | undefined;
  anchorEntity: BaseEntity | null;
  anchorIsAuthored: boolean;
}

export interface StarterIdentityMigrationResult {
  brainCharacter: "created" | "migrated" | "unchanged";
  anchorProfile: "created" | "migrated" | "unchanged";
  starterName: string;
}

function normalizeDomain(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return null;

  let host: string;
  try {
    const url = new URL(
      /^[a-z][a-z\d+.-]*:\/\//u.test(trimmed) ? trimmed : `https://${trimmed}`,
    );
    host = url.host;
  } catch {
    return null;
  }

  const normalized = host.replace(/\.$/u, "");
  return normalized || null;
}

function domainFromDidWeb(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  if (!normalized.startsWith("did:web:")) return null;
  const parts = normalized.slice("did:web:".length).split(":");
  if (parts.length !== 1 || !parts[0]) return null;
  try {
    return normalizeDomain(decodeURIComponent(parts[0]));
  } catch {
    return null;
  }
}

/** Resolve the canonical brain-domain derivation key. */
export function resolveStarterIdentityIdentifier(
  source: StarterIdentitySource,
): string | null {
  const domain = source.domain
    ? normalizeDomain(source.domain)
    : source.didWeb
      ? domainFromDidWeb(source.didWeb)
      : null;
  return domain ? `domain:${domain}` : null;
}

function digestIdentifier(identifier: string): Buffer {
  return createHash("sha256").update(identifier).digest();
}

function select<T>(values: readonly T[], digest: Buffer, offset: number): T {
  const byte = digest[offset] ?? 0;
  const value = values[byte % values.length];
  if (value === undefined)
    throw new Error("Starter identity register is empty");
  return value;
}

export function deriveStarterIdentity(identifier: string): StarterIdentity {
  const digest = digestIdentifier(`starter-alias:v1:${identifier}`);
  const name = `${select(STARTER_ALIAS_REGISTER.first, digest, 0)} ${select(STARTER_ALIAS_REGISTER.second, digest, 1)}`;
  return { name };
}

function parseRawContent(content: string): {
  metadata: Record<string, unknown>;
  body: string;
} | null {
  try {
    const parsed = parseMarkdownWithFrontmatter(content, rawFrontmatterSchema);
    return { metadata: parsed.metadata, body: parsed.content.trim() };
  } catch {
    return null;
  }
}

/** A character document in either stored form, its fields in the header. */
function parseCharacterContent(content: string): {
  metadata: Record<string, unknown>;
  body: string;
} | null {
  try {
    const { header, body } = readBrainCharacterDocument(content);
    return { metadata: header, body: body.trim() };
  } catch {
    return null;
  }
}

function hasExactKeys(
  metadata: Record<string, unknown>,
  expectedKeys: readonly string[],
): boolean {
  const actual = Object.keys(metadata).sort();
  const expected = [...expectedKeys].sort();
  return (
    actual.length === expected.length &&
    actual.every((key, index) => key === expected[index])
  );
}

export function isLegacyBrainCharacterContent(content: string): boolean {
  const parsed = parseCharacterContent(content);
  if (
    !parsed ||
    parsed.body ||
    !hasExactKeys(parsed.metadata, ["name", "role", "purpose", "values"])
  ) {
    return false;
  }

  const character = brainCharacterBodySchema.safeParse(parsed.metadata);
  if (!character.success) return false;

  return LEGACY_BRAIN_CHARACTER_FINGERPRINTS.some(({ character: legacy }) =>
    Boolean(
      character.data.name === legacy.name &&
      character.data.role === legacy.role &&
      character.data.purpose === legacy.purpose &&
      character.data.values.length === legacy.values.length &&
      character.data.values.every(
        (value, index) => value === legacy.values[index],
      ),
    ),
  );
}

export function isLegacyAnchorProfileContent(content: string): boolean {
  const parsed = parseRawContent(content);
  if (!parsed || parsed.body) return false;

  if (
    hasExactKeys(parsed.metadata, ["name"]) &&
    parsed.metadata["name"] === "Unknown"
  ) {
    return true;
  }

  if (!hasExactKeys(parsed.metadata, ["name", "kind"])) return false;
  return LEGACY_ANCHOR_PROFILE_FINGERPRINTS.some(
    (fingerprint) =>
      parsed.metadata["name"] === fingerprint.name &&
      parsed.metadata["kind"] === fingerprint.kind,
  );
}

function readBrainName(entity: BaseEntity | null): string | null {
  if (!entity) return null;
  const parsed = parseRawContent(entity.content);
  const name = parsed?.metadata["name"];
  return typeof name === "string" && name.trim() ? name : null;
}

export function createStarterBrainCharacterContent(
  character: BrainCharacter,
): string {
  return generateMarkdownWithFrontmatter("", character);
}

export function createStarterAnchorProfileContent(
  starterName: string,
  profileCategory?: ProfileCategory,
): string {
  const classification = profileCategory ?? "anchor";
  return generateMarkdownWithFrontmatter(
    `This brain picked **${starterName}** as its starter name. Replace this placeholder with the ${classification} identity the brain represents.`,
    {
      name: `Anchor for ${starterName}`,
      description: `Starter ${classification} profile; configuration is still needed.`,
      intro:
        "This is a generated placeholder, not an invented real-world identity.",
    },
  );
}

type IdentityType = "brain-character" | "anchor-profile";

function loadIdentityEntity(
  entityService: StarterIdentityStore,
  entityType: IdentityType,
): Promise<BaseEntity | null> {
  return entityService.getEntity({
    entityType,
    id: entityType,
    visibilityScope: internalFullScope("bootstrap singleton identity load"),
  });
}

/**
 * Write a starter record where there is none, or over a placeholder. What
 * someone wrote since `existing` was read is theirs, and stays.
 */
async function persistIdentityEntity(
  entityService: StarterIdentityStore,
  existing: BaseEntity | null,
  entityType: IdentityType,
  content: string,
  isPlaceholder: (content: string) => boolean,
): Promise<"unchanged" | "created" | "migrated"> {
  if (!existing) {
    try {
      await entityService.createEntity({
        entity: { id: entityType, entityType, content, metadata: {} },
        options: {
          conditionalWrite: { expectedRevision: null },
          bodyWrittenBy: "brain",
        },
      });
      return "created";
    } catch (error) {
      if (!(error instanceof EntityWriteConflictError)) throw error;
    }
  }
  const outcome = await writeOnCurrent<BaseEntity>({
    from: existing ?? undefined,
    read: () => loadIdentityEntity(entityService, entityType),
    change: (current) =>
      isPlaceholder(current.content) ? { ...current, content } : undefined,
    write: (entity, expectedContentHash) =>
      entityService.updateEntity({
        entity,
        options: { expectedContentHash, bodyWrittenBy: "brain" },
      }),
  });
  return outcome === "written" ? "migrated" : "unchanged";
}

export async function seedOrMigrateStarterIdentity(options: {
  entityService: StarterIdentityStore;
  identifier: string;
  profileKind?: string | undefined;
  profileCategory?: ProfileCategory | undefined;
  generateBrainCharacter: (
    request: StarterCharacterGenerationRequest,
  ) => Promise<Omit<BrainCharacter, "name">>;
  logger?: Logger | undefined;
}): Promise<StarterIdentityMigrationResult> {
  const {
    entityService,
    identifier,
    profileKind,
    profileCategory,
    generateBrainCharacter,
    logger,
  } = options;
  const [brainEntity, anchorEntity] = await Promise.all([
    loadIdentityEntity(entityService, "brain-character"),
    loadIdentityEntity(entityService, "anchor-profile"),
  ]);

  const starter = deriveStarterIdentity(identifier);
  const brainNeedsGeneration =
    !brainEntity || isLegacyBrainCharacterContent(brainEntity.content);
  const anchorIsAuthored = Boolean(
    anchorEntity && !isLegacyAnchorProfileContent(anchorEntity.content),
  );

  let generatedCharacter: BrainCharacter | null = null;
  if (brainNeedsGeneration) {
    const generated = await generateBrainCharacter({
      starterName: starter.name,
      ...(profileKind && { profileKind }),
      ...(profileCategory && { profileCategory }),
      anchorEntity,
      anchorIsAuthored,
    });
    generatedCharacter = { name: starter.name, ...generated };
    brainCharacterBodySchema.parse(generatedCharacter);
  }

  let brainCharacter: StarterIdentityMigrationResult["brainCharacter"] =
    "unchanged";
  if (generatedCharacter) {
    brainCharacter = await persistIdentityEntity(
      entityService,
      brainEntity,
      "brain-character",
      createStarterBrainCharacterContent(generatedCharacter),
      isLegacyBrainCharacterContent,
    );
  }

  const usedCharacter =
    brainCharacter === "unchanged" ? null : generatedCharacter;
  // Someone wrote their own while one was being generated: that is its name.
  const ownBrain =
    generatedCharacter && !usedCharacter
      ? await loadIdentityEntity(entityService, "brain-character")
      : brainEntity;
  const representedBrainName =
    usedCharacter?.name ?? readBrainName(ownBrain) ?? starter.name;

  let anchorProfile: StarterIdentityMigrationResult["anchorProfile"] =
    "unchanged";
  if (!anchorEntity || isLegacyAnchorProfileContent(anchorEntity.content)) {
    anchorProfile = await persistIdentityEntity(
      entityService,
      anchorEntity,
      "anchor-profile",
      createStarterAnchorProfileContent(representedBrainName, profileCategory),
      isLegacyAnchorProfileContent,
    );
  }

  const result = {
    brainCharacter,
    anchorProfile,
    starterName: starter.name,
  } satisfies StarterIdentityMigrationResult;

  if (brainCharacter !== "unchanged" || anchorProfile !== "unchanged") {
    logger?.info("Seeded or migrated starter identity", result);
  }

  return result;
}
