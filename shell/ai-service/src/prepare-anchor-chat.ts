import { request } from "node:http";
import type { IMCPService } from "@brains/mcp-service";
import { AgentService } from "./agent-service";
import type { IAgentService } from "./agent-types";
import { availableTools, localMemberTools } from "./brain-agent";
import { resolveTextProvider } from "./provider-selection";
import { toModelVisibleInputSchema, toSDKInputSchema } from "./sdk-tools";

/** Prime only the runtime's prefix cache. No conversation, model loop,
 * executable tools or retained answer. A real turn still builds its entire
 * prompt afresh, including permissions, availability and today's date. */
export async function prepareAnchorChat(
  ai: { model: string; modelRuntimeUrl?: string | undefined },
  {
    agentService,
    mcpService,
  }: {
    agentService: IAgentService;
    mcpService: IMCPService;
  },
  signal: AbortSignal,
): Promise<void> {
  const { provider, modelId } = resolveTextProvider(ai.model);
  if (
    provider !== "local" ||
    !ai.modelRuntimeUrl ||
    !(agentService instanceof AgentService)
  )
    return;
  const url = new URL(ai.modelRuntimeUrl);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  )
    return;

  const deadline = AbortSignal.any([signal, AbortSignal.timeout(90_000)]);
  deadline.throwIfAborted();
  const instructions = agentService.instructionsFor("admin", {
    isAnchor: true,
  });
  const available = await availableTools(
    mcpService
      .listAgentToolsForPermissionLevel("admin")
      .map(({ tool }) => tool),
    // A new chat: what is prepared must match its first turn.
    { callerLevel: "admin", conversationId: "", prepareModelInputs: false },
  );
  deadline.throwIfAborted();
  if (!available.some(({ name }) => name === "system_search")) return;
  const tools = await Promise.all(
    localMemberTools(available).map(async (tool) => {
      const { inputSchema } = toSDKInputSchema(
        toModelVisibleInputSchema(tool.inputSchema),
        false,
      );
      return {
        type: "function",
        function: {
          name: tool.name,
          description: tool.description,
          parameters: await inputSchema.jsonSchema,
        },
      };
    }),
  );
  deadline.throwIfAborted();
  // Direct loopback only: no environment proxy, redirects, retries or
  // provider credentials. Never interpret the reply, even a tool call.
  url.pathname = "/v1/chat/completions";
  const body = JSON.stringify({
    model: modelId,
    messages: [{ role: "system", content: instructions }],
    tools,
    max_tokens: 1,
    stream: false,
  });
  await new Promise<void>((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        agent: false,
        signal: deadline,
        headers: {
          "content-type": "application/json",
          "content-length": Buffer.byteLength(body),
        },
      },
      (res) => {
        res.destroy();
        if (res.statusCode === 200) resolve();
        else reject(new Error("Local runtime declined preparation"));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
