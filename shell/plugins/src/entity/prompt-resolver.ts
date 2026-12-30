import type {
  BaseEntity,
  EntityContentForm,
  IEntityService,
} from "@brains/entity-service";
import {
  generateMarkdownWithFrontmatter,
  internalFullScope,
  parseMarkdownWithFrontmatter,
} from "@brains/entity-service";
import type { TemplateRegistry } from "@brains/templates";
import { getErrorMessage } from "@brains/utils/error";
import { computeContentHash } from "@brains/utils/hash";
import { formatLabel } from "@brains/utils/string-utils";
import {
  writeOnCurrent,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";
import { z } from "@brains/utils/zod";

/** A prompt copy is written as its whole document: its fields above its body. */
/** A default's copy, or what is kept about one: text the brain ships. */
const asShipped = {
  contentForm: "document",
  carriesNoReadContent: true,
} as const;

/**
 * A prompt's visibility says who may read its text, never whether the brain
 * uses it: the brain reads its own prompts at full scope, so a Shared or
 * Restricted prompt still applies and is never taken for a missing one.
 */
const promptReadScope = internalFullScope(
  "the brain reads its own prompt, whatever its visibility",
);

function targetToEntityId(target: string): string {
  return target.replace(/:/g, "-");
}

function targetToTitle(target: string): string {
  return formatLabel(target.replace(/[:.]/g, " "));
}

/**
 * Whether a stored title is one materialization wrote in an earlier form: the
 * same words as today's, only cased differently ("Social Media Linkedin",
 * "Blog Generation"). A title edited by hand says something else.
 */
function isEarlierGeneratedTitle(stored: unknown, title: string): boolean {
  return (
    typeof stored === "string" &&
    stored !== title &&
    stored.toLowerCase() === title.toLowerCase()
  );
}

const promptFrontmatterSchema = z.record(z.string(), z.unknown());

function parsePrompt(content: string): {
  body: string;
  frontmatter: Record<string, unknown>;
} {
  const parsed = parseMarkdownWithFrontmatter(content, promptFrontmatterSchema);
  return { body: parsed.content, frontmatter: parsed.metadata };
}

/**
 * A prompt copy's text as an ordinary read hands it back: a body is the
 * text, whatever it opens with; a document is the text below its header.
 */
function promptBody(content: string, form: EntityContentForm): string {
  return form === "body" ? content.trim() : parsePrompt(content).body;
}

// Materialization reads a copy as stored (`source: true`): a declared prompt's
// ordinary reads carry its body alone, and the copy's frontmatter, authored
// keys included, is what it compares and writes back.

/** Bodies compare trimmed: writing frontmatter may add or drop surrounding newlines. */
function hashPromptBody(body: string): string {
  return computeContentHash(body.trim());
}

/** A prompt entity holding a default, stamped with the hash it was written from. */
function defaultPromptEntity(
  target: string,
  fallback: string,
): {
  id: string;
  entityType: "prompt";
  content: string;
  metadata: Record<string, unknown>;
} {
  const id = targetToEntityId(target);
  const title = targetToTitle(target);
  const defaultHash = hashPromptBody(fallback);
  return {
    id,
    entityType: "prompt",
    content: generateMarkdownWithFrontmatter(fallback, {
      title,
      target,
      defaultHash,
    }),
    metadata: { title, target, slug: id, defaultHash },
  };
}

/** Read an override without global caches, materialization, or tolerated read errors. */
export async function readPromptOverride(
  entityService: Pick<IEntityService, "getEntity" | "getEntityReadForm">,
  target: string,
  fallback: string,
  signal?: AbortSignal,
): Promise<string> {
  const entity = await entityService.getEntity({
    entityType: "prompt",
    id: targetToEntityId(target),
    visibilityScope: promptReadScope,
    ...(signal && { signal }),
  });
  return entity?.content
    ? promptBody(entity.content, entityService.getEntityReadForm("prompt"))
    : fallback;
}

/**
 * Per brain, the targets whose default has been materialized once; bodies are
 * never cached. Keyed by the entity store, so each shell keeps its own and
 * drops it with the store.
 */
const materializedByStore = new WeakMap<object, Set<string>>();

function materializedIn(entityService: object): Set<string> {
  const existing = materializedByStore.get(entityService);
  if (existing) return existing;
  const created = new Set<string>();
  materializedByStore.set(entityService, created);
  return created;
}

/**
 * Resolve a prompt by target name.
 *
 * Looks up a prompt entity in the database. If found, returns its text
 * as its read form holds it. If not found, creates the
 * entity from the fallback default (materializing it in DB + on disk via
 * directory-sync auto-export), then returns the fallback.
 *
 * Every call reads the entity, so an edited prompt applies to the next call.
 */
/** The entity reads and writes prompt resolution performs. */
export type PromptEntityStore = Pick<
  IEntityService,
  "getEntity" | "createEntity" | "getEntityReadForm"
>;

export async function resolvePrompt(
  entityService: PromptEntityStore,
  target: string,
  fallback: string,
): Promise<string> {
  const entityId = targetToEntityId(target);

  let entity;
  try {
    entity = await entityService.getEntity({
      entityType: "prompt",
      id: entityId,
      visibilityScope: promptReadScope,
    });
  } catch {
    // DB error — answer the fallback; the next call reads again
    return fallback;
  }

  if (entity?.content) {
    return promptBody(
      entity.content,
      entityService.getEntityReadForm("prompt"),
    );
  }
  if (materializedIn(entityService).has(target)) return fallback;

  // Entity doesn't exist — materialize the default prompt
  const prompt = defaultPromptEntity(target, fallback);

  // Only the write is tolerated, for the case the comment names: the prompt
  // entity type may not be registered yet. Building the content above is ours,
  // and swallowing a fault there would seed the fallback forever without ever
  // saying why.
  try {
    await entityService.createEntity({ entity: prompt, options: asShipped });
  } catch {
    // Entity type not registered yet — the fallback below still answers.
  }

  materializedIn(entityService).add(target);
  return fallback;
}

/** The template listing prompt materialization reads, keyed as generation looks templates up. */
export type PromptTemplateSource = Pick<TemplateRegistry, "getAll">;

/** The entity reads and writes keeping prompt copies in step with their defaults performs. */
export type PromptMaterializationStore = Pick<
  IEntityService,
  "getEntity" | "createEntity" | "updateEntity" | "hasEntityType"
>;

/** What one boot-time pass did to the prompt copies, by target. */
export interface PromptMaterializationReport {
  /** No copy existed; the default was written with its hash. */
  created: string[];
  /** The copy was untouched and its default changed; it now holds the new default. */
  refreshed: string[];
  /** The copy matches the current default; its hash was recorded. */
  stamped: string[];
  /** The copy still had its old generated title, now written as people spell it. */
  retitled: string[];
  /** The copy was edited from a default that has since changed. */
  staleOverrides: string[];
  /** The copy predates provenance and differs from the current default. */
  unverifiedOverrides: string[];
  failed: Array<{ target: string; error: string }>;
}

type SyncOutcome = Exclude<
  keyof PromptMaterializationReport,
  "failed" | "retitled"
>;

/** One prompt copy as stored: its fields above its text. */
function readPromptCopy(
  entityService: PromptMaterializationStore,
  target: string,
): Promise<BaseEntity | null> {
  return entityService.getEntity({
    entityType: "prompt",
    id: targetToEntityId(target),
    source: true,
    visibilityScope: promptReadScope,
  });
}

/** Change a prompt copy as it is now, so an edit made meanwhile is kept. */
function changePromptCopy(
  entityService: PromptMaterializationStore,
  target: string,
  change: (copy: BaseEntity) => BaseEntity | undefined,
  from?: BaseEntity,
): Promise<WriteOnCurrentOutcome> {
  return writeOnCurrent<BaseEntity>({
    from,
    read: () => readPromptCopy(entityService, target),
    change,
    write: (entity, expectedContentHash) =>
      entityService.updateEntity({
        entity,
        options: { ...asShipped, expectedContentHash },
      }),
  });
}

/** What a copy needs to be in step with its default, and the copy so changed. */
function inStep(
  copy: BaseEntity,
  fallback: string,
): { outcome?: SyncOutcome; entity?: BaseEntity } {
  const { body, frontmatter } = parsePrompt(copy.content);
  const defaultHash = hashPromptBody(fallback);
  const bodyHash = hashPromptBody(body);
  const recorded =
    typeof frontmatter["defaultHash"] === "string"
      ? frontmatter["defaultHash"]
      : undefined;
  const holding = (text: string): BaseEntity => ({
    ...copy,
    content: generateMarkdownWithFrontmatter(text, {
      ...frontmatter,
      defaultHash,
    }),
    metadata: { ...copy.metadata, defaultHash },
  });

  if (recorded === defaultHash) return {};
  if (bodyHash === defaultHash) {
    return { outcome: "stamped", entity: holding(body) };
  }
  if (recorded === undefined) return { outcome: "unverifiedOverrides" };
  if (bodyHash !== recorded) return { outcome: "staleOverrides" };
  return { outcome: "refreshed", entity: holding(fallback) };
}

/**
 * Bring one prompt copy in step with its default. An untouched copy follows
 * the default; an edited one is kept and, once its default moves, reported.
 */
async function syncPromptDefault(
  entityService: PromptMaterializationStore,
  target: string,
  fallback: string,
): Promise<SyncOutcome | undefined> {
  const entity = await readPromptCopy(entityService, target);
  if (!entity) {
    await entityService.createEntity({
      entity: defaultPromptEntity(target, fallback),
      options: asShipped,
    });
    materializedIn(entityService).add(target);
    return "created";
  }

  let outcome: SyncOutcome | undefined;
  const written = await changePromptCopy(
    entityService,
    target,
    (copy) => {
      const step = inStep(copy, fallback);
      outcome = step.outcome;
      return step.entity;
    },
    entity,
  );
  return written === "gone" ? undefined : outcome;
}

/**
 * Write a copy's title as people spell it ("AI", "LinkedIn") while it is still
 * the one materialization generated; a title someone edited is theirs.
 */
async function correctGeneratedTitle(
  entityService: PromptMaterializationStore,
  target: string,
): Promise<boolean> {
  const title = targetToTitle(target);
  const written = await changePromptCopy(entityService, target, (copy) => {
    const { body, frontmatter } = parsePrompt(copy.content);
    if (!isEarlierGeneratedTitle(frontmatter["title"], title)) return undefined;
    return {
      ...copy,
      content: generateMarkdownWithFrontmatter(body, { ...frontmatter, title }),
      metadata: { ...copy.metadata, title },
    };
  });
  return written === "written";
}

/**
 * Keep a prompt entity for every registered template that carries a
 * basePrompt, keyed by the registry key generation resolves, and in step with
 * its default. Each template settles on its own, so one unreadable copy is
 * reported without holding back the rest.
 */
export async function materializePrompts(
  templateRegistry: PromptTemplateSource,
  entityService: PromptMaterializationStore,
): Promise<PromptMaterializationReport> {
  const report: PromptMaterializationReport = {
    created: [],
    refreshed: [],
    stamped: [],
    retitled: [],
    staleOverrides: [],
    unverifiedOverrides: [],
    failed: [],
  };
  if (!entityService.hasEntityType("prompt")) return report;

  const defaults = [...templateRegistry.getAll()].flatMap(
    ([target, template]) =>
      template.basePrompt ? [{ target, basePrompt: template.basePrompt }] : [],
  );

  // The title is settled after the body, on the copy the body sync left.
  const synced = await Promise.allSettled(
    defaults.map(async ({ target, basePrompt }) => ({
      outcome: await syncPromptDefault(entityService, target, basePrompt),
      retitled: await correctGeneratedTitle(entityService, target),
    })),
  );
  synced.forEach((result, index) => {
    const target = defaults[index]?.target ?? "";
    if (result.status === "rejected") {
      report.failed.push({ target, error: getErrorMessage(result.reason) });
      return;
    }
    if (result.value.outcome) report[result.value.outcome].push(target);
    if (result.value.retitled) report.retitled.push(target);
  });

  return report;
}
