import { expect } from "bun:test";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { runCommand, startCommand } from "./packed-consumer";

/** Exercise the real protocol and the installed CLI against the same server. */
export async function checkMcpConsumer(
  directory: string,
  origin: string,
  token: string,
  mode: "basic" | "debug",
): Promise<void> {
  const client = new Client(
    { name: "authoring-consumer", version: "1.0.0" },
    { versionNegotiation: { mode: "auto" } },
  );
  const transport = new StreamableHTTPClientTransport(new URL("/mcp", origin), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const remote = ["bun", "run", "brain", "--remote", origin];
  const options = { env: { ...process.env, BRAIN_REMOTE_TOKEN: token } };
  await client.connect(transport);
  try {
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name);
    expect(names).toContain("chat");
    expect(names).toContain("confirm");
    for (const tool of tools)
      expect(tool.outputSchema?.["type"], tool.name).toBe("object");
    if (mode === "basic") {
      expect(names.sort()).toEqual(["chat", "confirm"]);
      const reply = await client.callTool({
        name: "chat",
        arguments: { message: "" },
      });
      expect(reply.isError).toBe(true);
      return;
    }
    const ok = await client.callTool({ name: "system_status", arguments: {} });
    expect(ok.structuredContent).toMatchObject({ success: true });
    expect(ok.content).toEqual([
      { type: "text", text: JSON.stringify(ok.structuredContent, null, 2) },
    ]);
    const missing = await client.callTool({
      name: "system_job_status",
      arguments: { jobId: "no-such-job" },
    });
    expect(missing.isError).toBe(true);
    expect(missing.structuredContent).toMatchObject({
      success: false,
      code: "not_found",
    });
    const help = await runCommand(
      [...remote, "search", "--help"],
      directory,
      options,
    );
    expect(help.stdout).toContain("--scope <json>");
    for (const args of [
      ["search", "wetlands"],
      ["search", "wetlands", "--scope", '{"kind":"all"}'],
    ]) {
      const search = await runCommand([...remote, ...args], directory, options);
      expect(JSON.parse(search.stdout)).toMatchObject({ success: true });
    }
    for (const [args, detail] of [
      [["get", "note"], "Input validation error"],
      [["system_job_status", "--jobId", "no-such-job"], "No job found"],
    ] as const) {
      const failed = await startCommand(
        [...remote, ...args],
        directory,
        options,
      ).completed;
      expect(failed.exitCode).toBe(1);
      expect(failed.stdout.trim()).toBe("");
      expect(failed.stderr.split(detail)).toHaveLength(2);
    }
  } finally {
    await client.close();
  }
}
