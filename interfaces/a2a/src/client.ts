import { z } from "@brains/utils/zod";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import {
  type ContentVisibility,
  type Tool,
  type ToolResponse,
  createConfirmationGate,
  fetchVerifiedAgentCard,
  isEndpointRefusal,
  notePeerContent,
  permissionToVisibilityScope,
} from "@brains/sdk/internal/interface-runtime";
import { runWithInterruptibleTimeout } from "./client-lifecycle";
import { getErrorMessage } from "@brains/utils/error";
import {
  createPinnedPublicFetch,
  UnsafePublicResourceError,
  type ResolveHostname,
  type GuardedFetch,
} from "@brains/utils/safe-public-fetch";
import {
  SourceCitationSchema,
  a2aPeerAnswerSchema,
  addressedPeerSource,
  type SourceCitation,
} from "@brains/contracts";
import { guestInterfaceType } from "@brains/contracts/chat";
import { SOURCES_ARTIFACT_NAME } from "./task-manager";

interface A2ASuccess {
  success: true;
  data: {
    state: string;
    response: string;
    /** Citations the remote brain attached to its answer; empty when none. */
    sources: SourceCitation[];
    taskId?: string;
  };
}

interface A2AError {
  success: false;
  error: string;
}

type A2AResult = A2ASuccess | A2AError;

export interface A2ARequestToSign {
  method: "POST";
  url: string;
  headers: Record<string, string>;
  body: string;
}

export type A2ARequestSigner = (
  request: A2ARequestToSign,
) => Promise<void> | void;

const textPartSchema = z.object({
  kind: z.literal("text"),
  text: z.string(),
});

const partsSchema = z.array(z.looseObject({ kind: z.string() }));

/** A `sources` artifact's data part: `{ sources: SourceCitation[] }`, lenient per item. */
const sourcesDataPartSchema = z.object({
  kind: z.literal("data"),
  data: z.object({ sources: z.array(z.unknown()) }),
});

const artifactSchema = z.looseObject({
  name: z.string().optional(),
  parts: partsSchema,
});

const artifactsSchema = z.array(artifactSchema);

/**
 * Collect the citations from a task's `sources` artifacts, dropping any
 * citation the remote brain shaped differently from our contract.
 */
function extractSources(
  artifacts: z.output<typeof artifactsSchema> | undefined,
): SourceCitation[] {
  return (artifacts ?? [])
    .filter((artifact) => artifact.name === SOURCES_ARTIFACT_NAME)
    .flatMap((artifact) => artifact.parts)
    .flatMap((part) => {
      const parsed = sourcesDataPartSchema.safeParse(part);
      return parsed.success ? parsed.data.data.sources : [];
    })
    .flatMap((source) => {
      const parsed = SourceCitationSchema.safeParse(source);
      return parsed.success ? [parsed.data] : [];
    });
}

const rpcErrorSchema = z.object({
  error: z.object({ message: z.string() }),
});

const messageResultSchema = z.object({
  kind: z.literal("message"),
  parts: partsSchema,
});

const taskResultSchema = z.object({
  kind: z.literal("task"),
  id: z.string().optional(),
  status: z.object({
    state: z.string(),
    message: z.object({ parts: partsSchema }).optional(),
  }),
  artifacts: artifactsSchema.optional(),
});

const resultEnvelopeSchema = z.object({ result: z.unknown() });

const sseTextPartSchema = z.looseObject({
  kind: z.string(),
  text: z.string().optional(),
});

const sseEventSchema = z.looseObject({
  result: z
    .looseObject({
      kind: z.string().optional(),
      final: z.boolean().optional(),
      artifact: artifactSchema.optional(),
      status: z
        .looseObject({
          state: z.string().optional(),
          message: z
            .looseObject({
              parts: z.array(sseTextPartSchema).optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

/**
 * Extract text from a parts array
 */
function extractText(parts: z.output<typeof partsSchema>): string {
  const texts: string[] = [];
  for (const part of parts) {
    const parsed = textPartSchema.safeParse(part);
    if (parsed.success) {
      texts.push(parsed.data.text);
    }
  }
  return texts.length > 0 ? texts.join("\n") : "No response text";
}

/**
 * Parse a JSON-RPC response from an A2A server into a structured result.
 */
export function parseA2AResponse(data: unknown): A2AResult {
  if (typeof data !== "object" || data === null) {
    return { success: false, error: "Invalid response" };
  }

  // Check for JSON-RPC error
  const errorParsed = rpcErrorSchema.safeParse(data);
  if (errorParsed.success) {
    return { success: false, error: errorParsed.data.error.message };
  }

  const resultParsed = resultEnvelopeSchema.safeParse(data);
  if (!resultParsed.success || resultParsed.data.result === undefined) {
    return {
      success: true,
      data: { state: "unknown", response: "No response text", sources: [] },
    };
  }

  const result = resultParsed.data.result;

  // Message response (not a task)
  const messageParsed = messageResultSchema.safeParse(result);
  if (messageParsed.success) {
    return {
      success: true,
      data: {
        state: "completed",
        response: extractText(messageParsed.data.parts),
        sources: [],
      },
    };
  }

  // Task response
  const taskParsed = taskResultSchema.safeParse(result);
  if (taskParsed.success) {
    const { status, id, artifacts } = taskParsed.data;
    const parts = status.message?.parts ?? [];
    return {
      success: true,
      data: {
        state: status.state,
        response: extractText(parts),
        sources: extractSources(artifacts),
        ...(id ? { taskId: id } : {}),
      },
    };
  }

  return {
    success: true,
    data: { state: "unknown", response: "No response text", sources: [] },
  };
}

// -- Network functions --

export type FetchFn = (
  url: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_STREAM_IDLE_TIMEOUT_MS = 60_000;
const DEFAULT_MAX_NETWORK_ATTEMPTS = 2;

const a2aCallInputSchema = {
  agent: z
    .string()
    .describe(
      "Exact domain-like agent target, saved local agent id, or the name of a saved contact as the user calls it, such as partner-brain.example, save-it-regression.example, or Yeehaa. If the user provides an HTTPS URL, pass only its hostname as the agent id (for https://docs.example/a2a, pass docs.example). Any bare string with a dot and no slash/protocol is domain-like, including .example test domains. The tool verifies unsaved exact domains with an Agent Card before contact and never auto-saves. Never pass a full URL, a brain's display name like Brain, or a non-HTTPS URL.",
    ),
  message: z.string().describe("Message to send to the remote agent"),
};

const a2aCallInputParserSchema = z.object({
  agent: z.string(),
  message: z.string(),
});

type NormalizedAgentTarget =
  | { ok: true; agentId: string; sourceUrl?: string | undefined }
  | { ok: false; error: string };

/**
 * The saved agent a person names by its contact name, such as "Yeehaa", or
 * a question when two share it. A brain's display name, such as "Brain", is
 * shared by many agents and names none.
 */
interface SavedAgent {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
}

async function savedAgentNamed(
  entityService: NonNullable<A2AClientDeps["entityService"]>,
  name: string,
  visibilityScope: ReturnType<typeof permissionToVisibilityScope>,
): Promise<SavedAgent | string | undefined> {
  // A directory that cannot be listed names no contact.
  if (!entityService.listEntities) return undefined;
  const wanted = name.trim().toLowerCase();
  const agents = await entityService.listEntities({
    entityType: "agent",
    options: { limit: 500, filter: { visibilityScope } },
  });
  const named = agents.filter(
    (agent) =>
      typeof agent.metadata["name"] === "string" &&
      agent.metadata["name"].trim().toLowerCase() === wanted,
  );
  const [only, ...others] = named;
  if (others.length > 0)
    return `More than one saved agent is called "${name.trim()}": ${named.map((agent) => agent.id).join(", ")}. Give its id.`;
  return only;
}

function normalizeAgentTarget(agent: string): NormalizedAgentTarget {
  const trimmed = agent.trim();
  if (!trimmed) return { ok: false, error: "Invalid agent id." };

  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return { ok: false, error: "Invalid agent URL." };
    }
    if (url.protocol !== "https:") {
      return {
        ok: false,
        error: "Invalid agent URL. Agent URLs must use https://.",
      };
    }
    return {
      ok: true,
      agentId: url.hostname.toLowerCase(),
      sourceUrl: `https://${url.hostname.toLowerCase()}`,
    };
  }

  if (/^[^\s/]+$/.test(trimmed)) {
    return { ok: true, agentId: trimmed.toLowerCase() };
  }
  return {
    ok: false,
    error:
      "Invalid agent id. Use a saved agent id, exact domain-like id, or https:// agent URL.",
  };
}

function isExactDomainLikeAgentId(agentId: string): boolean {
  return /^[^\s/.][^\s/]*\.[^\s/]+$/.test(agentId);
}

/**
 * Send a message via message/stream (SSE) and wait for the final result.
 * Reads the SSE stream until a terminal status-update event arrives.
 */
async function sendMessage(
  endpointUrl: string,
  message: string,
  fetchFn: GuardedFetch,
  requestSigner: A2ARequestSigner | undefined,
  options: Required<A2ANetworkOptions>,
  signal?: AbortSignal,
): Promise<ToolResponse> {
  const maxAttempts = Math.max(1, options.maxNetworkAttempts);
  const clientMessageId = crypto.randomUUID();
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    signal?.throwIfAborted();
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const body = JSON.stringify({
        jsonrpc: "2.0",
        id: crypto.randomUUID(),
        method: "message/stream",
        params: {
          message: {
            kind: "message",
            messageId: clientMessageId,
            role: "user",
            parts: [{ kind: "text", text: message }],
          },
        },
      });

      if (requestSigner) {
        await requestSigner({
          method: "POST",
          url: endpointUrl,
          headers,
          body,
        });
        signal?.throwIfAborted();
      }

      const response = await fetchWithTimeout(
        fetchFn,
        endpointUrl,
        {
          method: "POST",
          headers,
          body,
          // The card's host was checked public; a redirect could point
          // anywhere. It comes back as an answer, refused below as any
          // other non-success status, and is never followed or retried.
          redirect: "manual",
        },
        options.requestTimeoutMs,
        signal,
      );

      if (!response.ok) {
        return {
          success: false,
          error: `Remote agent returned HTTP ${response.status}`,
        };
      }

      if (!response.body) {
        return { success: false, error: "No response body (SSE expected)" };
      }

      try {
        return await readStreamToCompletion(
          response.body,
          options.streamIdleTimeoutMs,
          signal,
        );
      } catch (err) {
        if (signal?.aborted) throw signal.reason;
        return {
          success: false,
          error: formatNetworkFailure(err, attempt),
        };
      }
    } catch (err) {
      if (signal?.aborted) throw signal.reason;
      lastError = err;
      const shouldRetry = attempt < maxAttempts && isRetryableNetworkError(err);
      if (!shouldRetry) {
        return {
          success: false,
          error: formatNetworkFailure(err, attempt),
        };
      }
    }
  }

  return {
    success: false,
    error: formatNetworkFailure(lastError, maxAttempts),
  };
}

/**
 * Read an SSE stream until a final status-update event arrives.
 * Returns the parsed result from the terminal event.
 */
async function readStreamToCompletion(
  body: ReadableStream<Uint8Array>,
  streamIdleTimeoutMs: number,
  signal?: AbortSignal,
): Promise<ToolResponse> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  let chunk = await readChunkWithIdleTimeout(
    reader,
    streamIdleTimeoutMs,
    signal,
  );
  const artifacts: z.output<typeof artifactsSchema> = [];
  while (!chunk.done) {
    buffer += decoder.decode(chunk.value, { stream: true });

    // Parse SSE events (data: {...}\n\n)
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";

    for (const part of parts) {
      const dataLine = part.split("\n").find((l) => l.startsWith("data: "));
      if (!dataLine) continue;

      let event: z.output<typeof sseEventSchema>;
      try {
        const parsedEvent = sseEventSchema.safeParse(
          JSON.parse(dataLine.slice(6)),
        );
        if (!parsedEvent.success) continue;
        event = parsedEvent.data;
      } catch {
        await cancelReader(reader);
        return {
          success: false,
          error: "Malformed SSE event from remote agent",
        };
      }

      // Check if this is a JSON-RPC envelope with a result
      const result = event.result;
      if (result?.kind === "artifact-update" && result.artifact) {
        artifacts.push(result.artifact);
      }
      if (!result?.final) continue;

      // Terminal event — extract response
      await cancelReader(reader);
      const status = result.status;

      const state = status?.state ?? "unknown";
      const responseParts = status?.message?.parts ?? [];
      const responseText = responseParts
        .filter(
          (p): p is { kind: "text"; text: string } =>
            p.kind === "text" && typeof p.text === "string",
        )
        .map((p) => p.text)
        .join("\n");
      // A placeholder would become a peer's answer or even a proposed edit.
      if (state === "completed" && !responseText.trim()) {
        return {
          success: false,
          error: "The other Brain returned no answer text.",
        };
      }

      return {
        success: true,
        data: {
          state,
          response: responseText,
          sources: state === "completed" ? extractSources(artifacts) : [],
        },
      };
    }

    chunk = await readChunkWithIdleTimeout(reader, streamIdleTimeoutMs, signal);
  }

  return { success: false, error: "Stream ended without a terminal event" };
}

class A2ARequestTimeoutError extends Error {
  readonly timeoutMs: number;
  constructor(timeoutMs: number) {
    super(`request timed out after ${timeoutMs}ms`);
    this.timeoutMs = timeoutMs;
    this.name = "A2ARequestTimeoutError";
  }
}

class A2AStreamIdleTimeoutError extends Error {
  readonly timeoutMs: number;
  constructor(timeoutMs: number) {
    super(`A2A stream stalled waiting for final event after ${timeoutMs}ms`);
    this.timeoutMs = timeoutMs;
    this.name = "A2AStreamIdleTimeoutError";
  }
}

async function fetchWithTimeout(
  fetchFn: GuardedFetch,
  url: string,
  init: RequestInit,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Response> {
  return runWithInterruptibleTimeout(
    (operationSignal) => fetchFn(url, { ...init, signal: operationSignal }),
    {
      timeoutMs,
      onTimeout: () => new A2ARequestTimeoutError(timeoutMs),
      signal,
    },
  );
}

async function readChunkWithIdleTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<
  Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>["read"]>>
> {
  try {
    return await runWithInterruptibleTimeout(() => reader.read(), {
      timeoutMs,
      onTimeout: () => new A2AStreamIdleTimeoutError(timeoutMs),
      signal,
    });
  } catch (error) {
    if (error instanceof A2AStreamIdleTimeoutError || signal?.aborted) {
      await cancelReader(reader, error);
    }
    throw error;
  }
}

async function cancelReader(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  reason?: unknown,
): Promise<void> {
  try {
    await reader.cancel(reason);
  } catch {
    // Preserve the stream result or original cancellation/timeout reason.
  }
}

function isRetryableNetworkError(error: unknown): boolean {
  if (
    error instanceof A2ARequestTimeoutError ||
    error instanceof A2AStreamIdleTimeoutError ||
    error instanceof UnsafePublicResourceError
  ) {
    return false;
  }

  return error instanceof Error;
}

function formatNetworkFailure(error: unknown, attempts: number): string {
  const suffix = attempts > 1 ? ` after ${attempts} attempts` : "";

  if (error instanceof A2AStreamIdleTimeoutError) {
    return `${error.message}${suffix}`;
  }

  const cause = getErrorMessage(error, "Unknown network error");
  return `Failed to reach remote agent${suffix}: ${cause}`;
}

// -- Tool factory --

export interface A2ANetworkOptions {
  /** Max time to receive POST response headers. */
  requestTimeoutMs?: number;
  /** Max time between SSE chunks before treating the stream as stalled. */
  streamIdleTimeoutMs?: number;
  /** Network attempts for transient failures. */
  maxNetworkAttempts?: number;
}

export interface A2AClientDeps extends A2ANetworkOptions {
  fetch?: FetchFn;
  /** How a signer's host name becomes addresses, in place of DNS. */
  resolveHostname?: ResolveHostname;
  /** Signs outbound A2A requests. */
  requestSigner?: A2ARequestSigner;
  /**
   * Whether an admin approved this brain contacting the peer. The approval
   * is runtime state, never the saved agent's own status, which is content.
   * Without it no saved peer is contacted.
   */
  isContactApproved?: (domain: string) => Promise<boolean>;
  /** Entity service for agent directory resolution */
  entityService?: {
    getEntity(request: {
      entityType: string;
      id: string;
      visibilityScope?: ContentVisibility;
    }): Promise<SavedAgent | null>;
    /** The saved agents a caller may read, to find a contact by its name. */
    listEntities?(request: {
      entityType: string;
      options: {
        limit: number;
        filter: { visibilityScope: ContentVisibility };
      };
    }): Promise<SavedAgent[]>;
  };
}

export interface ExecuteAgentCallOptions {
  /** Stop at the resolved destination before even fetching its Agent Card. */
  review?: (domain: string, saved: boolean) => ToolResponse;
  /** Refuse unknown domains instead of allowing the tool's one-shot mode. */
  requireSaved?: boolean;
  /**
   * Whose call this is. Saved agents resolve at this level's visibility, so
   * an agent saved above it is an unsaved domain; absent reads public only.
   */
  userPermissionLevel?: UserPermissionLevel | undefined;
  /** Cancellation for this outbound call. */
  signal?: AbortSignal;
}

const answerSourcesSchema = z.looseObject({
  sources: z.array(SourceCitationSchema),
});

/**
 * A peer's answer with each source it cited addressed at the peer, by the
 * type and id the peer reported, so it opens as a link to that entry. It was
 * given to this brain, so what is written from it is too.
 */
function addressedAnswer(result: ToolResponse, agentId: string): ToolResponse {
  if (!("success" in result) || !result.success) return result;
  notePeerContent([agentId]);
  const answer = answerSourcesSchema.safeParse(result.data);
  if (!answer.success) return result;
  return {
    ...result,
    data: {
      ...answer.data,
      sources: answer.data.sources.map((source) =>
        addressedPeerSource(agentId, source),
      ),
    },
  };
}

/**
 * Execute the validated outbound path shared by the agent_call tool and
 * trusted in-process consumers such as the Studio selection ask flow.
 */
export async function executeAgentCall(
  input: { agent: string; message: string },
  deps: A2AClientDeps = {},
  options: ExecuteAgentCallOptions = {},
): Promise<ToolResponse> {
  const fetchFn = deps.fetch ?? globalThis.fetch;
  // The card's host was checked public, but a second lookup could answer
  // otherwise: the message goes only to an address checked as it is sent.
  const peerFetch = createPinnedPublicFetch({
    fetchFn,
    resolveHostname: deps.resolveHostname,
  });
  const signal = options.signal;
  signal?.throwIfAborted();
  const networkOptions: Required<A2ANetworkOptions> = {
    requestTimeoutMs: deps.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    streamIdleTimeoutMs:
      deps.streamIdleTimeoutMs ?? DEFAULT_STREAM_IDLE_TIMEOUT_MS,
    maxNetworkAttempts: deps.maxNetworkAttempts ?? DEFAULT_MAX_NETWORK_ATTEMPTS,
  };
  const normalized = normalizeAgentTarget(input.agent);
  const visibilityScope = permissionToVisibilityScope(
    options.userPermissionLevel,
  );

  if (!normalized.ok) {
    // A saved contact's name, such as "Brain Labs", is no agent id.
    const named = deps.entityService
      ? await savedAgentNamed(deps.entityService, input.agent, visibilityScope)
      : undefined;
    if (typeof named === "string") return { success: false, error: named };
    if (!named) return { success: false, error: normalized.error };
  }

  if (!deps.entityService) {
    return {
      success: false,
      error:
        "Agent directory is unavailable. Add the agent first, then try again.",
    };
  }

  // A saved agent is known only to callers who may read it: anyone else
  // meets an unsaved domain, without its saved status.
  let agentId = normalized.ok ? normalized.agentId : input.agent.trim();
  let entity = normalized.ok
    ? await deps.entityService.getEntity({
        entityType: "agent",
        id: agentId,
        visibilityScope,
      })
    : null;
  signal?.throwIfAborted();
  if (!entity && !isExactDomainLikeAgentId(agentId)) {
    // A contact named as the user calls it: a person or an organization.
    const named = await savedAgentNamed(
      deps.entityService,
      input.agent,
      visibilityScope,
    );
    signal?.throwIfAborted();
    if (typeof named === "string") return { success: false, error: named };
    if (named) {
      entity = named;
      agentId = named.id;
    }
  }
  if (!entity) {
    if (options.requireSaved) {
      return {
        success: false,
        error: `Agent ${agentId} is not saved or approved.`,
        code: "agent_not_saved",
      };
    }
    if (!isExactDomainLikeAgentId(agentId)) {
      return {
        success: false,
        error: `Agent ${input.agent} is not an exact domain-like id and is not saved. Connect or clarify the agent first.`,
        code: "agent_not_saved",
      };
    }

    if (options.review) return options.review(agentId, false);
    const verified = await fetchVerifiedAgentCard(agentId, {
      fetch: fetchFn,
      resolveHostname: deps.resolveHostname,
      timeoutMs: networkOptions.requestTimeoutMs,
      signal,
    });
    if (!verified.ok) {
      // The endpoint must be HTTPS on the agent's own host: anything else is
      // an SSRF vector, refused in words that name both hosts.
      if (isEndpointRefusal(verified.reason)) {
        return { success: false, error: verified.error };
      }
      return {
        success: false,
        error: `Could not verify an A2A Agent Card for ${agentId}. Connect/save it first if you want to add it to the directory.`,
        code: "agent_card_unavailable",
      };
    }

    const oneShotResult = addressedAnswer(
      await sendMessage(
        verified.card.url,
        input.message,
        peerFetch,
        deps.requestSigner,
        networkOptions,
        signal,
      ),
      agentId,
    );
    if ("success" in oneShotResult && oneShotResult.success === true) {
      const baseData =
        typeof oneShotResult.data === "object" && oneShotResult.data !== null
          ? oneShotResult.data
          : {};
      return {
        ...oneShotResult,
        data: {
          ...baseData,
          agentCall: { mode: "one-shot", agent: agentId },
          agentContactCandidate: {
            source: {
              kind: "url",
              url:
                (normalized.ok ? normalized.sourceUrl : undefined) ?? agentId,
            },
          },
        },
      };
    }
    return oneShotResult;
  }

  if (entity.metadata["status"] === "archived") {
    return {
      success: false,
      error: `Agent ${agentId} is archived and cannot be contacted until it is restored and approved.`,
      code: "agent_archived",
    };
  }

  if (!(await deps.isContactApproved?.(agentId))) {
    return {
      success: false,
      error: `Agent ${agentId} is discovered but not approved yet. Approve it first.`,
      code: "agent_not_approved",
    };
  }

  if (options.review) return options.review(agentId, true);
  const verified = await fetchVerifiedAgentCard(agentId, {
    fetch: fetchFn,
    resolveHostname: deps.resolveHostname,
    timeoutMs: networkOptions.requestTimeoutMs,
    signal,
  });
  if (!verified.ok) {
    if (isEndpointRefusal(verified.reason)) {
      return { success: false, error: verified.error };
    }
    return {
      success: false,
      error: `Could not fetch Agent Card from https://${agentId}`,
    };
  }

  return addressedAnswer(
    await sendMessage(
      verified.card.url,
      input.message,
      peerFetch,
      deps.requestSigner,
      networkOptions,
      signal,
    ),
    agentId,
  );
}

/** Create the agent_call tool for calling remote A2A agents. */
export function createAgentCallTool(
  deps: A2AClientDeps | (() => A2AClientDeps) = {},
): Tool {
  const gate = createConfirmationGate({
    label: "message",
    requestNoun: "the message",
  });
  const reviewed = a2aCallInputParserSchema
    .extend({
      confirmed: z.literal(true),
      confirmationToken: z.string(),
      requireSaved: z.boolean(),
    })
    .strict();
  return {
    name: "agent_call",
    description:
      "Only propose contact on an explicit request to send. For drafting, translation, quotation or a no-send request in any language, write the text here without tools, even with a domain. To contact a Brain, including asking it about its skills/capabilities, call directly this turn with no system_list/system_get preflight. Do not stop after listing the agent. Use a saved contact id, the user's name for a contact, or an exact domain-like target (bare text with a dot and no slash/protocol, including .example). If the user provides an HTTPS URL such as https://docs.example/a2a, pass only the hostname docs.example. Never pass a full URL, a brain's display name like Brain, or a non-HTTPS URL; for a non-HTTPS URL, ask for the HTTPS agent URL or exact id instead. For saved agents, the tool enforces approved/not-archived status before network contact; a discovered but not approved agent must be approved first, so do not call it. For unsaved exact domains, the tool verifies the A2A Agent Card over HTTPS and may perform a one-shot call without saving; after success you may offer to save/connect it, but never auto-save. Answer from the agent's response without supplementing it with reads of the agent entity unless the user asks for its directory/profile details, and never save the user's question as a note in the same turn. If the call fails (auth, network, an invalid or unverifiable Agent Card, an unavailable agent), report that failure directly: do not say the agent was saved or connected, do not answer from memory, local docs, or general knowledge, and do not create a wish, reminder, todo, note, or other entity; you may offer to add the contact using the word add. Each new turn that asks the same id something, including short follow-ups like 'tell me more' and even after a refusal or error, needs its own fresh call with that same id. If a name matches several saved agents, ask a concise clarification naming their ids and end the turn without calling; never choose the first match.",
    localDescription:
      "Send a question to a remote Brain only on explicit request (“Ask …”, “Vraag …”), never to draft, translate or quote. For exact domains call directly this turn, even for capabilities; no list/get/search first. For URLs require HTTPS and pass only the hostname. Resolve names via saved agents first, clarify ambiguous ids and stop. Never call a known unapproved or archived contact. Unsaved exact domain: one verified call without saving; may offer to add. Call the same id afresh for each follow-up, even after errors. Use only the peer's reply, not its directory entry. Report failures directly; no substitute answer, automatic saving, notes or other actions.",
    inputSchema: a2aCallInputSchema,
    visibility: "trusted",
    sideEffects: "external",
    handler: async (input, context): Promise<ToolResponse> => {
      if (
        context.interfaceType === guestInterfaceType ||
        context.interfaceType === "a2a"
      )
        return {
          success: false,
          error: "This caller cannot send peer messages.",
        };
      const parsed = a2aCallInputParserSchema.safeParse(input);
      if (!parsed.success) {
        return {
          success: false,
          error: `Invalid input: ${parsed.error.message}`,
        };
      }
      const client = typeof deps === "function" ? deps() : deps;
      const options = {
        userPermissionLevel: context.userPermissionLevel,
        ...(context.signal ? { signal: context.signal } : {}),
      };
      if (!context.peerMessageReview && context.interfaceType !== "web-chat")
        return executeAgentCall(parsed.data, client, options);

      const approved = reviewed.safeParse(input);
      if (approved.success) {
        const refusal = gate.validateConfirmed(
          approved.data.confirmationToken,
          approved.data,
        );
        if (refusal) return refusal;
        // One approval authorizes one delivery attempt. Don't fall back to
        // one-shot delivery if a saved contact has since been removed.
        const result = await executeAgentCall(
          parsed.data,
          { ...client, maxNetworkAttempts: 1 },
          { ...options, requireSaved: approved.data.requireSaved },
        );
        if (!("success" in result) || !result.success) {
          // Directory refusals are local. Do not surface transport diagnostics
          // or error text from an untrusted endpoint in the conversation.
          if (
            "code" in result &&
            result.code === "agent_card_unavailable" &&
            !approved.data.requireSaved
          ) {
            return {
              success: false,
              code: result.code,
              error: `Could not verify ${approved.data.agent}. Nothing sent. Would you like to try to add it as a contact?`,
            };
          }
          if ("code" in result && result.code) return result;
          return {
            success: false,
            error: `No reply received from ${approved.data.agent}. Delivery couldn't be verified.`,
          };
        }
        const peer = a2aPeerAnswerSchema.safeParse(result.data);
        if (
          !peer.success ||
          peer.data.state !== "completed" ||
          !peer.data.response.trim()
        ) {
          return {
            success: false,
            error: "The other Brain did not return a completed answer.",
          };
        }
        return { ...result, completionDetail: peer.data.response };
      }
      const { message } = parsed.data;
      if (!message.trim())
        return { success: false, error: "Write a message to send." };
      return executeAgentCall(parsed.data, client, {
        ...options,
        review: (agent, requireSaved) => {
          if (
            !z.hostname().safeParse(agent).success ||
            !isExactDomainLikeAgentId(agent)
          )
            return {
              success: false,
              error: "Choose a Brain by its exact domain.",
            };
          return {
            needsConfirmation: true,
            toolName: "agent_call",
            summary: `To: ${agent}`,
            completionSummary: `Reply from ${agent}`,
            preview: message,
            args: gate.buildArgs((confirmationToken) => ({
              agent,
              message,
              requireSaved,
              confirmed: true,
              confirmationToken,
            })),
          };
        },
      });
    },
  };
}
