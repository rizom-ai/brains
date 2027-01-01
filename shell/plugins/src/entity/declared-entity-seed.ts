import {
  EntityWriteConflictError,
  internalFullScope,
} from "@brains/entity-service";
import { onEvent } from "../internal/on-event";
import { SYSTEM_CHANNELS } from "../system-channels";
import type { AnyEntityDefinition } from "./entity-definition-contract";
import type {
  EntitySeedDefinition,
  EntitySeedTrigger,
} from "./entity-storage-contract";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";

/** A declared type's default record, planted before anyone authors one. */

/**
 * Named seed triggers map to internal channels here, so the public surface
 * never names a channel.
 */
const SEED_TRIGGER_CHANNELS: Record<EntitySeedTrigger, string> = {
  "startup-content-settled": SYSTEM_CHANNELS.startupContentSettled,
};

export function subscribeSeed(
  host: DeclaredEntityHost,
  seed: EntitySeedDefinition<AnyEntityDefinition["metadata"]> | undefined,
): Release[] {
  if (!seed) return [];
  return [
    onEvent(host.context().messaging, SEED_TRIGGER_CHANNELS[seed.on], () =>
      plantSeed(host, seed),
    ),
  ];
}

/** Create-if-absent: a seed never overwrites authored content. */
async function plantSeed(
  host: DeclaredEntityHost,
  seed: EntitySeedDefinition<AnyEntityDefinition["metadata"]>,
): Promise<void> {
  const { entityService } = host.context();
  const existing = await entityService.getEntity({
    entityType: host.entityType,
    id: seed.id,
    visibilityScope: internalFullScope(
      "seed checks whether its default exists; no content returned",
    ),
  });
  if (existing) return;
  try {
    await entityService.createEntity({
      entity: {
        id: seed.id,
        entityType: host.entityType,
        content: seed.content(),
        metadata: seed.metadata ?? {},
      },
      options: {
        conditionalWrite: { expectedRevision: null },
        carriesNoReadContent: true,
        bodyWrittenBy: "brain",
      },
    });
  } catch (error) {
    // Someone created it between the read and the write; theirs stays.
    if (!(error instanceof EntityWriteConflictError)) throw error;
  }
}
