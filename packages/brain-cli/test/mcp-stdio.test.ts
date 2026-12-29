import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

/**
 * A brain an MCP client launches over stdio, as the built artifact: the
 * supervisor, the migrate step, the web child and the worker all descend from
 * the one process whose stdout the client parses and whose stdin it writes.
 * Only the real process tree shows who writes to that stdout and who reads
 * that stdin.
 */

const packageDir = join(import.meta.dir, "..");

const jsonRpcMessageSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.number().optional(),
  method: z.string().optional(),
  result: z.record(z.string(), z.unknown()).optional(),
  error: z.record(z.string(), z.unknown()).optional(),
});
type JsonRpcMessage = z.output<typeof jsonRpcMessageSchema>;

const toolListSchema = z.object({
  tools: z.array(z.object({ name: z.string() })).min(1),
});

function freePort(): number {
  const listener = Bun.listen({
    hostname: "127.0.0.1",
    port: 0,
    socket: { data() {} },
  });
  const { port } = listener;
  listener.stop(true);
  return port;
}

function writeStdioBrain(instanceDir: string, port?: number): void {
  writeFileSync(
    join(instanceDir, "brain.yaml"),
    [
      "brain: brain",
      "bundleContract: capability-bundles-v1",
      "anchor: person",
      "kind: professional",
      // Local models on a closed port: no key, and nothing leaves the machine.
      "model: local:qwen3:4b",
      "embeddingModel: local:embeddinggemma-2:270m",
      "modelRuntime:",
      "  url: http://127.0.0.1:9",
      "bundles:",
      "  - core",
      ...(port === undefined ? [] : ["  - web", `port: ${port}`]),
      "plugins:",
      ...(port === undefined ? [] : ["  mcp:", "    transport: stdio"]),
      "  onboarding:",
      "    enabled: false",
      "",
    ].join("\n"),
  );
}

interface StdioBrain {
  /** Resolves once the worker, the last process to start, reports ready. */
  ready: Promise<void>;
  send(message: Record<string, unknown>): void;
  /** The response to the request with this id, whenever it arrives. */
  response(id: number): Promise<JsonRpcMessage>;
  /** Everything written to stdout so far, one entry per line. */
  stdoutLines(): string[];
  stderrText(): string;
  /** Close the client's end of stdin and report how the brain exits. */
  closeStdin(): Promise<number | "still running">;
  stop(): Promise<void>;
}

function startStdioBrain(instanceDir: string): StdioBrain {
  const proc = Bun.spawn(
    ["bun", join(packageDir, "dist", "brain.js"), "start"],
    {
      cwd: instanceDir,
      env: { ...process.env, NODE_ENV: "production" },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    },
  );

  let stdout = "";
  let stderr = "";
  const waiters: Array<() => void> = [];
  const notify = (): void => {
    for (const waiter of waiters.splice(0)) waiter();
  };
  const collect = async (
    stream: ReadableStream<Uint8Array>,
    append: (text: string) => void,
  ): Promise<void> => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) {
      append(decoder.decode(chunk, { stream: true }));
      notify();
    }
    notify();
  };
  const drained = Promise.all([
    collect(proc.stdout, (text) => (stdout += text)),
    collect(proc.stderr, (text) => (stderr += text)),
  ]);
  void proc.exited.then(notify);

  const stdoutLines = (): string[] =>
    stdout.split("\n").filter((line) => line.length > 0);

  /** Wait for `find` to produce a value, checking again on every output. */
  const until = <T>(find: () => T | undefined, what: string): Promise<T> => {
    const found = find();
    if (found !== undefined) return Promise.resolve(found);
    if (proc.exitCode !== null) {
      return Promise.reject(
        new Error(`brain exited before ${what}\n${stderr.slice(-2000)}`),
      );
    }
    return new Promise<void>((resolve) => waiters.push(resolve)).then(() =>
      until(find, what),
    );
  };

  const parsedLine = (line: string): JsonRpcMessage | undefined => {
    try {
      const parsed = jsonRpcMessageSchema.safeParse(JSON.parse(line));
      return parsed.success ? parsed.data : undefined;
    } catch {
      return undefined;
    }
  };

  return {
    ready: until(
      () =>
        `${stdout}${stderr}`.includes("Brain worker runtime ready")
          ? true
          : undefined,
      "the worker was ready",
    ).then(() => undefined),
    send: (message): void => {
      void proc.stdin.write(`${JSON.stringify(message)}\n`);
      void proc.stdin.flush();
    },
    response: (id): Promise<JsonRpcMessage> =>
      until(
        () =>
          stdoutLines()
            .map(parsedLine)
            .find((message) => message?.id === id),
        `request ${id} was answered`,
      ),
    stdoutLines,
    stderrText: (): string => stderr,
    closeStdin: async (): Promise<number | "still running"> => {
      await proc.stdin.end();
      return Promise.race([
        proc.exited,
        Bun.sleep(30_000).then((): "still running" => "still running"),
      ]);
    },
    stop: async (): Promise<void> => {
      if (proc.exitCode === null) proc.kill();
      await proc.exited;
      await drained;
    },
  };
}

/** Fail with `what` when `promise` has not settled within `ms`. */
function within<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  return Promise.race([
    promise,
    Bun.sleep(ms).then((): never => {
      throw new Error(`timed out waiting until ${what}`);
    }),
  ]);
}

const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "mcp-stdio-test", version: "0.0.0" },
  },
};
const initialized = { jsonrpc: "2.0", method: "notifications/initialized" };
const listTools = { jsonrpc: "2.0", id: 2, method: "tools/list" };
const ping = { jsonrpc: "2.0", id: 3, method: "ping" };

function expectOnlyProtocolOnStdout(brain: StdioBrain): void {
  const notProtocol = brain
    .stdoutLines()
    .filter((line) => !isJsonRpcLine(line));
  expect(notProtocol).toEqual([]);
}

function isJsonRpcLine(line: string): boolean {
  try {
    return jsonRpcMessageSchema.safeParse(JSON.parse(line)).success;
  } catch {
    return false;
  }
}

async function expectSessionAnswered(brain: StdioBrain): Promise<void> {
  const initialization = await within(
    brain.response(1),
    90_000,
    "initialize was answered",
  );
  expect(initialization.result?.["serverInfo"]).toBeDefined();

  const tools = await within(
    brain.response(2),
    30_000,
    "tools/list was answered",
  );
  expect(toolListSchema.parse(tools.result).tools.length).toBeGreaterThan(0);

  const pong = await within(brain.response(3), 30_000, "ping was answered");
  expect(pong.result).toEqual({});
}

describe("built binary as a stdio MCP server", () => {
  it("answers a session sent the moment it starts, on a stdout that carries only the protocol", async () => {
    const instanceDir = mkdtempSync(join(tmpdir(), "brain-mcp-stdio-"));
    writeStdioBrain(instanceDir, freePort());
    const brain = startStdioBrain(instanceDir);
    try {
      for (const message of [initialize, initialized, listTools, ping]) {
        brain.send(message);
      }
      await expectSessionAnswered(brain);
      await within(brain.ready, 90_000, "the worker was ready");

      // The startup banner, the setup URL and each process's ready line are
      // all behind us; none of them may have reached the protocol stream.
      expect(brain.stderrText()).toContain("Brain web runtime ready");
      expect(brain.stderrText()).toContain("Passkey setup required");
      expectOnlyProtocolOnStdout(brain);
    } finally {
      await brain.stop();
      rmSync(instanceDir, { recursive: true, force: true });
    }
  }, 240_000);

  it.each(["explicit", "core only"] as const)(
    "answers a late session and stops on stdin close (%s)",
    async (mode) => {
      const instanceDir = mkdtempSync(join(tmpdir(), "brain-mcp-stdio-"));
      writeStdioBrain(
        instanceDir,
        mode === "explicit" ? freePort() : undefined,
      );
      const brain = startStdioBrain(instanceDir);
      try {
        // The worker is the last process to start; a request sent now reaches a
        // runtime in which every process that could read stdin is running.
        await within(brain.ready, 90_000, "the worker was ready");
        // Past the instant of readiness, as a client that connects later is.
        await Bun.sleep(1_000);
        for (const message of [initialize, initialized, listTools, ping]) {
          brain.send(message);
        }
        await expectSessionAnswered(brain);

        expect(await brain.closeStdin()).toBe(0);
        expectOnlyProtocolOnStdout(brain);
        expect(brain.stdoutLines()).toHaveLength(3);
      } finally {
        await brain.stop();
        rmSync(instanceDir, { recursive: true, force: true });
      }
    },
    240_000,
  );
});
