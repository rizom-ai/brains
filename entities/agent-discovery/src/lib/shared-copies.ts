import {
  a2aSharedEntityContract,
  SHARED_COPY_ENTITY_TYPE,
  type SharedEntity,
} from "@brains/contracts";
import {
  internalFullScope,
  type ContentVisibility,
  type ServiceEntityReads,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  formatEntryAddress,
  parseEntryAddress,
  type EntryAddress,
} from "@brains/utils/entry-address";
import { sha256Hex } from "@brains/utils/hash";
import { getErrorMessage } from "@brains/utils/error";
import { fitSlug, slugify } from "@brains/utils/string-utils";
import {
  sharedCopyMetadataSchema,
  type SharedCopyMetadata,
} from "../schemas/shared-copy";
import type { AgentContext } from "./agent-context";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import {
  writeOnCurrent,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";

/**
 * This brain's copy of a peer's entity. An admin takes it, again after it
 * was withdrawn too, and drops it; its owner's changes reach an active copy
 * only, so nothing the brain does on its own brings one back.
 */
export const sharedCopyMachine: StateMachine<
  SharedCopyMetadata["sourceState"] | "none",
  "take" | "refresh" | "withdraw" | "drop"
> = defineStateMachine({
  name: "shared copy",
  initial: ["none"],
  states: ["none", "active", "withdrawn"],
  steps: {
    take: { from: ["none", "active", "withdrawn"], to: "active" },
    refresh: { from: ["active"], to: "active" },
    withdraw: { from: ["active"], to: "withdrawn" },
    drop: { from: ["active", "withdrawn"], to: "none" },
  },
});

/** The entity a copy is taken from: the brain it is on, its type and its id there. */
export type SharedCopySource = EntryAddress & { brain: string };

/** What taking, refreshing and dropping copies reads and writes. */
export interface SharedCopyContext {
  readonly entityService: AgentContext["entityService"];
  readonly messaging: AgentContext["messaging"];
  /** A document read as this brain's adapter for its type reads it, written nowhere. */
  readonly deserializeEntity: ServiceEntityReads["deserializeEntity"];
}

const everyCopy = internalFullScope(
  "the brain keeps the copies it took, at whatever visibility",
);

export interface Refusal {
  success: false;
  code: string;
  error: string;
}

/** What a peer answered when asked for one entity. */
export type PeerAnswer =
  | { kind: "found"; entity: SharedEntity }
  /** The peer says it shares no such entity with this brain. */
  | { kind: "not-shared" }
  /** No answer to rely on: unreachable, unsigned, unverified, not approved. */
  | { kind: "no-answer"; code: string; error: string };

/**
 * Ask the peer for one entity, over A2A's entity-sharing extension. The
 * A2A interface verifies the peer's signature before it hands the entity
 * over, so what is found here is the peer's own.
 */
export async function askPeer(
  context: Pick<SharedCopyContext, "messaging">,
  wanted: { agent: string; entityType: string; id: string },
): Promise<PeerAnswer> {
  const asked = await context.messaging.request(
    a2aSharedEntityContract,
    wanted,
  );
  if (asked.status === "unavailable") {
    return {
      kind: "no-answer",
      code: "a2a_unavailable",
      error: "This brain has no A2A interface to ask a peer through.",
    };
  }
  if (asked.status === "failed") {
    return {
      kind: "no-answer",
      code: asked.error.code,
      error: asked.error.message,
    };
  }
  const answer = asked.data;
  if (answer.status === "found")
    return { kind: "found", entity: answer.entity };
  if (answer.status === "not-found") return { kind: "not-shared" };
  return { kind: "no-answer", code: answer.code, error: answer.error };
}

/** The longest readable part of a copy's id, in bytes of UTF-8. */
const MAX_COPY_NAME_BYTES = 180;

/**
 * A new copy's id: the peer, the entity's type and its id there, readable,
 * and a hash of its address, which tells apart what reads the same: an
 * owner's `a.b` and `a-b` are two entities. The readable part is cut to leave
 * the hash room in a file name. A copy is found by its address, so one taken
 * under an earlier form of id is found and keeps it.
 */
export function sharedCopyId(source: SharedCopySource): string {
  const part = (value: string): string =>
    slugify(value.replace(/[.:~_/]+/g, "-"));
  const name = [source.brain, source.type, source.id].map(part).join("--");
  const hash = sha256Hex(formatEntryAddress(source)).slice(0, 16);
  return `${fitSlug(name, MAX_COPY_NAME_BYTES)}--${hash}`;
}

/** An owner's document as its header, as written, and its body. */
function documentParts(markdown: string): { header?: string; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(markdown);
  if (!match) return { body: markdown };
  const [, header = "", body = ""] = match;
  return { header, body: body.replace(/^\n+/, "") };
}

export type TakeOutcome =
  | { ok: true; copyId: string; title: string }
  | { ok: false; code: string; error: string };

/**
 * Check that this brain could hold a peer's entity: it has the type, and
 * the document fits its own schema for it. The schema decides, so no list
 * of types is kept anywhere.
 */
export function readAsOwnType(
  context: Pick<SharedCopyContext, "entityService" | "deserializeEntity">,
  entity: SharedEntity,
): { ok: true; title: string } | { ok: false; code: string; error: string } {
  if (
    entity.entityType === SHARED_COPY_ENTITY_TYPE ||
    !context.entityService.hasEntityType(entity.entityType)
  ) {
    return {
      ok: false,
      code: "unknown_type",
      error: `This brain has no ${entity.entityType} type, so it cannot hold one.`,
    };
  }
  try {
    const parsed = context.deserializeEntity(
      entity.markdown,
      entity.entityType,
    );
    const title = parsed.metadata?.["title"] ?? parsed.metadata?.["name"];
    return { ok: true, title: typeof title === "string" ? title : entity.id };
  } catch (error) {
    return {
      ok: false,
      code: "invalid_entity",
      error: `The ${entity.entityType} does not fit this brain's schema for that type: ${getErrorMessage(error)}`,
    };
  }
}

/** The copy this brain holds of one entity, active or withdrawn, by its address. */
export async function findSharedCopy(
  entityReads: Pick<SharedCopyContext["entityService"], "listEntities">,
  source: SharedCopySource,
  visibilityScope: ContentVisibility = everyCopy,
): Promise<BaseEntity | undefined> {
  const [copy] = await entityReads.listEntities({
    entityType: SHARED_COPY_ENTITY_TYPE,
    options: {
      limit: 1,
      filter: {
        metadata: { address: formatEntryAddress(source) },
        visibilityScope,
      },
    },
  });
  return copy;
}

interface HeldCopy {
  entity: BaseEntity;
  metadata: SharedCopyMetadata;
}

/** The copies this brain holds whose owner still shares them, of one peer or all. */
export async function activeCopies(
  context: Pick<SharedCopyContext, "entityService">,
  agent?: string,
): Promise<HeldCopy[]> {
  const held = await context.entityService.listEntities({
    entityType: SHARED_COPY_ENTITY_TYPE,
    options: { filter: { visibilityScope: everyCopy } },
  });
  return held.flatMap((entity) => {
    const metadata = sharedCopyMetadataSchema.safeParse(entity.metadata).data;
    return metadata?.sourceState === "active" &&
      (agent === undefined ||
        parseEntryAddress(metadata.address)?.brain === agent)
      ? [{ entity, metadata }]
      : [];
  });
}

/** What a copy holds of its owner's entity. */
function copyFields(
  source: SharedCopySource,
  entity: SharedEntity,
  title: string,
  receivedAt: string,
): Pick<BaseEntity, "content"> & { metadata: SharedCopyMetadata } {
  const { header, body } = documentParts(entity.markdown);
  return {
    content: body,
    metadata: {
      title,
      address: formatEntryAddress(source),
      sourceState: "active",
      sourceContentHash: entity.contentHash,
      receivedAt,
      sourceSignedAt: entity.attestation.signedAt,
      sourceKeyId: entity.attestation.keyId,
      sourceSignature: entity.attestation.signature,
      ...(header !== undefined && { sourceHeader: header }),
    },
  };
}

/** Change a copy as it now is; one dropped meanwhile is not written again. */
function changeCopy(
  context: Pick<SharedCopyContext, "entityService">,
  copy: BaseEntity,
  change: (
    metadata: SharedCopyMetadata | undefined,
  ) => { content: string; metadata: SharedCopyMetadata } | undefined,
): Promise<WriteOnCurrentOutcome> {
  return writeOnCurrent<BaseEntity>({
    read: () =>
      context.entityService.getEntity({
        entityType: copy.entityType,
        id: copy.id,
        visibilityScope: everyCopy,
      }),
    change: (current) => {
      const changed = change(
        sharedCopyMetadataSchema.safeParse(current.metadata).data,
      );
      return changed && { ...current, ...changed };
    },
    write: (entity, expectedContentHash) =>
      context.entityService.updateEntity({
        entity,
        options: { expectedContentHash },
      }),
  });
}

/**
 * Store a peer's entity as this brain's copy of it, over the copy it
 * already has when there is one. Readable by this brain's trusted users,
 * never by the public.
 */
export async function storeSharedCopy(
  context: Pick<SharedCopyContext, "entityService" | "deserializeEntity">,
  agent: string,
  entity: SharedEntity,
  now: string = new Date().toISOString(),
): Promise<TakeOutcome> {
  const readable = readAsOwnType(context, entity);
  if (!readable.ok) return readable;

  const source = { brain: agent, type: entity.entityType, id: entity.id };
  const existing = await findSharedCopy(context.entityService, source);
  const copyId = existing?.id ?? sharedCopyId(source);
  const outcome = existing
    ? await changeCopy(context, existing, (kept) =>
        copyFields(source, entity, readable.title, kept?.receivedAt ?? now),
      )
    : "gone";
  if (outcome === "gone") {
    await context.entityService.createEntity({
      entity: {
        id: copyId,
        entityType: SHARED_COPY_ENTITY_TYPE,
        ...copyFields(source, entity, readable.title, now),
        visibility: "shared",
        created: now,
        updated: now,
      },
    });
  }
  return { ok: true, copyId, title: readable.title };
}

/**
 * Erase a copy down to a stub: the owner's words go, and what stays says
 * that it existed, whose it was, and the hash the owner signed, so what
 * this brain had can still be proven.
 */
export async function eraseToStub(
  context: Pick<SharedCopyContext, "entityService">,
  copy: HeldCopy,
  now: string = new Date().toISOString(),
): Promise<void> {
  await changeCopy(context, copy.entity, (current) => {
    if (!current) return undefined;
    const sourceState = sharedCopyMachine.next(current.sourceState, "withdraw");
    if (!sourceState || sourceState === "none") return undefined;
    const { sourceHeader: _ownersFields, ...kept } = current;
    return {
      content: "",
      metadata: { ...kept, sourceState, withdrawnAt: now },
    };
  });
}

/**
 * Take an owner's new text into a copy still active: one dropped or erased
 * while its owner was asked stays so. A text that no longer fits this
 * brain's schema is not taken; the copy stays as it was.
 */
async function refreshCopy(
  context: Pick<SharedCopyContext, "entityService" | "deserializeEntity">,
  copy: HeldCopy,
  source: SharedCopySource,
  entity: SharedEntity,
): Promise<void> {
  const readable = readAsOwnType(context, entity);
  if (!readable.ok) return;
  await changeCopy(context, copy.entity, (current) =>
    current && sharedCopyMachine.can(current.sourceState, "refresh")
      ? copyFields(source, entity, readable.title, current.receivedAt)
      : undefined,
  );
}

/** Erase every copy this brain took from one peer. Returns how many. */
export async function eraseCopiesFrom(
  context: Pick<SharedCopyContext, "entityService">,
  agent: string,
): Promise<number> {
  const held = await activeCopies(context, agent);
  for (const copy of held) await eraseToStub(context, copy);
  return held.length;
}

/**
 * Bring every copy up to what its owner shares now. An owner's new text is
 * taken; an owner that says it shares the entity no longer has its copy
 * erased to a stub; an owner that gives no answer to rely on changes
 * nothing, since being unreachable is never a withdrawal.
 */
export async function refreshSharedCopies(
  context: SharedCopyContext,
  signal?: AbortSignal,
): Promise<void> {
  for (const copy of await activeCopies(context)) {
    if (signal?.aborted) return;
    const source = parseEntryAddress(copy.metadata.address);
    if (source?.brain === undefined) continue;
    const answer = await askPeer(context, {
      agent: source.brain,
      entityType: source.type,
      id: source.id,
    });
    if (answer.kind === "not-shared") {
      await eraseToStub(context, copy);
    } else if (
      answer.kind === "found" &&
      answer.entity.contentHash !== copy.metadata.sourceContentHash
    ) {
      await refreshCopy(
        context,
        copy,
        { ...source, brain: source.brain },
        answer.entity,
      );
    }
  }
}
