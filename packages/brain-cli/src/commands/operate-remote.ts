import type { CommandResult } from "../lib/command-result";
import type { MCPClient } from "../lib/mcp-client";
import { getErrorMessage } from "@brains/utils/error";
import { isPlainRecord } from "@brains/utils/predicates";

/** A single tool from the MCP listTools response. */
export type RemoteTool = Awaited<ReturnType<MCPClient["listTools"]>>[number];

export type RemoteToolClient = Pick<
  MCPClient,
  "connect" | "close" | "listTools" | "callTool"
>;

/** Builds the client `operateRemote` talks to. Injected so tests can fake it. */
export type RemoteToolClientFactory = (
  url: string,
  token: string | undefined,
) => Promise<RemoteToolClient>;

// Keep the MCP client SDK off the startup path of local commands.
const createMCPClient: RemoteToolClientFactory = async (url, token) => {
  const { MCPClient: ClientClass } = await import("../lib/mcp-client");
  return new ClientClass(url, token);
};

/** Never let registration order choose between two mutations named `generate`. */
function remoteCommands(
  tools: RemoteTool[],
  cliNameKey: string,
): {
  matches(name: string): RemoteTool[];
  available: string[];
} {
  function alias(tool: RemoteTool): string | undefined {
    const name = tool._meta?.[cliNameKey];
    return typeof name === "string" && name ? name : undefined;
  }
  function matches(name: string): RemoteTool[] {
    const exact = tools.find((tool) => tool.name === name);
    if (exact) return [exact];
    const declared = tools.filter((tool) => alias(tool) === name);
    if (declared.length) return declared;
    return tools.filter((tool) => tool.name.endsWith(`_${name}`));
  }
  const available = tools.map((tool) => {
    const short = alias(tool) ?? tool.name.slice(tool.name.indexOf("_") + 1);
    const candidates = matches(short);
    return candidates.length === 1 && candidates[0] === tool
      ? short
      : tool.name;
  });
  return { matches, available };
}

/** Older Brain servers return the response envelope as JSON text only. */
function remoteResult(
  result: Awaited<ReturnType<MCPClient["callTool"]>>,
): CommandResult {
  const text = result.content.find((item) => item.type === "text")?.text;
  let reply: unknown = result.structuredContent;
  if (reply === undefined && text?.trimStart().startsWith("{")) {
    try {
      reply = JSON.parse(text);
    } catch {
      // A plain-text MCP result need not be JSON.
      reply = undefined;
    }
  }
  if (isPlainRecord(reply) && reply["success"] === false) {
    const error = reply["error"];
    return {
      success: false,
      message: typeof error === "string" ? error : "Remote tool failed",
    };
  }
  if (result.isError)
    return { success: false, message: text ?? "Remote tool failed" };
  if (text !== undefined) console.log(text);
  else if (reply !== undefined) console.log(JSON.stringify(reply, null, 2));
  return { success: true };
}

export async function operateRemote(
  url: string,
  commandName: string,
  args: string[],
  flags: Record<string, unknown>,
  token: string | undefined,
  createClient: RemoteToolClientFactory = createMCPClient,
): Promise<CommandResult> {
  const client = await createClient(url, token);
  try {
    await client.connect();
    const tools = await client.listTools();
    const {
      CLI_NAME_META_KEY,
      jsonToolFields,
      mapCliFields,
      resolveCliToolFlags,
    } = await import("@brains/mcp-service");
    const commands = remoteCommands(tools, CLI_NAME_META_KEY);
    const help = commandName === "help";
    const name = help ? args[0] : commandName;
    if (!name)
      return {
        success: true,
        message: `Remote commands: ${commands.available.join(", ")}`,
      };
    const candidates = commands.matches(name);
    if (candidates.length > 1)
      return {
        success: false,
        message: `Ambiguous command: ${name}. Use one of: ${candidates.map((tool) => tool.name).join(", ")}`,
      };
    const tool = candidates[0];
    if (!tool) {
      const basic =
        tools.length === 2 &&
        tools.every((t) => t.name === "chat" || t.name === "confirm");
      return {
        success: false,
        message: `Unknown command: ${name}. Available: ${commands.available.join(", ")}${basic ? ". Basic MCP exposes only chat and confirm." : ""}`,
      };
    }
    const fields = jsonToolFields(tool.inputSchema.properties ?? {});
    if (help)
      return {
        success: true,
        message: [
          tool.name,
          tool.description,
          ...fields.map(
            (field) =>
              `  --${field.name}${field.boolean ? "" : field.coerce === "json" ? " <json>" : " <value>"}`,
          ),
        ].join("\n"),
      };
    const resolved = resolveCliToolFlags(name, fields, flags);
    if ("error" in resolved) return { success: false, message: resolved.error };
    const input = mapCliFields(fields, args, resolved.flags, tool.name);
    return remoteResult(await client.callTool(tool.name, input));
  } catch (error) {
    return {
      success: false,
      message: getErrorMessage(error, "Remote operation failed"),
    };
  } finally {
    await client.close();
  }
}
