import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";

/**
 * Thin wrapper around the MCP SDK client for remote tool invocation.
 *
 * Connects to a brain's /mcp endpoint via StreamableHTTP, lists tools,
 * and calls them. Used by `brain <command> --remote <url>`.
 */
export class MCPClient {
  private client: Client;
  private transport: StreamableHTTPClientTransport;

  constructor(url: string, token?: string) {
    const headers: Record<string, string> = {};
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    this.transport = new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers },
    });

    this.client = new Client(
      {
        name: "brain-cli",
        version: "0.1.0",
      },
      { versionNegotiation: { mode: "auto" } },
    );
  }

  async connect(): Promise<void> {
    await this.client.connect(this.transport);
  }

  async close(): Promise<void> {
    await this.client.close();
  }

  async listTools(): Promise<
    Awaited<ReturnType<Client["listTools"]>>["tools"]
  > {
    const result = await this.client.listTools();
    return result.tools;
  }

  /** Keep the MCP failure flag and structured result alongside the text. */
  async callTool(
    name: string,
    input: Record<string, unknown>,
  ): ReturnType<Client["callTool"]> {
    return this.client.callTool({ name, arguments: input });
  }
}
