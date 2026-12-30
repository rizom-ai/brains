import {
  COMMENT_ENTITY_TYPE,
  COMMENT_THREAD_LENGTH,
  type CommentAction,
  type CommentMark,
  type CommentPassage,
  type CommentPerson,
  type CommentProposal,
  type CommentProposalOutcome,
  type CommentThread,
} from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import {
  internalFullScope,
  permissionToVisibilityScope,
  type ServiceEntityReads,
  type ServiceEntityWrites,
} from "@brains/sdk/internal/service-runtime";
import { computeContentHash } from "@brains/utils/hash";
import {
  PASSAGE_CONTEXT,
  locatePassage,
  makePassageAnchor,
  movePassages,
  type PassageRange,
} from "@brains/utils/passage-anchor";
import { decodeRemarks, encodeRemarks } from "../entity/remarks";
import { commentFieldsSchema, type CommentFields } from "../entity/schema";
import { threadId, threadStamp } from "./thread-id";
import { threadMachine, threadState } from "./thread-machine";
import { threadVisibility } from "./thread-visibility";

export interface ThreadStoreDeps {
  reads: Pick<ServiceEntityReads, "getEntity" | "listEntities">;
  writes: Pick<
    ServiceEntityWrites,
    "createEntity" | "updateEntity" | "deleteEntity"
  >;
  now: () => Date;
}

/** Why a request was turned down, in words for the person who made it. */
export class CommentRefusal extends Error {
  readonly reason: "not_found" | "permission_denied" | "conflict";

  constructor(
    reason: "not_found" | "permission_denied" | "conflict",
    message: string,
  ) {
    super(message);
    this.name = "CommentRefusal";
    this.reason = reason;
  }
}

/** The most threads one entry's listing reads. */
const LIST_LIMIT = 500;
/** How many threads on one entry one second may hold. */
const MAX_SAME_SECOND = 50;
/** How often a write that lost to another one is tried again. */
const MAX_TRIES = 8;
const SYSTEM_SCOPE = internalFullScope(
  "threads are kept by the brain; who may read one is decided by its entry",
);

/** The most threads read to find the ones that concern one person. */
const CONCERNING_READ = 500;

interface Held {
  entity: BaseEntity;
  fields: CommentFields;
}

/** A thread that is still open to one person, with the entry it is on. */
export interface ConcerningThread {
  thread: CommentThread;
  entry: BaseEntity;
  /** The person opened it or said something in it. */
  theirs: boolean;
}

/**
 * The threads of comments on entries, kept as `comment` entities. A person
 * sees and changes the threads of an entry they can read, and no others;
 * the brain keeps each thread with its passage while the entry changes.
 */
export class ThreadStore {
  private readonly deps: ThreadStoreDeps;

  constructor(deps: ThreadStoreDeps) {
    this.deps = deps;
  }

  /** Every thread of an entry the person can read, oldest first. */
  async list(
    entityType: string,
    entityId: string,
    person: CommentPerson,
  ): Promise<CommentThread[]> {
    await this.entry(entityType, entityId, person);
    return (await this.held(entityType, entityId))
      .filter(({ fields }) => !isProposal(fields))
      .map(threadOf);
  }

  /**
   * The open threads of an entry, for whoever was already let in to read it:
   * what the brain is given about an entry someone has open. Never a
   * proposal, which is for the people it was said among.
   */
  async openThreads(
    entityType: string,
    entityId: string,
  ): Promise<CommentThread[]> {
    return (await this.held(entityType, entityId))
      .filter(({ fields }) => !isProposal(fields) && !fields.resolved)
      .map(threadOf);
  }

  /**
   * What is still open to one person across the brain, last said first:
   * the open threads on entries they can read, and what the brain proposes
   * to them. A resolved thread needs nobody.
   */
  async concerning(
    person: CommentPerson,
    limit: number,
  ): Promise<ConcerningThread[]> {
    if (person.permissionLevel === "public") {
      throw new CommentRefusal(
        "permission_denied",
        "Only people of this brain comment",
      );
    }
    const visibilityScope = permissionToVisibilityScope(person.permissionLevel);
    const entities = await this.deps.reads.listEntities({
      entityType: COMMENT_ENTITY_TYPE,
      options: {
        // A proposal for some people is restricted whatever its entry is:
        // who reads a thread is decided below, by its entry and its people.
        filter: { visibilityScope: SYSTEM_SCOPE },
        sortFields: [{ field: "updated", direction: "desc" }],
        limit: CONCERNING_READ,
      },
    });
    const open = entities
      .map((entity) => ({
        entity,
        fields: commentFieldsSchema.parse(entity.metadata),
      }))
      .filter(({ fields }) =>
        isProposal(fields) ? isFor(fields, person) : !fields.resolved,
      )
      .map((held) => ({
        thread: threadOf(held),
        theirs:
          held.fields.author === person.userId ||
          decodeRemarks(held.entity.content).some(
            ({ by }) => by === person.userId,
          ),
      }))
      .sort(
        (left, right) =>
          Date.parse(lastSaid(right.thread)) -
          Date.parse(lastSaid(left.thread)),
      );
    // A thread is read with its entry: one the person cannot read is left out.
    const keys = new Map(
      open.map(({ thread }) => [
        entryKey(thread),
        { entityType: thread.entityType, id: thread.entityId },
      ]),
    );
    const entries = new Map(
      await Promise.all(
        Array.from(keys, async ([key, { entityType, id }]) => {
          const entry =
            entityType === COMMENT_ENTITY_TYPE
              ? null
              : await this.deps.reads.getEntity({
                  entityType,
                  id,
                  visibilityScope,
                });
          return [key, entry] as const;
        }),
      ),
    );
    return open
      .flatMap(({ thread, theirs }) => {
        const entry = entries.get(entryKey(thread));
        return entry ? [{ thread, entry, theirs }] : [];
      })
      .slice(0, limit);
  }

  /**
   * The passage of an entry these words are, in the entry's own words, as
   * the person may read it. Words named from memory must be in the entry:
   * a thread on words nobody can find would say nothing.
   */
  async quoted(
    entityType: string,
    entityId: string,
    quote: string,
    person: CommentPerson,
  ): Promise<CommentPassage> {
    const entry = await this.entry(entityType, entityId, person);
    const range = locatePassage(entry.content, {
      quote,
      before: "",
      after: "",
    });
    const passage = range && passageAt(entry.content, range);
    if (!passage) {
      throw new CommentRefusal(
        "not_found",
        "Those words are not in the entry. Quote the passage as the entry has it",
      );
    }
    return passage;
  }

  /**
   * What the brain proposes as threads on an entry the person can read and
   * this person may accept or dismiss, oldest first.
   */
  async proposals(
    entityType: string,
    entityId: string,
    person: CommentPerson,
  ): Promise<CommentThread[]> {
    await this.entry(entityType, entityId, person);
    return (await this.held(entityType, entityId))
      .filter(({ fields }) => isProposal(fields) && isFor(fields, person))
      .map(threadOf);
  }

  /**
   * The brain proposes a thread from what people said elsewhere. Nobody
   * asked for it, so nothing is refused: what cannot be proposed is not.
   */
  async propose(proposal: CommentProposal): Promise<CommentProposalOutcome> {
    const entry =
      proposal.entityType === COMMENT_ENTITY_TYPE
        ? null
        : await this.deps.reads.getEntity({
            entityType: proposal.entityType,
            id: proposal.entityId,
            visibilityScope: SYSTEM_SCOPE,
            source: true,
          });
    if (!entry) return "no-entry";
    const range = locatePassage(entry.content, {
      quote: proposal.quote,
      before: "",
      after: "",
    });
    const passage = range && passageAt(entry.content, range);
    if (!passage) return "no-passage";
    const [first] = proposal.remarks;
    if (!first) return "no-passage";
    const held = await this.held(proposal.entityType, proposal.entityId);
    // Accepted or not, the same remarks are one thread.
    if (held.some(({ fields }) => fields.proposedKey === proposal.key)) {
      return "duplicate";
    }
    const at = new Date(first.at);
    const fields: CommentFields = {
      targetType: proposal.entityType,
      targetId: proposal.entityId,
      ...passage,
      author: first.by,
      resolved: false,
      proposedFrom: proposal.conversationId,
      ...(proposal.place ? { proposedPlace: proposal.place } : {}),
      ...(proposal.audience ? { proposedFor: proposal.audience } : {}),
      proposedKey: proposal.key,
    };
    // One id for one key: two readers of the same conversation make one.
    const id = threadId(
      proposal.entityType,
      proposal.entityId,
      `${threadStamp(at)}-${computeContentHash(proposal.key).slice(0, 10)}`,
    );
    try {
      await this.deps.writes.createEntity({
        entity: {
          id,
          entityType: COMMENT_ENTITY_TYPE,
          content: encodeRemarks(proposal.remarks),
          metadata: fields,
          created: at.toISOString(),
          visibility: threadVisibility(entry.visibility, fields),
        },
        options: { conditionalWrite: { expectedRevision: null } },
      });
      return "proposed";
    } catch (error) {
      if (isWriteConflict(error)) return "duplicate";
      throw error;
    }
  }

  /** What a person does with comments; the thread as it then is. */
  async act(
    action: CommentAction,
    person: CommentPerson,
  ): Promise<CommentThread | undefined> {
    if (action.act === "open") return this.open(action, person);
    const { fields } = await this.thread(action.threadId);
    // The thread of an entry they cannot read is no thread to them.
    const entry = await this.entry(fields.targetType, fields.targetId, person);
    if (action.act === "accept" || action.act === "dismiss") {
      if (!threadMachine.can(threadState(fields), action.act)) {
        throw noSuchProposal();
      }
      // Said among others, it is nothing to this person yet.
      if (!isFor(fields, person)) throw noSuchThread();
      if (action.act === "dismiss") {
        await this.delete(action.threadId, "dismiss");
        return undefined;
      }
      return this.change(action.threadId, ({ entity, fields: now }) => {
        // Accepted by someone else meanwhile: it is that thread.
        if (!threadMachine.can(threadState(now), "accept")) return undefined;
        const {
          proposedFrom: _from,
          proposedPlace: _place,
          proposedFor: _for,
          ...thread
        } = now;
        return {
          content: entity.content,
          fields: thread,
          // From now on it is for everyone who reads the entry.
          visibility: threadVisibility(entry.visibility, {}),
        };
      });
    }
    // What nobody accepted is no thread to answer or resolve.
    if (isProposal(fields)) throw noSuchThread();
    switch (action.act) {
      case "answer":
        return this.change(action.threadId, ({ entity, fields: now }) => {
          const remarks = decodeRemarks(entity.content);
          const prior =
            action.submissionId &&
            remarks.find(
              (remark) =>
                remark.by === person.userId &&
                remark.submissionId === action.submissionId,
            );
          if (prior) {
            if (prior.text !== action.text) throw submissionConflict();
            return undefined;
          }
          if (remarks.length >= COMMENT_THREAD_LENGTH) {
            throw new CommentRefusal(
              "conflict",
              "This thread is full. Resolve it and open another.",
            );
          }
          return {
            fields: now,
            content: encodeRemarks([
              ...remarks,
              {
                ...this.mark(person),
                text: action.text,
                submissionId: action.submissionId,
              },
            ]),
          };
        });
      case "resolve":
        return this.change(action.threadId, ({ entity, fields: now }) => {
          if (!threadMachine.can(threadState(now), "resolve")) return undefined;
          const mark = this.mark(person);
          return {
            content: entity.content,
            fields: {
              ...now,
              resolved: true,
              resolvedBy: mark.by,
              resolvedName: mark.name,
              resolvedAt: mark.at,
            },
          };
        });
      case "reopen":
        return this.change(action.threadId, ({ entity, fields: now }) => {
          if (!threadMachine.can(threadState(now), "reopen")) return undefined;
          const {
            resolvedBy: _by,
            resolvedName: _name,
            resolvedAt: _at,
            ...open
          } = now;
          return {
            content: entity.content,
            fields: { ...open, resolved: false },
          };
        });
      case "attach":
        return this.change(action.threadId, ({ entity, fields: now }) => ({
          content: entity.content,
          fields: { ...now, ...action.passage },
        }));
      case "remove":
        if (
          person.permissionLevel !== "admin" &&
          fields.author !== person.userId
        ) {
          throw new CommentRefusal(
            "permission_denied",
            "Only whoever opened a thread, or an admin, can remove it",
          );
        }
        await this.delete(action.threadId, "remove");
        return undefined;
    }
  }

  /**
   * An entry changed, and whoever changed it holds both versions: each open
   * thread's passage is followed through the edit and its words renewed.
   * How many were.
   */
  async follow(
    entityType: string,
    entityId: string,
    before: string,
    after: string,
  ): Promise<number> {
    const open = (await this.held(entityType, entityId)).filter(
      ({ fields }) => !fields.resolved,
    );
    // Where each was, in the version it was last found in.
    const places = open.map(({ fields }) => locatePassage(before, fields));
    const moved = movePassages(
      before,
      after,
      places.flatMap((place) => (place ? [place] : [])),
    );
    const renewed = await Promise.all(
      open.map(({ entity, fields }, index) => {
        const range = alignedRange(places, moved, index);
        return range
          ? this.renew(entity.id, fields, after, range)
          : Promise.resolve(false);
      }),
    );
    return renewed.filter(Boolean).length;
  }

  /**
   * An entry changed, by any writer. Each open thread's passage is looked
   * for in the new text, and its words renewed when they are found in other
   * words than were kept; a thread also takes over its entry's visibility.
   * A writer that hands over both versions has its passages followed from
   * those (`follow`), which finds them exactly: they are left to it.
   */
  async entryChanged(
    entry: BaseEntity,
    text: string,
    followed = false,
  ): Promise<void> {
    const threads = await this.held(entry.entityType, entry.id);
    await Promise.all(
      threads.map(async ({ entity, fields }) => {
        if (entity.visibility !== threadVisibility(entry.visibility, fields)) {
          await this.change(entity.id, (now) => ({
            content: now.entity.content,
            fields: now.fields,
            visibility: threadVisibility(entry.visibility, now.fields),
          }));
        }
        if (fields.resolved || followed) return;
        const range = locatePassage(text, fields);
        if (range) await this.renew(entity.id, fields, text, range);
      }),
    );
  }

  /**
   * Proposals for some people only that were stored for the whole team, as
   * they once were, are restricted. How many were; `failed` hears of each
   * that could not be.
   */
  async narrowProposals(
    failed: (id: string, error: unknown) => void,
  ): Promise<number> {
    const entities = await this.deps.reads.listEntities({
      entityType: COMMENT_ENTITY_TYPE,
      options: {
        filter: {
          visibility: "shared",
          visibilityScope: SYSTEM_SCOPE,
          contentContains: "proposedFor",
        },
      },
    });
    const narrowed = await Promise.all(
      entities.map(async ({ id, metadata }) => {
        // Someone may have written the word in a remark.
        if (!metadata["proposedFor"]) return false;
        try {
          await this.change(id, ({ entity, fields }) => ({
            content: entity.content,
            fields,
            // Accepted in the meantime, it is the team's.
            visibility: fields.proposedFor ? "restricted" : entity.visibility,
          }));
          return true;
        } catch (error) {
          // Told to the caller; one that fails must not keep the rest open.
          failed(id, error);
          return false;
        }
      }),
    );
    return narrowed.filter(Boolean).length;
  }

  /** An entry was renamed: its threads move with it, under its new id. */
  async entryRenamed(
    entityType: string,
    previousId: string,
    newId: string,
  ): Promise<string[]> {
    const threads = await this.held(entityType, previousId);
    return Promise.all(
      threads.map(async (thread) => {
        const { entity, fields } = thread;
        const prefix = threadId(entityType, previousId, "");
        const stamp = entity.id.startsWith(prefix)
          ? entity.id.slice(prefix.length)
          : threadStamp(new Date(entity.created));
        const id = threadId(entityType, newId, stamp);
        await this.deps.writes.createEntity({
          entity: {
            id,
            entityType: COMMENT_ENTITY_TYPE,
            content: entity.content,
            metadata: { ...fields, targetId: newId },
            created: entity.created,
            visibility: entity.visibility,
            ...(entity.fromBrains && { fromBrains: entity.fromBrains }),
          },
          options: {
            conditionalWrite: { expectedRevision: null },
            carriesNoReadContent: true,
          },
        });
        await this.handOver(thread, id);
        return id;
      }),
    );
  }

  /**
   * Delete a thread that was copied to a new id, only as the version that
   * was copied. What was said or done in it since is brought to the new id
   * first; one that was removed since is removed there too.
   */
  private async handOver(
    copied: Held,
    newId: string,
    attempt = 1,
  ): Promise<void> {
    const { id } = copied.entity;
    const deleted = await this.deps.writes.deleteEntity({
      entityType: COMMENT_ENTITY_TYPE,
      id,
      options: { expectedContentHash: copied.entity.contentHash },
    });
    if (deleted) return;
    if (attempt >= MAX_TRIES) throw keptChanging();
    const now = await this.find(id);
    if (!now) {
      await this.deps.writes.deleteEntity({
        entityType: COMMENT_ENTITY_TYPE,
        id: newId,
      });
      return;
    }
    const { fields } = await this.thread(newId);
    const entry = await this.deps.reads.getEntity({
      entityType: fields.targetType,
      id: fields.targetId,
      visibilityScope: SYSTEM_SCOPE,
    });
    await this.change(newId, (moved) => {
      const caughtUp = withLaterChanges(moved, copied, now);
      return {
        ...caughtUp,
        visibility: entry
          ? threadVisibility(entry.visibility, caughtUp.fields)
          : moved.entity.visibility,
      };
    });
    return this.handOver(now, newId, attempt + 1);
  }

  /** An entry was removed: so are its threads. How many there were. */
  async entryRemoved(entityType: string, entityId: string): Promise<number> {
    const threads = await this.held(entityType, entityId);
    await Promise.all(
      threads.map(({ entity }) =>
        this.deps.writes.deleteEntity({
          entityType: COMMENT_ENTITY_TYPE,
          id: entity.id,
        }),
      ),
    );
    return threads.length;
  }

  private async open(
    action: Extract<CommentAction, { act: "open" }>,
    person: CommentPerson,
  ): Promise<CommentThread> {
    const entry = await this.entry(action.entityType, action.entityId, person);
    const at = this.deps.now();
    // Words read off the page come without the entry's marks: where the
    // entry has the passage, its own words are kept, which later edits are
    // followed from. Words it does not have yet are kept as given.
    const range = locatePassage(entry.content, action.passage);
    const fields: CommentFields = {
      targetType: action.entityType,
      targetId: action.entityId,
      ...((range && passageAt(entry.content, range)) ?? action.passage),
      author: person.userId,
      resolved: false,
    };
    const content = encodeRemarks([
      {
        ...this.mark(person),
        text: action.text,
        submissionId: action.submissionId,
      },
    ]);
    // A lost receipt may be followed by an explicit retry in another second.
    // Both attempts create conditionally under the same author-bound address.
    const submission =
      action.submissionId &&
      `submission-${computeContentHash(JSON.stringify([person.userId, action.submissionId]))}`;
    const id = await this.create(entry, fields, content, at, 1, submission);
    const held = await this.thread(id);
    if (submission) {
      const first = decodeRemarks(held.entity.content)[0];
      if (
        held.fields.targetType !== action.entityType ||
        held.fields.targetId !== action.entityId ||
        isProposal(held.fields) ||
        first?.by !== person.userId ||
        first.submissionId !== action.submissionId ||
        first.text !== action.text
      )
        throw submissionConflict();
    }
    return threadOf(held);
  }

  /** Create under the first free stamp of this second: `…Z`, `…Z-2`, `…Z-3`. */
  private async create(
    entry: BaseEntity,
    fields: CommentFields,
    content: string,
    at: Date,
    attempt: number,
    submission?: string,
  ): Promise<string> {
    const stamp = submission ?? threadStamp(at);
    const id = threadId(
      fields.targetType,
      fields.targetId,
      attempt === 1 ? stamp : `${stamp}-${attempt}`,
    );
    try {
      await this.deps.writes.createEntity({
        entity: {
          id,
          entityType: COMMENT_ENTITY_TYPE,
          content,
          metadata: fields,
          created: at.toISOString(),
          visibility: threadVisibility(entry.visibility, fields),
        },
        // Only if absent: a taken stamp is another thread, never replaced.
        options: { conditionalWrite: { expectedRevision: null } },
      });
      return id;
    } catch (error) {
      if (submission && isWriteConflict(error)) return id;
      if (isWriteConflict(error) && attempt < MAX_SAME_SECOND) {
        return this.create(entry, fields, content, at, attempt + 1);
      }
      throw error;
    }
  }

  /** Keep a thread's passage as the words it now has in the entry. */
  private async renew(
    id: string,
    fields: CommentFields,
    text: string,
    range: PassageRange,
  ): Promise<boolean> {
    const passage = passageAt(text, range);
    if (!passage || samePassage(passage, fields)) return false;
    await this.change(id, (now) => ({
      content: now.entity.content,
      fields: { ...now.fields, ...passage },
    }));
    return true;
  }

  /**
   * Write a thread anew from how it is now. The write only goes through
   * over the version that was read, and is made again from the newer one
   * when it lost: two answers at the same moment are both kept.
   */
  private async change(
    id: string,
    next: (held: Held) =>
      | {
          content: string;
          fields: CommentFields;
          visibility?: BaseEntity["visibility"];
        }
      | undefined,
    attempt = 1,
  ): Promise<CommentThread> {
    const held = await this.thread(id);
    const change = next(held);
    if (!change) return threadOf(held);
    const { content, fields, visibility } = change;
    const result = await this.deps.writes.updateEntity({
      entity: {
        ...held.entity,
        content,
        metadata: fields,
        visibility: visibility ?? held.entity.visibility,
      },
      options: {
        expectedContentHash: held.entity.contentHash,
        // The remarks are as they were: it moves, settles or shows the thread.
        ...(content === held.entity.content && { carriesNoReadContent: true }),
      },
    });
    if (result.skipReason === "content-conflict") {
      if (attempt >= MAX_TRIES) throw keptChanging();
      return this.change(id, next, attempt + 1);
    }
    return threadOf(await this.thread(id));
  }

  /**
   * Delete a thread, only as the version that was looked at: one that
   * changed is looked at again, and stays when the step no longer applies.
   */
  private async delete(
    id: string,
    step: "dismiss" | "remove",
    attempt = 1,
  ): Promise<void> {
    const held = await this.find(id);
    // Someone else deleted it meanwhile.
    if (!held) return;
    if (!threadMachine.can(threadState(held.fields), step)) {
      throw step === "dismiss" ? noSuchProposal() : noSuchThread();
    }
    const deleted = await this.deps.writes.deleteEntity({
      entityType: COMMENT_ENTITY_TYPE,
      id,
      options: { expectedContentHash: held.entity.contentHash },
    });
    if (deleted) return;
    if (attempt >= MAX_TRIES) throw keptChanging();
    return this.delete(id, step, attempt + 1);
  }

  private mark(person: CommentPerson): CommentMark {
    return {
      by: person.userId,
      name: person.displayName,
      at: this.deps.now().toISOString(),
    };
  }

  /** The entry as the person may read it, as stored; a refusal when not. */
  private async entry(
    entityType: string,
    entityId: string,
    person: CommentPerson,
  ): Promise<BaseEntity> {
    if (person.permissionLevel === "public") {
      throw new CommentRefusal(
        "permission_denied",
        "Only people of this brain comment",
      );
    }
    const entry =
      entityType === COMMENT_ENTITY_TYPE
        ? null
        : await this.deps.reads.getEntity({
            entityType,
            id: entityId,
            visibilityScope: permissionToVisibilityScope(
              person.permissionLevel,
            ),
            source: true,
          });
    if (!entry) throw new CommentRefusal("not_found", "There is no such entry");
    return entry;
  }

  private async thread(id: string): Promise<Held> {
    const held = await this.find(id);
    if (!held) throw noSuchThread();
    return held;
  }

  private async find(id: string): Promise<Held | undefined> {
    const entity = await this.deps.reads.getEntity({
      entityType: COMMENT_ENTITY_TYPE,
      id,
      visibilityScope: SYSTEM_SCOPE,
    });
    if (!entity) return undefined;
    return { entity, fields: commentFieldsSchema.parse(entity.metadata) };
  }

  private async held(entityType: string, entityId: string): Promise<Held[]> {
    const entities = await this.deps.reads.listEntities({
      entityType: COMMENT_ENTITY_TYPE,
      options: {
        filter: {
          metadata: { targetType: entityType, targetId: entityId },
          visibilityScope: SYSTEM_SCOPE,
        },
        sortFields: [{ field: "created", direction: "asc" }],
        limit: LIST_LIMIT,
      },
    });
    return entities.map((entity) => ({
      entity,
      fields: commentFieldsSchema.parse(entity.metadata),
    }));
  }
}

function entryKey(thread: CommentThread): string {
  return JSON.stringify([thread.entityType, thread.entityId]);
}

/** When something was last said in a thread. */
function lastSaid(thread: CommentThread): string {
  return thread.remarks.at(-1)?.at ?? thread.created;
}

function submissionConflict(): CommentRefusal {
  return new CommentRefusal(
    "conflict",
    "That submission is already in use. Review the thread before sending again.",
  );
}

function keptChanging(): CommentRefusal {
  return new CommentRefusal("conflict", "The thread kept changing. Try again.");
}

function noSuchProposal(): CommentRefusal {
  return new CommentRefusal("not_found", "There is no such proposal");
}

function noSuchThread(): CommentRefusal {
  return new CommentRefusal("not_found", "There is no such thread");
}

/** The brain proposed it and nobody has accepted it. */
function isProposal(fields: CommentFields): boolean {
  return threadState(fields) === "proposed";
}

/** A proposal said among some people is theirs alone until it is accepted. */
function isFor(fields: CommentFields, person: CommentPerson): boolean {
  return !fields.proposedFor || fields.proposedFor.includes(person.userId);
}

/**
 * The store and this package can carry separate copies of the error class:
 * match its stable name, not its constructor.
 */
function isWriteConflict(error: unknown): boolean {
  return error instanceof Error && error.name === "EntityWriteConflictError";
}

/** The moved range of the thread at `index`, among those that had a place. */
function alignedRange(
  places: readonly (PassageRange | undefined)[],
  moved: readonly (PassageRange | undefined)[],
  index: number,
): PassageRange | undefined {
  if (!places[index]) return undefined;
  return moved[places.slice(0, index).filter(Boolean).length];
}

function passageAt(
  text: string,
  range: PassageRange,
): CommentPassage | undefined {
  try {
    return makePassageAnchor(text, range);
  } catch {
    // Longer than a passage may be: the kept words stay.
    return undefined;
  }
}

/** A moved thread with what changed in the one it was copied from since. */
function withLaterChanges(
  moved: Held,
  copied: Held,
  now: Held,
): { content: string; fields: CommentFields } {
  const words = (held: Held): string[] =>
    decodeRemarks(held.entity.content).map((remark) => JSON.stringify(remark));
  const known = new Set([...words(copied), ...words(moved)]);
  const added = decodeRemarks(now.entity.content).filter(
    (remark) => !known.has(JSON.stringify(remark)),
  );
  return {
    content: added.length
      ? encodeRemarks([...decodeRemarks(moved.entity.content), ...added])
      : moved.entity.content,
    fields:
      JSON.stringify(now.fields) === JSON.stringify(copied.fields)
        ? moved.fields
        : { ...now.fields, targetId: moved.fields.targetId },
  };
}

function samePassage(left: CommentPassage, right: CommentPassage): boolean {
  return (
    left.quote === right.quote &&
    left.before.slice(-PASSAGE_CONTEXT) ===
      right.before.slice(-PASSAGE_CONTEXT) &&
    left.after.slice(0, PASSAGE_CONTEXT) ===
      right.after.slice(0, PASSAGE_CONTEXT)
  );
}

function threadOf({ entity, fields }: Held): CommentThread {
  return {
    id: entity.id,
    entityType: fields.targetType,
    entityId: fields.targetId,
    passage: {
      quote: fields.quote,
      before: fields.before,
      after: fields.after,
    },
    created: new Date(entity.created).toISOString(),
    ...(fields.resolved && fields.resolvedBy && fields.resolvedAt
      ? {
          resolved: {
            by: fields.resolvedBy,
            name: fields.resolvedName ?? fields.resolvedBy,
            at: fields.resolvedAt,
          },
        }
      : {}),
    ...(isProposal(fields)
      ? {
          proposed: fields.proposedPlace ? { place: fields.proposedPlace } : {},
        }
      : {}),
    remarks: decodeRemarks(entity.content),
  };
}
