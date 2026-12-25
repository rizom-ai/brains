import type { CommentPerson, CommentThread } from "@brains/contracts";
import {
  defineAction,
  defineRead,
  type ActionDefinition,
  type OperatorCaller,
  type ReadDefinition,
} from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { CommentRefusal, type ThreadStore } from "./thread-store";

const entryShape: { entityType: z.ZodString; entityId: z.ZodString } = {
  entityType: z.string().min(1).describe("The entry's type, such as note"),
  entityId: z.string().min(1).describe("The entry's id"),
};
const threadId: z.ZodString = z
  .string()
  .min(1)
  .describe("The thread's id, as the list gives it");
const text: z.ZodString = z
  .string()
  .trim()
  .min(1)
  .max(10_000)
  .describe("What the person says, in their own words");

type EntryShape = typeof entryShape;

const listInput: z.ZodObject<EntryShape> = z.object(entryShape);

/** A thread as the brain reads it: the words it is about and what was said. */
export interface ReadThread {
  id: string;
  quote: string;
  resolved: boolean;
  remarks: { name: string; at: string; text: string }[];
}
const readThreadSchema: z.ZodType<ReadThread, ReadThread> = z.object({
  id: z.string(),
  quote: z.string(),
  resolved: z.boolean(),
  remarks: z.array(
    z.object({ name: z.string(), at: z.string(), text: z.string() }),
  ),
});
const listOutput: z.ZodObject<{
  threads: z.ZodArray<typeof readThreadSchema>;
}> = z.object({ threads: z.array(readThreadSchema) });

const doneOutput: z.ZodObject<{ threadId: z.ZodString }> = z.object({
  threadId: z.string(),
});
type DoneOutput = typeof doneOutput;

const commentInput: z.ZodObject<
  EntryShape & { quote: z.ZodString; text: typeof text }
> = z.object({
  ...entryShape,
  quote: z
    .string()
    .trim()
    .min(1)
    .describe(
      "The words of the entry the comment is about, exactly as written",
    ),
  text,
});
const replyInput: z.ZodObject<{
  threadId: typeof threadId;
  text: typeof text;
}> = z.object({ threadId, text });
const threadInput: z.ZodObject<{ threadId: typeof threadId }> = z.object({
  threadId,
});

export const commentsList: ReadDefinition<
  "list",
  typeof listInput,
  typeof listOutput
> = defineRead({
  name: "list",
  description:
    "Read the threads of comments on an entry: for each, the words of the entry it is about, whether it is resolved, and what people said, oldest first.",
  permission: "trusted",
  input: listInput,
  output: listOutput,
});

export const commentsComment: ActionDefinition<
  "comment",
  typeof commentInput,
  DoneOutput
> = defineAction({
  name: "comment",
  description:
    "Open a thread on a passage of an entry, in the name of the person asking. Takes the entry, the words of the entry it is about, and what they say about them.",
  permission: "trusted",
  input: commentInput,
  output: doneOutput,
});
export const commentsReply: ActionDefinition<
  "reply",
  typeof replyInput,
  DoneOutput
> = defineAction({
  name: "reply",
  description:
    "Answer in a thread of comments, in the name of the person asking.",
  permission: "trusted",
  input: replyInput,
  output: doneOutput,
});
export const commentsResolve: ActionDefinition<
  "resolve",
  typeof threadInput,
  DoneOutput
> = defineAction({
  name: "resolve",
  description: "Resolve a thread of comments: what it raised is settled.",
  permission: "trusted",
  input: threadInput,
  output: doneOutput,
});
export const commentsReopen: ActionDefinition<
  "reopen",
  typeof threadInput,
  DoneOutput
> = defineAction({
  name: "reopen",
  description: "Open a resolved thread of comments again.",
  permission: "trusted",
  input: threadInput,
  output: doneOutput,
});

export const COMMENTS_INSTRUCTIONS: string = [
  "People comment on passages of entries, in threads beside the entry.",
  "Read an entry's threads before saying what was said about it.",
  "A comment, reply, resolve or reopen is made in the name of the person who asks: write what they said, not your own view, and only when they ask for it.",
  "Quote the passage exactly as the entry has it.",
].join(" ");

function readThread(thread: CommentThread): ReadThread {
  return {
    id: thread.id,
    quote: thread.passage.quote,
    resolved: thread.resolved !== undefined,
    remarks: thread.remarks.map(({ name, at, text: said }) => ({
      name,
      at,
      text: said,
    })),
  };
}

export interface CommentOperationDeps {
  store: Pick<ThreadStore, "list" | "act" | "quoted">;
  /** The name a person's remarks are kept under, when the caller brings none. */
  nameOf: (userId: string) => Promise<string | undefined>;
}

export interface CommentOperations {
  list: (
    caller: OperatorCaller | null,
    input: z.output<typeof listInput>,
  ) => Promise<z.output<typeof listOutput>>;
  comment: (
    caller: OperatorCaller | null,
    input: z.output<typeof commentInput>,
  ) => Promise<{ threadId: string }>;
  reply: (
    caller: OperatorCaller | null,
    input: z.output<typeof replyInput>,
  ) => Promise<{ threadId: string }>;
  settle: (
    caller: OperatorCaller | null,
    act: "resolve" | "reopen",
    input: z.output<typeof threadInput>,
  ) => Promise<{ threadId: string }>;
}

/**
 * Comments as the brain reads and writes them for someone: always as that
 * person, at the level of the place they asked in, under their own name.
 */
export function commentOperations(
  deps: CommentOperationDeps,
): CommentOperations {
  const personOf = async (
    caller: OperatorCaller | null,
  ): Promise<CommentPerson> => {
    // Someone the brain has no account for has no name to comment under.
    if (caller?.ref.kind !== "user") {
      throw new CommentRefusal(
        "permission_denied",
        "Only people of this brain comment",
      );
    }
    const { userId } = caller.ref;
    const given = caller.actor.displayName?.trim();
    // A blank name is no name.
    const displayName =
      (given === "" ? undefined : given) ?? (await deps.nameOf(userId));
    if (!displayName) {
      throw new CommentRefusal(
        "permission_denied",
        "Only people of this brain comment",
      );
    }
    return { userId, displayName, permissionLevel: caller.permission };
  };
  const done = (thread: CommentThread | undefined): { threadId: string } => {
    if (!thread)
      throw new CommentRefusal("not_found", "There is no such thread");
    return { threadId: thread.id };
  };
  return {
    list: async (caller, { entityType, entityId }) => ({
      threads: (
        await deps.store.list(entityType, entityId, await personOf(caller))
      ).map(readThread),
    }),
    comment: async (
      caller,
      { entityType, entityId, quote, text: said },
    ): Promise<{ threadId: string }> => {
      const person = await personOf(caller);
      const passage = await deps.store.quoted(
        entityType,
        entityId,
        quote,
        person,
      );
      return done(
        await deps.store.act(
          { act: "open", entityType, entityId, passage, text: said },
          person,
        ),
      );
    },
    reply: async (caller, input) =>
      done(
        await deps.store.act(
          { act: "answer", threadId: input.threadId, text: input.text },
          await personOf(caller),
        ),
      ),
    settle: async (caller, act, input) =>
      done(
        await deps.store.act(
          { act, threadId: input.threadId },
          await personOf(caller),
        ),
      ),
  };
}
