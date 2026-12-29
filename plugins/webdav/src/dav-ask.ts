import {
  ASKED_ENTRY_MAX_LENGTH,
  ASK_ID_MAX_LENGTH,
  type AgentAskConfirmRequest,
  type AgentAskRequest,
  type AgentAskResponse,
  type AgentResponse,
  type Asker,
  type AuthAppPasswordGrant,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import type { DavTree } from "./dav-tree";

/** The way in a sync client's turns are recorded under. */
const INTERFACE_TYPE = "obsidian";
const CHANNEL_NAME = "Obsidian";

/** The longest path a question names. */
const MAX_PATH_LENGTH = 1024;

/**
 * What a client is told of a turn that failed: that it did. The brain's own
 * error can name hosts and keys, and stays in the brain.
 */
const TURN_FAILED = "Your brain could not answer this.";

/** What the interface that holds the agent answered, or why it refused. */
type Refusable<T> = T | { message: string } | undefined;

export interface AskDeps {
  tree: DavTree;
  grant: AuthAppPasswordGrant;
  /** One turn with the agent; nothing answers when not given, or undefined. */
  ask?:
    | ((request: AgentAskRequest) => Promise<Refusable<AgentAskResponse>>)
    | undefined;
  /** A yes or no to a change the agent waits to make. */
  confirmAsk?:
    | ((
        request: AgentAskConfirmRequest,
      ) => Promise<Refusable<{ response: AgentResponse }>>)
    | undefined;
}

const askBodySchema: z.ZodObject<{
  question: z.ZodString;
  conversation: z.ZodOptional<z.ZodString>;
  path: z.ZodOptional<z.ZodString>;
}> = z.object({
  question: z.string().min(1).max(8_000),
  /** The conversation to continue, as an earlier answer named it. */
  conversation: z.string().min(1).max(ASK_ID_MAX_LENGTH).optional(),
  /** The file the person has open, as a path below the drive's root. */
  path: z.string().min(1).max(MAX_PATH_LENGTH).optional(),
});

const confirmBodySchema: z.ZodObject<{
  conversation: z.ZodString;
  approval: z.ZodString;
  confirmed: z.ZodBoolean;
}> = z.object({
  conversation: z.string().min(1).max(ASK_ID_MAX_LENGTH),
  approval: z.string().min(1).max(ASK_ID_MAX_LENGTH),
  confirmed: z.boolean(),
});

/** A source of an answer, as a notes app can show and open it. */
interface AnswerSource {
  title: string;
  /** Its file on the drive, when it is an entry the asker may see as one. */
  path?: string;
  url?: string;
  /** Its entry's address when it is another brain's: `@yeehaa.io/post/x`. */
  address?: string;
  excerpt?: string;
}

function askerOf(grant: AuthAppPasswordGrant): Asker {
  const { principal } = grant;
  return {
    userId: principal.userId,
    personId: principal.personId,
    displayName: principal.displayName,
    permissionLevel: principal.permissionLevel,
    isAnchor: principal.isAnchor,
    ...(principal.canonicalId !== undefined && {
      canonicalId: principal.canonicalId,
    }),
  };
}

/** The entry at a path, as its asker may read it, for a turn to be about. */
async function entryAt(
  tree: DavTree,
  path: string,
): Promise<AgentAskRequest["entry"]> {
  const located = await tree.entityAt(path.split("/"));
  if (!located) return undefined;
  const opened = await located.file.open();
  // Only an entry with text: an image is nothing to read.
  if (typeof opened !== "string") return undefined;
  const title = located.entity.metadata["title"];
  return {
    entityType: located.entity.entityType,
    id: located.entity.id,
    title:
      typeof title === "string" && title !== "" ? title : located.entity.id,
    content: opened.slice(0, ASKED_ENTRY_MAX_LENGTH),
  };
}

/**
 * What the agent said, as a notes app shows it: the text, each source as
 * the file it is where the asker may see one, or by its address when it is
 * another brain's entry, and each change that waits for a yes by its
 * summary. A change's arguments stay in the brain.
 */
async function answerOf(
  tree: DavTree,
  conversation: string,
  response: AgentResponse,
): Promise<Response> {
  const cited = (response.cards ?? []).flatMap((card) =>
    card.kind === "sources" ? card.sources : [],
  );
  const sources = await Promise.all(
    cited.map(async (source): Promise<AnswerSource> => {
      const path =
        source.entityType !== undefined &&
        source.entityId !== undefined &&
        source.brain === undefined &&
        source.address === undefined
          ? await tree.pathOf(source.entityType, source.entityId)
          : undefined;
      return {
        title: source.title ?? source.source,
        ...(path !== undefined && { path }),
        ...(source.url !== undefined && { url: source.url }),
        ...(source.address !== undefined && { address: source.address }),
        ...(source.excerpt !== undefined && { excerpt: source.excerpt }),
      };
    }),
  );
  const confirmations = (response.pendingConfirmations ?? []).map(
    ({ id, summary, preview }) => ({
      id,
      summary,
      ...(preview !== undefined && { preview }),
    }),
  );
  const body = {
    conversation,
    text: response.text,
    ...(response.error !== undefined && { error: TURN_FAILED }),
    sources,
    confirmations,
  };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

const unavailable = (): Response =>
  new Response("Nothing answers questions here right now.", { status: 503 });

/** One turn with the brain's agent, for a sync client's person. */
export async function askTurn(deps: AskDeps, sent: unknown): Promise<Response> {
  const body = askBodySchema.safeParse(sent);
  if (!body.success) {
    return new Response('Ask with { "question": "…" }', { status: 400 });
  }
  const { question, conversation, path } = body.data;
  const entry = path === undefined ? undefined : await entryAt(deps.tree, path);
  const answer = await deps.ask?.({
    asker: askerOf(deps.grant),
    interfaceType: INTERFACE_TYPE,
    channelName: CHANNEL_NAME,
    question,
    ...(conversation !== undefined && { conversationId: conversation }),
    ...(entry !== undefined && { entry }),
  });
  if (!answer) return unavailable();
  if ("message" in answer) {
    return new Response(answer.message, { status: 409 });
  }
  return answerOf(deps.tree, answer.conversationId, answer.response);
}

/** The person's yes or no to a change the agent waits to make. */
export async function askConfirm(
  deps: AskDeps,
  sent: unknown,
): Promise<Response> {
  const body = confirmBodySchema.safeParse(sent);
  if (!body.success) {
    return new Response(
      'Answer with { "conversation": "…", "approval": "…", "confirmed": true }',
      { status: 400 },
    );
  }
  const { conversation, approval, confirmed } = body.data;
  const answer = await deps.confirmAsk?.({
    asker: askerOf(deps.grant),
    interfaceType: INTERFACE_TYPE,
    channelName: CHANNEL_NAME,
    conversationId: conversation,
    approvalId: approval,
    confirmed,
  });
  if (!answer) return unavailable();
  if ("message" in answer) {
    return new Response(answer.message, { status: 409 });
  }
  return answerOf(deps.tree, conversation, answer.response);
}
