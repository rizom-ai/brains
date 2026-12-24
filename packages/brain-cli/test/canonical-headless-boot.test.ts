import { describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/client";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/client/stdio";
import { waitUntil } from "@brains/test-utils";
import { isRecord } from "@brains/utils/is-record";

const appEntrypoint = join(
  import.meta.dir,
  "fixtures",
  "canonical-headless-app.ts",
);

const VERBATIM_NOTE_BODY = `# Verbatim MCP Note

Keep **bold text**, \`inline code\`, and punctuation: alpha / beta.

- First item
- Second item — with an em dash

Final checksum: MCP-VERBATIM-7F3A.`;

function textContent(result: unknown): string {
  if (!isRecord(result) || !Array.isArray(result["content"])) return "";
  return result["content"]
    .flatMap((item) =>
      isRecord(item) &&
      item["type"] === "text" &&
      typeof item["text"] === "string"
        ? [item["text"]]
        : [],
    )
    .join("\n");
}

function objectContent(result: unknown): Record<string, unknown> {
  const parsed: unknown = JSON.parse(textContent(result));
  if (!isRecord(parsed)) throw new Error("Expected an MCP object payload");
  return parsed;
}

function successData(result: unknown): Record<string, unknown> {
  const payload = objectContent(result);
  const data = payload["data"];
  return payload["success"] === true && isRecord(data) ? data : payload;
}

const createPrompt = { name: "create", arguments: { type: "note" } };
const noteUri = "entity://note/headless-proof";

async function expectBasicSurface(client: Client): Promise<void> {
  expect(
    (await client.listTools()).tools.map(({ name }) => name).sort(),
  ).toEqual(["chat", "confirm"]);
  await expect(
    client.callTool({ name: "system_list", arguments: { entityType: "note" } }),
  ).rejects.toThrow("Tool system_list not found");
  for (const uri of ["entity://types", noteUri]) {
    await expect(client.readResource({ uri })).rejects.toThrow(
      "Method not found",
    );
  }
  await expect(client.getPrompt(createPrompt)).rejects.toThrow(
    "Method not found",
  );
  // Exercise the server even if the SDK would return an empty list locally.
  for (const method of [
    "resources/list",
    "resources/templates/list",
    "prompts/list",
  ] as const) {
    await expect(client.request({ method, params: {} })).rejects.toThrow(
      "Method not found",
    );
  }
}

describe("canonical headless walking skeleton", () => {
  test("hands seeded note content verbatim through canonical chat-only stdio MCP", async () => {
    const instanceDirectory = mkdtempSync(
      join(tmpdir(), "brain-canonical-basic-mcp-"),
    );
    const seedDirectory = join(instanceDirectory, "seed-content");
    mkdirSync(seedDirectory, { recursive: true });
    writeFileSync(
      join(seedDirectory, "headless-proof.md"),
      `---
title: Headless Proof
status: draft
---

${VERBATIM_NOTE_BODY}
`,
    );
    writeFileSync(
      join(instanceDirectory, "brain.yaml"),
      `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core]
plugins:
  mcp:
    mode: basic
  directory-sync:
    seedContentPath: ./seed-content
    seedContent: true
    initialSync: true
`,
    );

    const transport = new StdioClientTransport({
      command: "bun",
      args: [appEntrypoint],
      cwd: instanceDirectory,
      env: {
        ...getDefaultEnvironment(),
        OPENAI_API_KEY: "placeholder-headless-test",
        XDG_DATA_HOME: join(instanceDirectory, "xdg-data"),
        CANONICAL_HEADLESS_AI_SCENARIO: "read",
      },
      stderr: "pipe",
    });
    const client = new Client({
      name: "canonical-basic-mcp-test",
      version: "1.0.0",
    });
    let connected = false;

    try {
      await client.connect(transport);
      connected = true;
      await expectBasicSurface(client);

      let responseData: Record<string, unknown> = {};
      await waitUntil(
        async () => {
          const response = await client.callTool({
            name: "chat",
            arguments: {
              message:
                "Retrieve the seeded note with id headless-proof and return its body verbatim.",
              conversationId: "seeded-read",
            },
          });
          expect(response.isError).not.toBe(true);
          responseData = successData(response);
          return !String(responseData["text"]).includes("knowledge base ready");
        },
        "the seeded brain to answer through basic MCP chat",
        { timeoutMs: 20_000, intervalMs: 100 },
      );
      expect(responseData["text"]).toBe(VERBATIM_NOTE_BODY);
      // The reply is the answer; the turn's raw tool results stay in the brain.
      expect(responseData).not.toHaveProperty("toolResults");
    } finally {
      if (connected) await client.close();
      else await transport.close();
      rmSync(instanceDirectory, { recursive: true, force: true });
    }
  }, 120_000);

  // A brain without a content repo: directory-sync has no git block and the
  // environment carries no GIT_SYNC_TOKEN (getDefaultEnvironment passes only
  // HOME, PATH and the like). It still boots and mirrors to brain-data/.
  test("writes, confirms, and reads back through canonical basic MCP", async () => {
    const instanceDirectory = mkdtempSync(
      join(tmpdir(), "brain-canonical-basic-mcp-write-"),
    );
    mkdirSync(join(instanceDirectory, "seed-content"), { recursive: true });
    writeFileSync(
      join(instanceDirectory, "brain.yaml"),
      `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core]
plugins:
  mcp:
    mode: basic
  directory-sync:
    seedContentPath: ./seed-content
    seedContent: true
    initialSync: true
`,
    );

    const transport = new StdioClientTransport({
      command: "bun",
      args: [appEntrypoint],
      cwd: instanceDirectory,
      env: {
        ...getDefaultEnvironment(),
        OPENAI_API_KEY: "placeholder-headless-test",
        XDG_DATA_HOME: join(instanceDirectory, "xdg-data"),
        CANONICAL_HEADLESS_AI_SCENARIO: "write-confirm-read",
      },
      stderr: "pipe",
    });
    const client = new Client({
      name: "canonical-basic-mcp-write-test",
      version: "1.0.0",
    });
    let connected = false;

    try {
      await client.connect(transport);
      connected = true;
      expect(
        (await client.listTools()).tools.map(({ name }) => name).sort(),
      ).toEqual(["chat", "confirm"]);

      let pending: Record<string, unknown> = {};
      await waitUntil(
        async () => {
          pending = objectContent(
            await client.callTool({
              name: "chat",
              arguments: {
                message:
                  "Save this exact Markdown as a note:\n\n# MCP Basic Evidence Note\n\nProtocol write confirmation survived.",
                conversationId: "write-confirm-read",
              },
            }),
          );
          return pending["needsConfirmation"] === true;
        },
        "the seeded brain to request confirmation through basic MCP chat",
        { timeoutMs: 20_000, intervalMs: 100 },
      );
      const confirmationArgs = pending["args"];
      if (!isRecord(confirmationArgs)) {
        throw new Error("Expected MCP confirmation arguments");
      }
      const approvalId = confirmationArgs["approvalId"];
      if (typeof approvalId !== "string") {
        throw new Error(`Expected MCP approval id: ${JSON.stringify(pending)}`);
      }
      expect(pending).toMatchObject({
        needsConfirmation: true,
        toolName: "system_create",
        args: {
          conversationId: "write-confirm-read",
          approvalId,
        },
      });

      const confirmed = successData(
        await client.callTool({
          name: "confirm",
          arguments: {
            approvalId,
            confirmed: true,
            conversationId: "write-confirm-read",
          },
        }),
      );
      expect(confirmed["text"]).toContain("Completed");
      expect(confirmed).not.toHaveProperty("toolResults");
      expect(confirmed["readYourWrites"]).toEqual([
        expect.objectContaining({
          toolName: "system_create",
          entityId: "mcp-basic-evidence-note",
        }),
      ]);

      const retrieved = successData(
        await client.callTool({
          name: "chat",
          arguments: {
            message:
              "Retrieve the note with exact id mcp-basic-evidence-note and quote its body.",
            conversationId: "write-confirm-read",
          },
        }),
      );
      expect(retrieved["text"]).toContain(
        "Protocol write confirmation survived.",
      );

      const exported = join(
        instanceDirectory,
        "brain-data",
        "mcp-basic-evidence-note.md",
      );
      await waitUntil(
        () => existsSync(exported),
        "the confirmed note to be mirrored to brain-data/",
        { timeoutMs: 20_000, intervalMs: 100 },
      );
      expect(readFileSync(exported, "utf8")).toContain(
        "Protocol write confirmation survived.",
      );
    } finally {
      if (connected) await client.close();
      else await transport.close();
      rmSync(instanceDirectory, { recursive: true, force: true });
    }
  }, 120_000);

  test("boots core over MCP stdio, syncs its vault, and answers a tool", async () => {
    const instanceDirectory = mkdtempSync(
      join(tmpdir(), "brain-canonical-headless-"),
    );
    const seedDirectory = join(instanceDirectory, "seed-content");
    mkdirSync(seedDirectory, { recursive: true });
    writeFileSync(
      join(seedDirectory, "headless-proof.md"),
      `---
title: Headless Proof
status: draft
checksum: target-headless-seed
---

A headless brain imported this note before serving its first MCP request.
`,
    );
    writeFileSync(
      join(instanceDirectory, "brain.yaml"),
      `brain: brain
bundleContract: capability-bundles-v1
anchor: person
kind: professional
bundles: [core]
plugins:
  mcp:
    mode: debug
  directory-sync:
    seedContentPath: ./seed-content
    seedContent: true
    initialSync: true
`,
    );

    let stderr = "";
    const transport = new StdioClientTransport({
      command: "bun",
      args: [appEntrypoint],
      cwd: instanceDirectory,
      env: {
        ...getDefaultEnvironment(),
        OPENAI_API_KEY: "placeholder-headless-test",
        XDG_DATA_HOME: join(instanceDirectory, "xdg-data"),
      },
      stderr: "pipe",
    });
    transport.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    const client = new Client({
      name: "canonical-headless-test",
      version: "1.0.0",
    });
    let connected = false;

    try {
      await client.connect(transport);
      connected = true;

      const tools = await client.listTools();
      const toolNames = tools.tools.map(({ name }) => name);
      expect(toolNames).toContain("system_list");
      expect(
        (await client.listResources()).resources.map((r) => r.uri),
      ).toContain("entity://types");
      expect(
        (await client.listResourceTemplates()).resourceTemplates.map(
          (t) => t.uriTemplate,
        ),
      ).toContain("entity://{type}/{id}");
      expect((await client.listPrompts()).prompts.map((p) => p.name)).toContain(
        createPrompt.name,
      );
      expect((await client.getPrompt(createPrompt)).messages).toHaveLength(1);
      expect(
        (await client.readResource({ uri: "entity://types" })).contents,
      ).toHaveLength(1);
      // Workspaces are the shell's, so a brain without Studio serves them too.
      expect(toolNames).toEqual(
        expect.arrayContaining(["workspace_read", "workspace_run"]),
      );

      // The vault is imported by queued jobs after the app reports ready.
      await waitUntil(
        async () => {
          const listed = await client.callTool({
            name: "system_list",
            arguments: { entityType: "note" },
          });
          expect(listed.isError).not.toBe(true);
          return textContent(listed).includes('"id": "headless-proof"');
        },
        "the seeded vault to be imported",
        { timeoutMs: 20_000, intervalMs: 100 },
      );

      expect(
        (await client.readResource({ uri: noteUri })).contents,
      ).toMatchObject([
        {
          uri: noteUri,
          text: expect.stringContaining("A headless brain imported this note"),
        },
      ]);
      const detail = await client.callTool({
        name: "system_get",
        arguments: { entityType: "note", id: "headless-proof" },
      });
      expect(detail.isError).not.toBe(true);
      expect(textContent(detail)).toContain(
        "A headless brain imported this note before serving its first MCP request.",
      );

      expect(
        existsSync(join(instanceDirectory, "brain-data", "headless-proof.md")),
      ).toBe(true);
      expect(stderr).not.toContain("Production server listening");
      expect(stderr).not.toContain(
        "MCP HTTP transport requires the brain to serve HTTP",
      );
    } finally {
      if (connected) await client.close();
      else await transport.close();
      rmSync(instanceDirectory, { recursive: true, force: true });
    }
  }, 120_000);
});
