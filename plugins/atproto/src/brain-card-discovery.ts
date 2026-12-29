import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { UnsafePublicResourceError } from "@brains/utils/safe-public-fetch";
import { type AtprotoConfig } from "./config";
import type { AtprotoIdentityResolver } from "./identity-resolver";
import { DiscoveryRejectionError } from "./identity-resolver";
import type { AtprotoContext } from "./atproto-context";
import {
  type DiscoverBrainCardResult,
  type DiscoverBrainCardsOptions,
  type DiscoverBrainCardsResult,
} from "./publish-contracts";
import {
  atprotoBrainCardConflictChannel,
  atprotoBrainCardDiscoveredChannel,
  atprotoBrainCardDiscoveredPayloadSchema,
  canonicalAtprotoLexicons,
  validateAtprotoRecord,
  type AtprotoBrainCardRecord,
} from "@brains/atproto-contracts";

export const brainCardLexicon: (typeof canonicalAtprotoLexicons)["ai.rizom.brain.card"] =
  canonicalAtprotoLexicons["ai.rizom.brain.card"];

export const BRAIN_CARD_COLLECTION = "ai.rizom.brain.card";
export const BRAIN_CARD_RKEY = "self";

const MAX_DISCOVERY_REPOS = 50;

/**
 * Peers' brain cards, read from their repos and admitted as discovered
 * agents: each card checked against its lexicon, its identity, the
 * configured domains and skills, and the agents the brain already knows.
 */
export class BrainCardDiscovery {
  private readonly identity: AtprotoIdentityResolver;
  private readonly config: AtprotoConfig;

  constructor(identity: AtprotoIdentityResolver, config: AtprotoConfig) {
    this.identity = identity;
    this.config = config;
  }

  async discoverBrainCards(
    context: AtprotoContext,
    options: DiscoverBrainCardsOptions,
  ): Promise<DiscoverBrainCardsResult> {
    const repos = [...new Set(options.repos.map((repo) => repo.trim()))].filter(
      (repo) => repo.length > 0,
    );
    if (repos.length === 0) {
      throw new Error(
        "AT Protocol discovery requires at least one repo DID or handle",
      );
    }
    if (repos.length > MAX_DISCOVERY_REPOS) {
      throw new Error(
        `AT Protocol discovery accepts at most ${MAX_DISCOVERY_REPOS} repos per batch`,
      );
    }

    const seenRecords = new Set<string>();
    const results: DiscoverBrainCardResult[] = [];
    for (const repo of repos) {
      try {
        const resolved = await this.identity.repos.open(repo);
        const record = await resolved.getRecord({
          collection: BRAIN_CARD_COLLECTION,
          rkey: BRAIN_CARD_RKEY,
        });
        const returnedRepo = parseAtUriRepo(record.uri);
        if (returnedRepo !== resolved.repoDid) {
          throw new DiscoveryRejectionError(
            `Returned AT URI repo does not match candidate ${resolved.repoDid}`,
          );
        }
        if (
          record.uri !==
          `at://${resolved.repoDid}/${BRAIN_CARD_COLLECTION}/${BRAIN_CARD_RKEY}`
        ) {
          throw new DiscoveryRejectionError(
            "Returned AT URI is not the canonical brain-card record",
          );
        }

        try {
          validateAtprotoRecord(brainCardLexicon, record.value);
        } catch (error) {
          throw new DiscoveryRejectionError(getErrorMessage(error));
        }
        const validatedCard = atprotoBrainCardDiscoveredPayloadSchema.parse({
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          record: record.value,
        }).record;
        await this.identity.verifyBrainCardIdentity(
          resolved.repoDid,
          validatedCard,
        );
        const created = await this.applyDiscoveryAdmission(
          context,
          resolved.repoDid,
          validatedCard,
          options.allowNewCandidates ?? true,
        );

        const recordKey = `${resolved.repoDid}:${record.uri}:${record.cid}`;
        if (seenRecords.has(recordKey)) {
          results.push({
            repo,
            status: "skipped",
            repoDid: resolved.repoDid,
            uri: record.uri,
            cid: record.cid,
            retryable: false,
            error: "Duplicate brain card in discovery batch",
          });
          continue;
        }
        seenRecords.add(recordKey);
        await context.messaging.broadcast(atprotoBrainCardDiscoveredChannel, {
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          record: validatedCard,
        });
        results.push({
          repo,
          status: "discovered",
          repoDid: resolved.repoDid,
          uri: record.uri,
          cid: record.cid,
          created,
        });
      } catch (error) {
        results.push({
          repo,
          status: "skipped",
          retryable:
            !(error instanceof DiscoveryRejectionError) &&
            !(error instanceof UnsafePublicResourceError),
          error: getErrorMessage(error),
        });
      }
    }

    return {
      discovered: results.filter((result) => result.status === "discovered")
        .length,
      skipped: results.filter((result) => result.status === "skipped").length,
      results,
    };
  }

  private async applyDiscoveryAdmission(
    context: AtprotoContext,
    repoDid: string,
    record: AtprotoBrainCardRecord,
    allowNewCandidate: boolean,
  ): Promise<boolean> {
    if (!record.siteUrl) {
      throw new DiscoveryRejectionError(
        "Brain card does not advertise a callable web channel",
      );
    }
    const domain = new URL(record.siteUrl).hostname.toLowerCase();
    const deniedDomain = this.config.jetstream.denyDomains
      .map((entry) => entry.toLowerCase())
      .find((entry) => domain === entry || domain.endsWith(`.${entry}`));
    if (deniedDomain) {
      throw new DiscoveryRejectionError(
        `Brain card matched denied domain ${deniedDomain}`,
      );
    }

    const skillKeywords = this.config.jetstream.skillKeywords.map((entry) =>
      entry.toLowerCase(),
    );
    if (skillKeywords.length > 0) {
      const searchable = record.skills
        .flatMap((skill) => [
          skill.name,
          skill.description,
          ...(skill.tags ?? []),
        ])
        .join("\n")
        .toLowerCase();
      if (!skillKeywords.some((keyword) => searchable.includes(keyword))) {
        throw new DiscoveryRejectionError(
          "Brain card did not match configured skill keywords",
        );
      }
    }

    const agents = await context.entityService.listEntities({
      entityType: "agent",
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "jetstream discovery agent dedupe",
          ),
        },
      },
    });
    const existingByDomain = agents.find((agent) => agent.id === domain);
    const existingByRepo = agents.find(
      (agent) => agent.metadata["repoDid"] === repoDid,
    );
    const existingDomainRepo = existingByDomain?.metadata["repoDid"];
    const existingDomainBrain = existingByDomain?.metadata["brainDid"];
    const hasDomainRepoCollision =
      typeof existingDomainRepo === "string" && existingDomainRepo !== repoDid;
    const hasDomainBrainCollision =
      existingDomainRepo === undefined &&
      typeof existingDomainBrain === "string" &&
      existingDomainBrain !== record.brain.did;
    const hasRepoDomainCollision =
      existingByRepo !== undefined && existingByRepo.id !== domain;
    if (
      hasDomainRepoCollision ||
      hasDomainBrainCollision ||
      hasRepoDomainCollision
    ) {
      const existingRepoDid =
        typeof existingDomainRepo === "string" ? existingDomainRepo : undefined;
      await context.messaging.broadcast(atprotoBrainCardConflictChannel, {
        domain,
        ...(existingRepoDid && { existingRepoDid }),
        candidateRepoDid: repoDid,
        observedAt: new Date().toISOString(),
        reason: "ATProto agent identity collision",
      });
      throw new DiscoveryRejectionError(
        `ATProto agent identity collision for ${domain}`,
      );
    }

    const existing = existingByDomain ?? existingByRepo;
    if (existing) return false;
    if (!allowNewCandidate) {
      throw new DiscoveryRejectionError(
        "Jetstream new-agent creation rate cap reached",
      );
    }
    const pendingCount = agents.filter(
      (agent) => agent.metadata["status"] === "discovered",
    ).length;
    if (pendingCount >= this.config.jetstream.pendingCandidateCeiling) {
      throw new DiscoveryRejectionError(
        "Jetstream pending-candidate ceiling reached",
      );
    }
    return true;
  }
}

function parseAtUriRepo(uri: string): string | undefined {
  const match = /^at:\/\/([^/]+)/.exec(uri);
  return match?.[1];
}
