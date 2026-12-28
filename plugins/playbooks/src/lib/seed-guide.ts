import type { PlaybookSeed, PlaybookSeedResult } from "@brains/contracts";
import {
  SdkError,
  type EntityReader,
  type OwnedEntityWriter,
} from "@brains/sdk/services";
import {
  internalFullScope,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { parseMarkdown } from "@brains/utils/markdown";
import { playbookEntity, playbookFrontmatterSchema } from "../entity";
import { guideFingerprint } from "./guide-fingerprint";

interface GuideSeeder {
  readonly runtime: ServiceRuntime;
  readonly entities: EntityReader & OwnedEntityWriter<typeof playbookEntity>;
  /** Whether someone is partway through this version of a guide. */
  readonly inProgress: (
    playbookId: string,
    version: string,
  ) => Promise<boolean>;
}

const UNCHANGED: PlaybookSeedResult = { created: false, updated: false };

/**
 * Plants a bundled guide where there is none, and brings an earlier shipped
 * version of it up to date. A guide someone edited stays as it is.
 */
export async function seedGuide(
  { runtime, entities, inProgress }: GuideSeeder,
  request: PlaybookSeed,
): Promise<PlaybookSeedResult> {
  // Any stored record with the id, as the class looked: one whose metadata no
  // longer validates is still the owner's.
  const existing = await runtime.entityReads.getEntity({
    entityType: playbookEntity.type,
    id: request.id,
    visibilityScope: internalFullScope("bundled playbook seed existence check"),
    // Whole, as the shipped versions are compared.
    source: true,
  });
  // Handed in whole, as an import hands a file: the record states what the
  // bundled file states, its defaults included, in its order.
  const next = {
    content: request.markdown,
    contentForm: "document" as const,
    metadata: playbookFrontmatterSchema.parse(
      parseMarkdown(request.markdown).frontmatter,
    ),
  };
  if (!existing) {
    await entities.create(playbookEntity, { id: request.id, ...next });
    return { created: true, updated: false };
  }

  const version = guideFingerprint(existing.content);
  if (
    version === undefined ||
    version === guideFingerprint(request.markdown) ||
    !request.shipped?.includes(version)
  )
    return UNCHANGED;
  const record = await entities.get(playbookEntity, request.id);
  if (record?.contentHash !== existing.contentHash) return UNCHANGED;
  if (await inProgress(record.id, record.contentHash)) {
    runtime.logger.info("Guide update waits for an open run", {
      playbookId: record.id,
    });
    return UNCHANGED;
  }
  try {
    await entities.update(playbookEntity, record, next);
  } catch (error) {
    // Edited in this very moment, so it is someone's own now.
    if (error instanceof SdkError && error.code === "conflict")
      return UNCHANGED;
    throw error;
  }
  runtime.logger.info("Brought a bundled guide up to date", {
    playbookId: record.id,
  });
  return { created: false, updated: true };
}
