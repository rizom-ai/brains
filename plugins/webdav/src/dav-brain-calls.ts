import {
  commentActionSchema,
  MAX_ENTRY_SEARCH_RESULTS,
  type CommentActResponse,
  type CommentListResponse,
  type CommentPerson,
  type EntrySearchAcrossBrainsResponse,
} from "@brains/contracts";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { z } from "@brains/utils/zod";
import { askConfirm, askTurn, type AskDeps } from "./dav-ask";
import type { ChangeFeed } from "./dav-changes";
import { readBody, type DavRequest, type DavServer } from "./dav-request";
import { jsonAnswer, noContent } from "./dav-responses";

/** What a search across brains says when no other brain could be asked. */
const NO_OTHER_BRAINS: EntrySearchAcrossBrainsResponse = {
  others: [],
  notAnswering: [],
  busy: [],
};

/** Where a sync client asks what changed since its cursor. */
export const CHANGES_PATH: string[] = [".brain", "changes"];
/** The longest a sync client is kept waiting for a change, in seconds. */
const MAX_CHANGES_WAIT = 50;
const DEFAULT_CHANGES_WAIT = 25;

/**
 * Where a sync client says a conflict is settled: its person chose between
 * the two versions there. A DELETE of one conflict's id below it.
 */
const CONFLICTS_PATH = [".brain", "conflicts"];

/** The drive's own calls live below this name; none of them is a file. */
export const BRAIN_FOLDER = ".brain";
/** The largest body one of them takes: a path, a question, a yes or no. */
const MAX_CALL_BYTES = 64 * 1024;
/** The longest path one of them names. */
const MAX_PATH_LENGTH = 1024;

/**
 * Where a sync client's person publishes the entry a file is: a POST naming
 * the file. The only thing a POST does on the drive.
 */
const PUBLISH_PATH = [".brain", "publish"];
const publishBodySchema: z.ZodObject<{ path: z.ZodString }> = z.object({
  /** The file, as a path below the drive's root. */
  path: z.string().min(1).max(MAX_PATH_LENGTH),
});

/**
 * Where a sync client's person reads the comments on the entry a file is,
 * with `?path=`, and says something about it themselves, with a POST.
 */
export const COMMENTS_PATH: string[] = [".brain", "comments"];
const commentBodySchema: z.ZodObject<{
  path: z.ZodOptional<z.ZodString>;
  action: z.ZodRecord<z.ZodString, z.ZodUnknown>;
}> = z.object({
  /** The file a new thread is on, as a path below the drive's root. */
  path: z.string().min(1).max(MAX_PATH_LENGTH).optional(),
  /** What to do, as the comments contract reads it once the entry is named. */
  action: z.record(z.string(), z.unknown()),
});

/** Where a sync client's person asks the brain, and answers what it waits on. */
const ASK_PATH = ".brain/ask";
const ASK_CONFIRM_PATH = ".brain/ask/confirm";

/**
 * Where a sync client asks which entries are nearest to one: `?path=` and
 * `&limit=`, and `&brains=all` or a comma list of domains to ask the brains
 * this one is connected with too, with the note's title and opening.
 */
export const RELATED_PATH: string[] = [".brain", "related"];
/**
 * Where a sync client's person searches the brain: `?q=` and `&limit=`,
 * and `&brains=all` or a comma list of domains to search connected brains
 * too.
 */
export const SEARCH_PATH: string[] = [".brain", "search"];
/** Where a sync client's person reads the brains they may link to. */
export const BRAINS_PATH: string[] = [".brain", "brains"];
/**
 * Where a sync client's person follows a link to another brain's entry:
 * `?address=@brain/type/id`.
 */
export const RESOLVE_PATH: string[] = [".brain", "resolve"];
const DEFAULT_RELATED = 10;
const MAX_RELATED = 25;

/** Where a sync client reads the brain's types; nobody else sees it. */
export const VAULT_SHAPES_PATH: string[] = [".brain", "vault-shapes.json"];

/**
 * What changed since the asker's cursor, held until there is something to
 * tell or its wait is over. A type is named as the folder a vault has for
 * it: a type kept inside another's folder as that folder's type.
 */
export async function changesAnswer(
  changes: ChangeFeed,
  dav: DavRequest,
): Promise<Response> {
  const query = new URL(dav.request.url).searchParams;
  const asked = Number(query.get("wait") ?? DEFAULT_CHANGES_WAIT);
  const seconds = Number.isFinite(asked)
    ? Math.min(Math.max(asked, 0), MAX_CHANGES_WAIT)
    : DEFAULT_CHANGES_WAIT;
  const answer = await changes.wait(
    query.get("since"),
    seconds * 1_000,
    dav.request.signal,
  );
  const body =
    "reset" in answer
      ? answer
      : {
          cursor: answer.cursor,
          types: [
            ...new Set(answer.types.map((type) => dav.tree.folderTypeOf(type))),
          ],
        };
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/**
 * The entries nearest to the entry at the path a sync client names, as its
 * person may see them. A path that names no entry they may see has none:
 * answered all the same, so the client can tell a brain that has this call
 * from one that has not. With `brains` (`all`, or a comma list of domains),
 * the brains this one is connected with are searched too, with the entry's
 * title and opening only.
 */
export async function relatedAnswer(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const query = new URL(dav.request.url).searchParams;
  const path = query.get("path") ?? "";
  if (path === "") {
    return new Response("Name the file with ?path=", { status: 400 });
  }
  const asked = Number(query.get("limit") ?? DEFAULT_RELATED);
  const limit =
    Number.isInteger(asked) && asked > 0
      ? Math.min(asked, MAX_RELATED)
      : DEFAULT_RELATED;
  const segments = path.split("/");
  const brains = brainsAsked(query.get("brains"));
  const [related, across] = await Promise.all([
    dav.tree.related(segments, limit),
    brains === undefined
      ? undefined
      : relatedAcross(server, dav, segments, brains, limit),
  ]);
  // A brain that keeps no index of meaning says so: none is not "nothing
  // is related".
  const body =
    related === "unindexed"
      ? { related: [], indexed: false, ...across }
      : { related: related ?? [], indexed: true, ...across };
  return jsonAnswer(body);
}

/**
 * What the brains named hold near an entry, searched with its title and
 * opening; none asked when the path names no entry the person may see.
 */
async function relatedAcross(
  server: DavServer,
  dav: DavRequest,
  segments: string[],
  brains: "all" | string[],
  limit: number,
): Promise<EntrySearchAcrossBrainsResponse> {
  const { searchBrains } = server.options;
  const query = searchBrains
    ? await dav.roleTree.relatedQuery(segments)
    : undefined;
  if (!searchBrains || query === undefined) return NO_OTHER_BRAINS;
  const answer = await searchBrains({
    query,
    limit: Math.min(limit, MAX_ENTRY_SEARCH_RESULTS),
    brains,
    userPermissionLevel: dav.grant.principal.permissionLevel,
  });
  return answer ?? NO_OTHER_BRAINS;
}

/**
 * The entries a search finds, as the person may see them, each as its file:
 * by meaning where the brain keeps an index of it, else by their words.
 */
export async function searchAnswer(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const query = new URL(dav.request.url).searchParams;
  const asked = (query.get("q") ?? "").trim();
  if (asked === "") {
    return new Response("Name what to search for with ?q=", { status: 400 });
  }
  const wanted = Number(query.get("limit") ?? DEFAULT_RELATED);
  const limit =
    Number.isInteger(wanted) && wanted > 0
      ? Math.min(wanted, MAX_RELATED)
      : DEFAULT_RELATED;
  const brains = brainsAsked(query.get("brains"));
  const { searchBrains } = server.options;
  const [results, across] = await Promise.all([
    dav.tree.search(asked, limit),
    brains === undefined
      ? undefined
      : // Only the words typed leave the brain.
        (
          searchBrains?.({
            query: asked,
            limit: Math.min(limit, MAX_ENTRY_SEARCH_RESULTS),
            brains,
            userPermissionLevel: dav.grant.principal.permissionLevel,
          }) ?? Promise.resolve(undefined)
        ).then((answer) => answer ?? NO_OTHER_BRAINS),
  ]);
  return new Response(JSON.stringify({ results, ...across }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/** The brains the person may link to: none on a brain that keeps none. */
export async function brainsAnswer(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const brains =
    (await server.options.connectedBrains?.({
      userPermissionLevel: dav.grant.principal.permissionLevel,
    })) ?? [];
  return jsonAnswer({ brains });
}

/**
 * Where the entry another brain's address names is: its title and page, a
 * 404 when that brain shows no such entry, and `not-answering` when it did
 * not answer and never gave a page. An editor that sends `readable=1` can
 * show an entry's text, and is answered with a copy held here or a shared
 * entry's text too; one from before is answered with pages only.
 */
export async function resolveAnswer(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const asked = (
    new URL(dav.request.url).searchParams.get("address") ?? ""
  ).trim();
  if (parseEntryAddress(asked)?.brain === undefined) {
    return new Response(
      "Name another brain's entry with ?address=@brain/type/id",
      { status: 400 },
    );
  }
  const answer = (await server.options.resolveEntryLink?.({
    address: asked,
    userPermissionLevel: dav.grant.principal.permissionLevel,
    readable: new URL(dav.request.url).searchParams.get("readable") === "1",
  })) ?? { status: "not-answering" };
  return jsonAnswer(answer, answer.status === "not-found" ? 404 : 200);
}

/**
 * The brains a search names: every connected one for `all`, else the
 * domains of a comma list; none when it names none.
 */
function brainsAsked(named: string | null): "all" | string[] | undefined {
  if (named === null) return undefined;
  if (named.trim() === "all") return "all";
  const domains = named
    .split(",")
    .map((domain) => domain.trim())
    .filter((domain) => domain !== "");
  return domains.length > 0 ? domains : undefined;
}

/** What the body of a request says, when it is JSON. */
async function jsonBody(request: Request): Promise<unknown> {
  const bytes = await readBody(request, MAX_CALL_BYTES);
  if (!bytes) return TOO_LARGE;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    // Not JSON: the caller's schema refuses undefined.
    return undefined;
  }
}

/** A body larger than one of the drive's own calls takes. */
const TOO_LARGE = Symbol("too large");

function tooLargeCall(): Response {
  return new Response("The request is too large", { status: 413 });
}

/**
 * What a sync client's person does beyond files: ask the brain, answer what
 * it waits on, publish, comment. Nothing else is a POST, and none of it is
 * there for a desktop's mount.
 */
export async function post(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const path = dav.sync ? dav.path?.segments.join("/") : undefined;
  const askDeps = (): AskDeps => ({
    tree: dav.roleTree,
    grant: dav.grant,
    ask: server.options.ask,
    confirmAsk: server.options.confirmAsk,
  });
  const calls = [
    ASK_PATH,
    ASK_CONFIRM_PATH,
    PUBLISH_PATH.join("/"),
    COMMENTS_PATH.join("/"),
  ];
  if (path === undefined || !calls.includes(path)) {
    return new Response("The drive takes no POST here", {
      status: 405,
      headers: { Allow: "OPTIONS, PROPFIND" },
    });
  }
  const sent = await jsonBody(dav.request);
  if (sent === TOO_LARGE) return tooLargeCall();
  if (path === ASK_PATH) return askTurn(askDeps(), sent);
  if (path === ASK_CONFIRM_PATH) return askConfirm(askDeps(), sent);
  if (path === COMMENTS_PATH.join("/")) return commentAct(server, dav, sent);
  return publishEntry(server, dav, sent);
}

/**
 * Publish the entry a file is, for a sync client whose person chose to. The
 * publishing pipeline decides whether it may be published and by them; its
 * reason, when it refuses, is the person's to read.
 */
async function publishEntry(
  server: DavServer,
  dav: DavRequest,
  sent: unknown,
): Promise<Response> {
  const body = publishBodySchema.safeParse(sent);
  if (!body.success) {
    return new Response('Name the file: { "path": "…" }', { status: 400 });
  }
  const located = await dav.roleTree.entityAt(body.data.path.split("/"));
  // Refused, not "not found": a brain from before this call answers that.
  if (!located) {
    return new Response("There is no entry at this path.", { status: 409 });
  }
  const answer = await server.options.publish?.({
    entityType: located.entity.entityType,
    id: located.entity.id,
    userId: dav.grant.principal.userId,
    permissionLevel: dav.grant.principal.permissionLevel,
  });
  if (!answer) {
    return new Response("Nothing publishes here right now.", { status: 503 });
  }
  if ("message" in answer) {
    return new Response(answer.message, { status: 409 });
  }
  return new Response(JSON.stringify(answer), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

/** The person a request's app password is, as comments are kept under. */
function commentPerson(dav: DavRequest): CommentPerson {
  const { userId, displayName, permissionLevel } = dav.grant.principal;
  return { userId, displayName, permissionLevel };
}

/** What the keeper of comments answered, or why there is no answer. */
function commentsSaid(
  answer:
    CommentListResponse | CommentActResponse | { message: string } | undefined,
): Response {
  if (!answer) {
    return new Response("Nothing keeps comments here right now.", {
      status: 503,
    });
  }
  // Its own reason, written for the person to read.
  if ("message" in answer) {
    return new Response(answer.message, { status: 409 });
  }
  return jsonAnswer(answer);
}

/**
 * The threads of comments on the entry at the path a sync client names, as
 * its person may read them. A path that names no entry they may see has
 * none: answered all the same, so the client can tell a brain that has this
 * call from one that has not.
 */
export async function commentsAnswer(
  server: DavServer,
  dav: DavRequest,
): Promise<Response> {
  const path = new URL(dav.request.url).searchParams.get("path") ?? "";
  if (path === "" || path.length > MAX_PATH_LENGTH) {
    return new Response("Name the file with ?path=", { status: 400 });
  }
  const located = await dav.roleTree.entityAt(path.split("/"));
  if (!located) return jsonAnswer({ threads: [], proposals: [] });
  return commentsSaid(
    await server.options.comments?.({
      entityType: located.entity.entityType,
      entityId: located.entity.id,
      person: commentPerson(dav),
    }),
  );
}

/**
 * What a sync client's person does with comments. A new thread is opened on
 * the entry the path names, which the drive fills in; every other action
 * names its thread. Whatever keeps comments decides who may, and its reason,
 * when it refuses, is the person's to read.
 */
async function commentAct(
  server: DavServer,
  dav: DavRequest,
  sent: unknown,
): Promise<Response> {
  const invalid = (): Response =>
    new Response('Name what to do: { "path": "…", "action": { "act": "…" } }', {
      status: 400,
    });
  const body = commentBodySchema.safeParse(sent);
  if (!body.success) return invalid();
  const opens = body.data.action["act"] === "open";
  if (opens && body.data.path === undefined) return invalid();
  const located =
    opens && body.data.path !== undefined
      ? await dav.roleTree.entityAt(body.data.path.split("/"))
      : undefined;
  // Refused, not "not found": a brain from before this call answers that.
  if (opens && !located) {
    return new Response("There is no entry at this path.", { status: 409 });
  }
  const action = commentActionSchema.safeParse({
    ...body.data.action,
    ...(located && {
      entityType: located.entity.entityType,
      entityId: located.entity.id,
    }),
  });
  if (!action.success) return invalid();
  return commentsSaid(
    await server.options.commentAct?.({
      action: action.data,
      person: commentPerson(dav),
    }),
  );
}

/** The conflict a path names for settling, when it names exactly one. */
export function settledConflict(segments: string[]): string | undefined {
  const [first, second, conflictId, ...rest] = segments;
  return first === CONFLICTS_PATH[0] &&
    second === CONFLICTS_PATH[1] &&
    conflictId !== undefined &&
    rest.length === 0
    ? conflictId
    : undefined;
}

/**
 * Dismiss a conflict whose person chose elsewhere which version stays. The
 * conflict service decides who may: the person whose edit it holds, or an
 * admin. Its answer is not passed on: a conflict that is another person's,
 * already settled or not there is answered as the asker's own is, so the
 * call tells nobody which conflicts there are.
 */
export async function settleConflict(
  server: DavServer,
  dav: DavRequest,
  conflictId: string,
): Promise<Response> {
  const answer = await server.options.resolveConflict?.({
    conflictId,
    action: "keep-current",
    userId: dav.grant.principal.userId,
    permissionLevel: dav.grant.principal.permissionLevel,
  });
  return answer
    ? noContent()
    : new Response("Conflicts cannot be settled here right now.", {
        status: 503,
      });
}
