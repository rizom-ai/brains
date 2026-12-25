import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import type {
  RemoteTool,
  RemoteToolClient,
  RemoteToolClientFactory,
} from "../src/commands/operate-remote";
import type { CommandResult } from "../src/lib/command-result";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";

/** What a brain in basic mode, the default, advertises. */
const BASIC_TOOLS: RemoteTool[] = [
  {
    name: "chat",
    inputSchema: {
      type: "object",
      properties: {
        message: { type: "string" },
        conversationId: { type: "string" },
      },
      required: ["message"],
    },
  },
  {
    name: "confirm",
    inputSchema: {
      type: "object",
      properties: {
        approvalId: { type: "string" },
        confirmed: { type: "boolean" },
        conversationId: { type: "string" },
      },
      required: ["approvalId", "confirmed", "conversationId"],
    },
  },
];

const URL = "https://mybrain.example.com";
const DOCUMENTED = `brain --remote ${URL} chat "What have I written about wetlands?"`;

describe("chatting with a remote brain", () => {
  let dir: string;
  let connections: string[];
  let calls: { name: string; input: unknown }[];
  let printed: ReturnType<typeof spyOn<Console, "log">>;

  const createClient: RemoteToolClientFactory = async (url) => {
    connections.push(url);
    return {
      connect: async (): Promise<void> => {},
      close: async (): Promise<void> => {},
      listTools: async (): Promise<RemoteTool[]> => BASIC_TOOLS,
      callTool: async (
        name,
        input,
      ): ReturnType<RemoteToolClient["callTool"]> => {
        calls.push({ name, input });
        return { content: [{ type: "text", text: "Two notes on wetlands." }] };
      },
    };
  };

  const brain = (...argv: string[]): Promise<CommandResult> =>
    runCommand(parseArgs(argv), dir, createClient);

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "brain-cli-remote-chat-"));
    connections = [];
    calls = [];
    printed = spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    printed.mockRestore();
    rmSync(dir, { recursive: true, force: true });
  });

  it("runs the line the CLI reference documents and prints the reply", async () => {
    expect(
      readFileSync(join(import.meta.dir, "../docs/cli-reference.md"), "utf8"),
    ).toContain(`\n${DOCUMENTED}\n`);

    const result = await brain(
      "--remote",
      URL,
      "chat",
      "What have I written about wetlands?",
    );

    expect(result).toEqual({ success: true });
    expect(connections).toEqual([`${URL}/mcp`]);
    expect(calls).toEqual([
      {
        name: "chat",
        input: { message: "What have I written about wetlands?" },
      },
    ]);
    expect(printed).toHaveBeenCalledWith("Two notes on wetlands.");
  });

  it("continues the conversation a reply names", async () => {
    await brain(
      ...["chat", "And in 2025?", "--conversationId", "conversation-1"],
      ...["--remote", URL],
    );

    expect(calls).toEqual([
      {
        name: "chat",
        input: { message: "And in 2025?", conversationId: "conversation-1" },
      },
    ]);
  });

  it("takes an unquoted message whole", async () => {
    await brain("--remote", URL, "chat", "what", "about", "wetlands");

    expect(calls).toEqual([
      { name: "chat", input: { message: "what about wetlands" } },
    ]);
  });

  it("answers an approval with confirm", async () => {
    const result = await brain(
      ...["--remote", URL, "confirm", "--approvalId", "approval-1"],
      ...["--confirmed=true", "--conversationId", "conversation-1"],
    );

    expect(result.success).toBe(true);
    expect(calls).toEqual([
      {
        name: "confirm",
        input: {
          approvalId: "approval-1",
          confirmed: true,
          conversationId: "conversation-1",
        },
      },
    ]);
  });

  it("explains that the terminal chat is local when no message is given", async () => {
    const result = await brain("--remote", URL, "chat");

    expect(result.success).toBe(false);
    expect(result.message).toContain("interactive");
    expect(result.message).toContain(`\`brain --remote ${URL} chat "`);
    expect(connections).toEqual([]);
  });

  it("points a refused command only to what every remote mode offers", async () => {
    const result = await brain("--remote", URL, "start");

    expect(result.success).toBe(false);
    const suggested = [
      ...(result.message ?? "").matchAll(/`brain (--remote [^`]+)`/g),
    ].map((match) => match[1] ?? "");
    expect(suggested).toEqual([`--remote ${URL} help`]);
    expect(await brain(...suggested.join().split(" "))).toEqual({
      success: true,
      message: "Remote commands: chat, confirm",
    });
  });
});
