import { z } from "@brains/utils/zod";
import type { VaultCommands, VaultIo } from "../commands/vault-io";

/**
 * A stretch of the editor's buffer, as Neovim counts it: lines from 1,
 * columns in bytes of the line from 0, up to and not including its end.
 */
const bufferRangeSchema = z.object({
  line: z.number().int().positive(),
  col: z.number().int().nonnegative(),
  endLine: z.number().int().positive(),
  endCol: z.number().int().nonnegative(),
});

const threadId = z.string().min(1);

/** What is done with a comment; a passage is a selection of `buffer`, the file's text as the editor holds it. */
const commentAskSchema = z.discriminatedUnion("act", [
  z.object({
    act: z.literal("open"),
    buffer: z.string(),
    selection: bufferRangeSchema,
    text: z.string().min(1),
  }),
  z.object({ act: z.literal("answer"), threadId, text: z.string().min(1) }),
  z.object({ act: z.literal("resolve"), threadId }),
  z.object({ act: z.literal("reopen"), threadId }),
  z.object({
    act: z.literal("attach"),
    threadId,
    buffer: z.string(),
    selection: bufferRangeSchema,
  }),
  z.object({ act: z.literal("remove"), threadId }),
  z.object({ act: z.literal("accept"), threadId }),
  z.object({ act: z.literal("dismiss"), threadId }),
]);

/** What an editor sends a running `brain vault --json`, one JSON object a line. */
const vaultCommandSchema = z.discriminatedUnion("type", [
  /** The answer to a question asked by id. */
  z.object({ type: z.literal("answer"), id: z.number(), yes: z.boolean() }),
  /** The files the editor holds unsaved changes for: left alone until saved. */
  z.object({ type: z.literal("unsaved"), paths: z.array(z.string()) }),
  /** A file the editor just saved: sent now, not after the pause for typing. */
  z.object({ type: z.literal("saved"), path: z.string() }),
  /** Compare everything now. */
  z.object({ type: z.literal("sync") }),
  /** Tell the conflicts waiting for a choice; `id` comes back with the answer. */
  z.object({ type: z.literal("conflicts"), id: z.number().optional() }),
  /** Keep one version of a conflict, by its copy. */
  z.object({
    type: z.literal("settle"),
    copy: z.string(),
    keep: z.enum(["brain", "mine"]),
    /** What the file held as the conflict was shown, as told. */
    seen: z.string().optional(),
  }),
  /**
   * Ask what the brain relates to a file; answered by `id`. With `brains`
   * (`all`, or a comma list of domains), what the brains it is connected
   * with hold near it too, asked with the note's title and opening.
   */
  z.object({
    type: z.literal("related"),
    id: z.number(),
    path: z.string(),
    limit: z.number().int().positive().optional(),
    brains: z.string().min(1).optional(),
  }),
  /**
   * Search the brain; answered by `id` with the entries found. With
   * `brains` (`all`, or a comma list of domains), the brains it is
   * connected with too.
   */
  z.object({
    type: z.literal("search"),
    id: z.number(),
    query: z.string().min(1),
    limit: z.number().int().positive().optional(),
    brains: z.string().min(1).optional(),
  }),
  /** Tell the brains a note may link to; answered by `id`. */
  z.object({ type: z.literal("brains"), id: z.number() }),
  /**
   * Follow a link to another brain's entry (`@brain/type/id`); answered by
   * `id`. `readable` from an editor that can show an entry's text: it is
   * answered with a copy the brain holds or a shared entry's text too.
   */
  z.object({
    type: z.literal("resolve"),
    id: z.number(),
    address: z.string().min(1),
    readable: z.boolean().optional(),
  }),
  /** Ask the brain a question, in a conversation and about a file when named; replied by `id`. */
  z.object({
    type: z.literal("question"),
    id: z.number(),
    question: z.string().min(1),
    conversation: z.string().optional(),
    path: z.string().optional(),
  }),
  /** Say yes or no to a change the brain waits to make; replied by `id`. */
  z.object({
    type: z.literal("approval"),
    id: z.number(),
    conversation: z.string(),
    approval: z.string(),
    confirmed: z.boolean(),
  }),
  /** Publish the entry a file is; answered by `id`. */
  z.object({ type: z.literal("publish"), id: z.number(), path: z.string() }),
  /** Tell the types an entry can be made of; answered by `id`. */
  z.object({ type: z.literal("shapes"), id: z.number() }),
  /** Fill a type's template for a new entry; answered by `id`. */
  z.object({
    type: z.literal("template"),
    id: z.number(),
    entityType: z.string().min(1),
    title: z.string(),
    date: z.string().optional(),
  }),
  /**
   * Tell the threads of comments on the entry a file is, each with where its
   * passage is in `buffer`, the file's text as the editor holds it; answered
   * by `id`.
   */
  z.object({
    type: z.literal("comments"),
    id: z.number(),
    path: z.string(),
    buffer: z.string(),
  }),
  /** Open a thread on a selection of a file, or do something with one; answered by `id`. */
  z.object({
    type: z.literal("comment"),
    id: z.number(),
    path: z.string(),
    action: commentAskSchema,
  }),
  z.object({ type: z.literal("stop") }),
]);

type VaultCommand = z.output<typeof vaultCommandSchema>;

/**
 * `brain vault` for an editor: what it says goes out as JSON lines, its
 * questions are asked by id and answered by the editor, and the editor's
 * commands come in as JSON lines. When the editor closes the input, the run
 * stops, as Ctrl+C stops it on a terminal.
 */
export function jsonVaultIo(
  lines: AsyncIterable<string>,
  write: (line: string) => void,
  /** Stop the run: the editor closed its side, or said stop. */
  onStop: () => void,
): VaultIo {
  const send = (event: Record<string, unknown>): void =>
    write(JSON.stringify(event));
  const asked = new Map<number, (yes: boolean) => void>();
  let nextId = 1;
  let commands: VaultCommands | undefined;
  /** Commands that came before anything listened: sent on once it does. */
  const early: VaultCommand[] = [];

  const dispatch = (command: VaultCommand): void => {
    if (command.type === "answer") {
      asked.get(command.id)?.(command.yes);
      asked.delete(command.id);
      return;
    }
    // A stop is heard at once, even during the first sync.
    if (command.type === "stop") {
      onStop();
      return;
    }
    if (!commands) {
      early.push(command);
      return;
    }
    switch (command.type) {
      case "unsaved":
        return commands.unsaved(command.paths);
      case "saved":
        return commands.saved(command.path);
      case "sync":
        return commands.sync();
      case "conflicts":
        return commands.conflicts(command.id);
      case "settle":
        return commands.settle(command.copy, command.keep, command.seen);
      case "related":
        return commands.related(
          command.path,
          command.id,
          command.limit,
          command.brains,
        );
      case "search":
        return commands.search(
          command.query,
          command.id,
          command.limit,
          command.brains,
        );
      case "brains":
        return commands.brains(command.id);
      case "resolve":
        return commands.resolve(
          command.address,
          command.id,
          command.readable === true,
        );
      case "question": {
        const { id, question, conversation, path } = command;
        return commands.question(
          {
            question,
            ...(conversation !== undefined && { conversation }),
            ...(path !== undefined && { path }),
          },
          id,
        );
      }
      case "approval": {
        const { type: _type, id, ...input } = command;
        return commands.approval(input, id);
      }
      case "publish":
        return commands.publish(command.path, command.id);
      case "shapes":
        return commands.shapes(command.id);
      case "template": {
        const { id, entityType, title, date } = command;
        return commands.template(
          { entityType, title, ...(date !== undefined && { date }) },
          id,
        );
      }
      case "comments": {
        const { path, buffer, id } = command;
        return commands.comments({ path, buffer }, id);
      }
      case "comment": {
        const { path, action, id } = command;
        return commands.comment({ path, action }, id);
      }
      default:
        return command satisfies never;
    }
  };

  void (async (): Promise<void> => {
    try {
      for await (const line of lines) {
        if (line.trim() === "") continue;
        const parsed = vaultCommandSchema.safeParse(jsonOrNothing(line));
        if (parsed.success) dispatch(parsed.data);
        else send({ type: "refused", line });
      }
    } catch {
      // The input closed under the loop, as when the run let go of it: closed.
    }
    for (const answer of asked.values()) answer(false);
    asked.clear();
    onStop();
  })();

  return {
    interactive: true,
    out: (text): void => send({ type: "message", text }),
    confirm: (question, signal): Promise<boolean> =>
      new Promise((answer) => {
        if (signal?.aborted) {
          answer(false);
          return;
        }
        const id = nextId++;
        asked.set(id, answer);
        signal?.addEventListener(
          "abort",
          () => {
            asked.delete(id);
            answer(false);
          },
          { once: true },
        );
        send({ type: "ask", id, question });
      }),
    // An app password is typed on a terminal, not into an editor's job.
    askLogin: async () => undefined,
    events: {
      plan: (plan): void => send({ type: "plan", ...plan }),
      report: (report): void => send({ type: "report", ...report }),
      state: (state): void => send({ type: "state", state }),
      conflicts: (conflicts, id): void =>
        send({
          type: "conflicts",
          conflicts,
          ...(id === undefined ? {} : { id }),
        }),
      settled: (settled): void => send({ type: "settled", ...settled }),
      related: (answer, id): void => send({ type: "related", id, ...answer }),
      found: (answer, id): void => send({ type: "found", id, ...answer }),
      brains: (answer, id): void => send({ type: "brains", id, ...answer }),
      resolved: (answer, id): void => send({ type: "resolved", id, ...answer }),
      reply: (answer, id): void => send({ type: "reply", id, ...answer }),
      published: (answer, id): void =>
        send({ type: "published", id, ...answer }),
      shapes: (answer, id): void => send({ type: "shapes", id, ...answer }),
      template: (answer, id): void => send({ type: "template", id, ...answer }),
      comments: (answer, id): void => send({ type: "comments", id, ...answer }),
      commented: (answer, id): void =>
        send({ type: "commented", id, ...answer }),
      commentsChanged: (): void => send({ type: "comments-changed" }),
    },
    listen: (listening): (() => void) => {
      commands = listening;
      for (const command of early.splice(0)) dispatch(command);
      return (): void => {
        commands = undefined;
      };
    },
  };
}

function jsonOrNothing(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    // Not JSON: refused like any line that is no command.
    return undefined;
  }
}

/** Lines of a byte stream, as they come. */
export async function* linesOf(
  stream: AsyncIterable<Uint8Array | string>,
): AsyncIterable<string> {
  const decoder = new TextDecoder();
  let pending = "";
  for await (const chunk of stream) {
    pending +=
      typeof chunk === "string"
        ? chunk
        : decoder.decode(chunk, { stream: true });
    const parts = pending.split("\n");
    pending = parts.pop() ?? "";
    yield* parts;
  }
  if (pending !== "") yield pending;
}
