import { describe, it, expect, beforeEach, mock, spyOn } from "bun:test";
import {
  createMcpHandler,
  InMemoryTransport,
} from "@modelcontextprotocol/server";
import type { McpServer, ToolAnnotations } from "@modelcontextprotocol/server";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { MCPService } from "../src/mcp-service";
import type { IMessageBus } from "@brains/messaging-service";
import { createMockMessageBus } from "@brains/messaging-service/test";
import { notePeerContent } from "@brains/operation-context";
import { createMockLogger, createSilentLogger } from "@brains/test-utils";
import { isRecord } from "@brains/utils/is-record";
import { z } from "@brains/utils/zod";
import type { Tool, Resource, ResourceTemplate, Prompt } from "../src/types";

interface ProtocolToolHandlerContext {
  mcpReq: {
    _meta?: Record<string, unknown>;
    signal: AbortSignal;
  };
  http?: {
    authInfo?: {
      token: string;
      clientId: string;
      scopes: string[];
      extra?: Record<string, unknown>;
    };
  };
}

interface InspectableRegisteredTool {
  annotations?: ToolAnnotations | undefined;
  handler: (
    params: Record<string, unknown>,
    context: ProtocolToolHandlerContext,
  ) => Promise<unknown>;
}

interface InspectableResourceTemplate {
  completeCallback: (
    variable: string,
  ) =>
    | ((
        value: string,
        context?: { arguments?: Record<string, string> },
      ) => string[] | Promise<string[]>)
    | undefined;
}

interface InspectableRegisteredResourceTemplate {
  resourceTemplate: InspectableResourceTemplate;
}

/**
 * The SDK server as its own internals.
 *
 * McpServer keeps its registrations in underscore-prefixed fields that are not
 * on its public type. Asserting what a plugin registered means reading them,
 * and there is nothing to write a satisfies against — the shape belongs to the
 * SDK, not to us. The widening lives in inspectMcpServer below so it is named
 * once, and these interfaces record what the tests rely on, so an SDK upgrade
 * that moves them fails here rather than silently reporting nothing.
 */
interface InspectableMcpServer {
  _registeredTools: Record<string, InspectableRegisteredTool>;
  _registeredResources: Record<string, unknown>;
  _registeredResourceTemplates: Record<
    string,
    InspectableRegisteredResourceTemplate
  >;
  _registeredPrompts: Record<string, unknown>;
}

/**
 * Parsed rather than asserted: a cast would read `undefined` and report
 * nothing when the SDK moves these fields, which is the failure this
 * inspection exists to catch.
 */
const inspectableMcpServerSchema: z.ZodType<InspectableMcpServer> =
  z.looseObject({
    _registeredTools: z.record(
      z.string(),
      z.looseObject({
        annotations: z.custom<ToolAnnotations>().optional(),
        handler: z.custom<InspectableRegisteredTool["handler"]>(
          (value) => typeof value === "function",
          "registered tool handler must be callable",
        ),
      }),
    ),
    _registeredResources: z.record(z.string(), z.unknown()),
    _registeredResourceTemplates: z.record(
      z.string(),
      z.looseObject({
        resourceTemplate: z.looseObject({
          completeCallback: z.custom<
            InspectableResourceTemplate["completeCallback"]
          >(
            (value) => typeof value === "function",
            "resource template completeCallback must be callable",
          ),
        }),
      }),
    ),
    _registeredPrompts: z.record(z.string(), z.unknown()),
  });

function inspectMcpServer(server: McpServer): InspectableMcpServer {
  return inspectableMcpServerSchema.parse(server);
}

function listProtocolToolNames(server: McpServer): string[] {
  return Object.keys(inspectMcpServer(server)._registeredTools);
}

function getProtocolToolAnnotations(
  server: McpServer,
  name: string,
): ToolAnnotations | undefined {
  return inspectMcpServer(server)._registeredTools[name]?.annotations;
}

function listProtocolResourceUris(server: McpServer): string[] {
  return Object.keys(inspectMcpServer(server)._registeredResources);
}

function listProtocolResourceTemplateNames(server: McpServer): string[] {
  return Object.keys(inspectMcpServer(server)._registeredResourceTemplates);
}

function listProtocolPromptNames(server: McpServer): string[] {
  return Object.keys(inspectMcpServer(server)._registeredPrompts);
}

async function callProtocolTool(
  server: McpServer,
  name: string,
  params: Record<string, unknown>,
  context: ProtocolToolHandlerContext,
): Promise<unknown> {
  return inspectMcpServer(server)._registeredTools[name]?.handler(
    params,
    context,
  );
}

describe("MCPService", () => {
  let mcpService: MCPService;
  let mockMessageBus: IMessageBus;

  beforeEach(() => {
    // Create mock message bus with all required methods
    // The shared factory rather than a hand-built literal: it implements the
    // whole bus, so a member added to IMessageBus does not silently leave this
    // stub incomplete.
    mockMessageBus = createMockMessageBus({
      returns: {
        send: { success: true, data: { success: true, data: "test" } },
      },
    });

    mcpService = MCPService.createFresh(mockMessageBus, createSilentLogger());
  });

  describe("registration ownership", () => {
    it.each(["admin", "public"] as const)(
      "rejects duplicate capabilities even at %s permission without changing ownership",
      (permission) => {
        mcpService.setProtocolMode("debug");
        mcpService.setPermissionLevel(permission);
        const tool: Tool = {
          name: "owned_tool",
          description: "Original tool",
          inputSchema: {},
          handler: async () => ({ success: true }),
        };
        const resource: Resource = {
          name: "owned-resource",
          uri: "test://owned",
          description: "Original resource",
          mimeType: "text/plain",
          handler: async () => ({ contents: [] }),
        };
        const template: ResourceTemplate = {
          name: "owned-template",
          uriTemplate: "test://template/{id}",
          description: "Original template",
          mimeType: "text/plain",
          handler: async () => ({ contents: [] }),
        };
        const prompt: Prompt = {
          name: "owned-prompt",
          args: {},
          handler: async () => ({ messages: [] }),
        };
        mcpService.registerTool("owner", tool);
        mcpService.registerResource("owner", resource);
        mcpService.registerResourceTemplate("owner", template);
        mcpService.registerPrompt("owner", prompt);

        expect(() => mcpService.registerTool("other", tool)).toThrow(
          "already registered",
        );
        expect(() => mcpService.registerResource("other", resource)).toThrow(
          "already registered",
        );
        expect(() =>
          mcpService.registerResourceTemplate("other", template),
        ).toThrow("already registered");
        expect(() => mcpService.registerPrompt("other", prompt)).toThrow(
          "already registered",
        );
        mcpService.unregisterPlugin("other");

        expect(mcpService.listTools().map((entry) => entry.pluginId)).toEqual([
          "owner",
        ]);
        expect(mcpService.listResources()).toEqual([
          { pluginId: "owner", resource },
        ]);
        const server = mcpService.createMcpServer("admin");
        expect(listProtocolToolNames(server)).toEqual([tool.name]);
        expect(listProtocolResourceUris(server)).toEqual([resource.uri]);
        expect(listProtocolResourceTemplateNames(server)).toEqual([
          template.name,
        ]);
        expect(listProtocolPromptNames(server)).toEqual([prompt.name]);
      },
    );

    it.each(["resource", "template", "prompt"] as const)(
      "does not retain a %s after SDK registration fails",
      (kind) => {
        mcpService.setProtocolMode("debug");
        const resource: Resource = {
          name: "retry-resource",
          uri: "test://retry",
          description: "Retry resource",
          mimeType: "text/plain",
          handler: async () => ({ contents: [] }),
        };
        const template: ResourceTemplate = {
          name: "retry-template",
          uriTemplate: "test://retry/{id}",
          description: "Retry template",
          mimeType: "text/plain",
          handler: async () => ({ contents: [] }),
        };
        const prompt: Prompt = {
          name: "retry-prompt",
          args: {},
          handler: async () => ({ messages: [] }),
        };
        const register = (): void => {
          switch (kind) {
            case "resource":
              return mcpService.registerResource("owner", resource);
            case "template":
              return mcpService.registerResourceTemplate("owner", template);
            case "prompt":
              return mcpService.registerPrompt("owner", prompt);
          }
        };
        const failure = new Error("SDK registration failed");
        const sdkRegistration = spyOn(
          mcpService.getMcpServer(),
          kind === "prompt" ? "registerPrompt" : "registerResource",
        ).mockImplementationOnce(() => {
          throw failure;
        });
        try {
          expect(register).toThrow(failure);
          const server = mcpService.createMcpServer("admin");
          expect(listProtocolResourceUris(server)).toEqual([]);
          expect(listProtocolResourceTemplateNames(server)).toEqual([]);
          expect(listProtocolPromptNames(server)).toEqual([]);
        } finally {
          sdkRegistration.mockRestore();
        }
        register();
        const server = mcpService.createMcpServer("admin");
        const names =
          kind === "resource"
            ? listProtocolResourceUris(server)
            : kind === "template"
              ? listProtocolResourceTemplateNames(server)
              : listProtocolPromptNames(server);
        expect(names).toEqual([
          kind === "resource"
            ? resource.uri
            : kind === "template"
              ? template.name
              : prompt.name,
        ]);
      },
    );

    it("does not retain a tool when SDK registration fails and permits a retry", () => {
      mcpService.setProtocolMode("debug");
      const tool: Tool = {
        name: "retry_tool",
        description: "Retry tool",
        inputSchema: {},
        handler: async () => ({ success: true }),
      };
      const failure = new Error("SDK registration failed");
      const register = spyOn(
        mcpService.getMcpServer(),
        "registerTool",
      ).mockImplementationOnce(() => {
        throw failure;
      });
      try {
        expect(() => mcpService.registerTool("owner", tool)).toThrow(failure);
        expect(mcpService.listTools()).toEqual([]);
      } finally {
        register.mockRestore();
      }
      mcpService.registerTool("owner", tool);
      expect(listProtocolToolNames(mcpService.getMcpServer())).toEqual([
        tool.name,
      ]);
      expect(mcpService.listTools()[0]?.pluginId).toBe("owner");
    });
  });

  describe("plugin instructions", () => {
    it("returns no instructions before any plugin registers", () => {
      expect(mcpService.getInstructions()).toEqual([]);
    });

    it("collects instructions from plugins in registration order", () => {
      mcpService.registerInstructions("plugin-a", "Always be concise.");
      mcpService.registerInstructions("plugin-b", "Prefer markdown tables.");

      expect(mcpService.getInstructions()).toEqual([
        "Always be concise.",
        "Prefer markdown tables.",
      ]);
    });

    it("replaces a plugin's instructions on re-registration", () => {
      mcpService.registerInstructions("plugin-a", "Old guidance.");
      mcpService.registerInstructions("plugin-a", "New guidance.");

      expect(mcpService.getInstructions()).toEqual(["New guidance."]);
    });
  });

  describe("plugin teardown", () => {
    it("removes only capabilities owned by the target plugin", () => {
      const createTool = (name: string): Tool => ({
        name,
        description: name,
        inputSchema: {},
        handler: async () => ({ success: true, data: name }),
      });
      mcpService.setProtocolMode("debug");
      mcpService.registerTool("plugin-a", createTool("tool-a"));
      mcpService.registerTool("plugin-b", createTool("tool-b"));
      mcpService.registerInstructions("plugin-a", "A instructions");
      mcpService.registerInstructions("plugin-b", "B instructions");

      mcpService.unregisterPlugin("plugin-a");

      expect(mcpService.listTools().map(({ tool }) => tool.name)).toEqual([
        "tool-b",
      ]);
      expect(mcpService.getInstructions()).toEqual(["B instructions"]);
      expect(listProtocolToolNames(mcpService.getMcpServer())).toEqual([
        "tool-b",
      ]);
    });
  });

  describe("initialization", () => {
    it("should give each instance its own MCP server", () => {
      const first = MCPService.createFresh(
        mockMessageBus,
        createSilentLogger(),
      );
      const second = MCPService.createFresh(
        mockMessageBus,
        createSilentLogger(),
      );
      expect(first).not.toBe(second);
      expect(first.getMcpServer()).not.toBe(second.getMcpServer());
    });
  });

  describe("tool registration", () => {
    it("should register a tool with admin permission", () => {
      const tool: Tool = {
        name: "test_tool",
        description: "Test tool",
        inputSchema: {
          input: z.string(),
        },
        visibility: "admin",
        handler: async () => ({ success: true, data: "Test success" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("test-plugin", tool);

      const tools = mcpService.listTools();
      expect(tools).toHaveLength(1);
      expect(tools[0]?.pluginId).toBe("test-plugin");
      expect(tools[0]?.tool).toEqual(
        expect.objectContaining({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          visibility: tool.visibility,
        }),
      );
    });

    it("should always store tools in registry regardless of permission level", () => {
      const tool: Tool = {
        name: "admin_tool",
        description: "Admin tool",
        inputSchema: {},
        visibility: "trusted",
        handler: async () => ({ success: true, data: "Admin success" }),
      };

      mcpService.setPermissionLevel("public");
      mcpService.registerTool("admin-plugin", tool);

      // Internal registry has the tool (agent needs it)
      expect(mcpService.listTools()).toHaveLength(1);
      // Per-call filtering respects permissions
      expect(mcpService.listToolsForPermissionLevel("public")).toHaveLength(0);
      expect(mcpService.listToolsForPermissionLevel("trusted")).toHaveLength(1);
    });

    it("forwards channel metadata without trusting client user metadata", async () => {
      mcpService.setProtocolMode("debug");
      const tool: Tool = {
        name: "metadata_tool",
        description: "Metadata tool",
        inputSchema: {
          input: z.string(),
        },
        visibility: "admin",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.setAnchorStatus(true);
      mcpService.registerTool("metadata-plugin", tool);

      await callProtocolTool(
        mcpService.getMcpServer(),
        "metadata_tool",
        { input: "value" },
        {
          mcpReq: {
            _meta: {
              interfaceType: "matrix",
              userId: "user-1",
              channelId: "room-1",
              channelName: "Room One",
              progressToken: "progress-1",
            },
            signal: new AbortController().signal,
          },
        },
      );

      expect(mockMessageBus.send).toHaveBeenCalledWith({
        type: "plugin:metadata-plugin:tool:execute",
        payload: expect.objectContaining({
          toolName: "metadata_tool",
          args: { input: "value" },
          progressToken: "progress-1",
          interfaceType: "matrix",
          actor: {
            kind: "external",
            externalActorId: expect.stringMatching(/^ext_/),
          },
          channelId: "room-1",
          channelName: "Room One",
          userPermissionLevel: "admin",
          isAnchor: true,
          signal: expect.any(AbortSignal),
        }),
        sender: "MCPService",
      });
    });

    it("prefers the server-verified subject over client user metadata", async () => {
      mcpService.setProtocolMode("debug");
      const tool: Tool = {
        name: "verified_subject_tool",
        description: "Verified subject tool",
        inputSchema: {},
        visibility: "admin",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("metadata-plugin", tool);

      await callProtocolTool(
        mcpService.getMcpServer(),
        "verified_subject_tool",
        {},
        {
          mcpReq: {
            _meta: { userId: "spoofed-user" },
            signal: new AbortController().signal,
          },
          http: {
            authInfo: {
              token: "token",
              clientId: "client-1",
              scopes: ["mcp"],
              extra: {
                subject: "verified-operator",
                actor: {
                  kind: "user",
                  userId: "verified-operator",
                  canonicalId: "user:verified-operator",
                },
                displayName: "Mira",
                isAnchor: true,
              },
            },
          },
        },
      );

      expect(mockMessageBus.send).toHaveBeenCalledWith(
        expect.objectContaining({
          payload: expect.objectContaining({
            actor: {
              kind: "user",
              userId: "verified-operator",
              canonicalId: "user:verified-operator",
            },
            displayName: "Mira",
            isAnchor: true,
          }),
        }),
      );
    });

    it("should pass compliant registered tool responses through unchanged", async () => {
      const context = {
        interfaceType: "test",
        actor: { kind: "user" as const, userId: "user-1" },
      };
      const responses = [
        { success: true as const, data: { value: "ok" }, message: "Done" },
        { success: false as const, error: "Nope", code: "NOPE" },
        {
          needsConfirmation: true as const,
          toolName: "confirm_tool",
          summary: "Confirm?",
          args: { id: "123" },
        },
      ];

      for (const [index, response] of responses.entries()) {
        const tool: Tool = {
          name: `compliant_tool_${index}`,
          description: "Compliant tool",
          inputSchema: {},
          handler: async () => response,
        };

        mcpService.registerTool("test-plugin", tool);
        const registeredTool = mcpService.listTools()[index]?.tool;
        expect(registeredTool).toBeDefined();
        if (!registeredTool) {
          throw new Error("Expected registered tool");
        }
        expect(await registeredTool.handler({}, context)).toEqual(response);
      }
    });

    it("should coerce non-compliant registered tool responses to tool errors", async () => {
      const logger = createMockLogger();
      mcpService = MCPService.createFresh(mockMessageBus, logger);
      const invalidResponses = [
        JSON.parse('{"success":false}'),
        JSON.parse('{"success":true}'),
        { success: true, data: "ok", formatted: "extra" },
      ];

      for (const [index, invalidResponse] of invalidResponses.entries()) {
        const tool: Tool = {
          name: `invalid_tool_${index}`,
          description: "Invalid tool",
          inputSchema: {},
          handler: async () => invalidResponse,
        };

        mcpService.registerTool("invalid-plugin", tool);
        const registeredTool = mcpService.listTools()[index]?.tool;
        expect(registeredTool).toBeDefined();
        if (!registeredTool) {
          throw new Error("Expected registered tool");
        }

        expect(
          await registeredTool.handler(
            {},
            {
              interfaceType: "test",
              actor: { kind: "user", userId: "user-1" },
            },
          ),
        ).toEqual({
          success: false,
          error: `Tool invalid_tool_${index} returned an invalid response shape`,
        });
      }

      expect(logger.error).toHaveBeenCalledTimes(invalidResponses.length);
      expect(logger.error).toHaveBeenCalledWith(
        "Tool returned non-compliant response",
        expect.objectContaining({
          pluginId: "invalid-plugin",
          toolName: "invalid_tool_0",
          issues: expect.any(Array),
        }),
      );
    });

    it("should register multiple tools from different plugins", () => {
      const tool1: Tool = {
        name: "plugin1_tool",
        description: "Plugin 1 tool",
        inputSchema: {},
        handler: async () => ({ success: true, data: "Plugin 1 success" }),
      };

      const tool2: Tool = {
        name: "plugin2_tool",
        description: "Plugin 2 tool",
        inputSchema: {},
        handler: async () => ({ success: true, data: "Plugin 2 success" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("plugin1", tool1);
      mcpService.registerTool("plugin2", tool2);

      const tools = mcpService.listTools();
      expect(tools).toHaveLength(2);
      expect(tools.map((t) => t.tool.name)).toEqual([
        "plugin1_tool",
        "plugin2_tool",
      ]);
    });
  });

  describe("getCliTools", () => {
    it("should return only tools with cli metadata", () => {
      const toolWithCli: Tool = {
        name: "system_list",
        description: "List entities",
        inputSchema: {},
        handler: async () => ({ success: true, data: [] }),
        cli: { name: "list" },
      };

      const toolWithoutCli: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: {},
        handler: async () => ({ success: true, data: {} }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("system", toolWithCli);
      mcpService.registerTool("system", toolWithoutCli);

      const cliTools = mcpService.getCliTools();
      expect(cliTools).toHaveLength(1);
      expect(cliTools[0]?.tool.name).toBe("system_list");
      expect(cliTools[0]?.tool.cli?.name).toBe("list");
    });

    it("should keep CLI discovery independent from direct MCP exposure", () => {
      const cliTool: Tool = {
        name: "agent_cli_only",
        description: "Agent and CLI command",
        inputSchema: {},
        directMcpExposure: "none",
        handler: async () => ({ success: true, data: {} }),
        cli: { name: "agent-command" },
      };

      mcpService.registerTool("plugin", cliTool);

      expect(mcpService.getCliTools().map((entry) => entry.tool.name)).toEqual([
        "agent_cli_only",
      ]);
    });

    it("should return empty array when no tools have cli metadata", () => {
      const tool: Tool = {
        name: "internal_tool",
        description: "Internal",
        inputSchema: {},
        handler: async () => ({ success: true, data: {} }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("internal", tool);

      expect(mcpService.getCliTools()).toHaveLength(0);
    });
  });

  describe("resource registration", () => {
    it("should register a resource", () => {
      const resource: Resource = {
        name: "test://resource",
        uri: "test://resource",
        description: "Test resource",
        mimeType: "text/plain",
        handler: async () => ({
          contents: [{ text: "test content", uri: "test://resource" }],
        }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerResource("test-plugin", resource);

      const resources = mcpService.listResources();
      expect(resources).toHaveLength(1);
      expect(resources[0]).toEqual({
        pluginId: "test-plugin",
        resource,
      });
    });

    it("should register multiple resources", () => {
      const resource1: Resource = {
        name: "plugin1://resource",
        uri: "plugin1://resource",
        description: "Plugin 1 resource",
        handler: async () => ({
          contents: [{ text: "resource 1", uri: "plugin1://resource" }],
        }),
      };

      const resource2: Resource = {
        name: "plugin2://resource",
        uri: "plugin2://resource",
        description: "Plugin 2 resource",
        handler: async () => ({
          contents: [{ text: "resource 2", uri: "plugin2://resource" }],
        }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerResource("plugin1", resource1);
      mcpService.registerResource("plugin2", resource2);

      const resources = mcpService.listResources();
      expect(resources).toHaveLength(2);
      expect(resources.map((r) => r.resource.uri)).toEqual([
        "plugin1://resource",
        "plugin2://resource",
      ]);
    });
  });

  describe("permission levels", () => {
    it("should update permission level", () => {
      // Just verify it doesn't throw
      expect(() => mcpService.setPermissionLevel("trusted")).not.toThrow();
    });

    it("should store all tools in registry regardless of permission level", () => {
      const publicTool: Tool = {
        name: "public_tool",
        description: "Public tool",
        inputSchema: {},
        visibility: "public",
        handler: async () => ({ success: true, data: "Public success" }),
      };

      const trustedTool: Tool = {
        name: "trusted_tool",
        description: "Trusted tool",
        inputSchema: {},
        visibility: "trusted",
        handler: async () => ({ success: true, data: "Trusted success" }),
      };

      const adminTool: Tool = {
        name: "admin_tool",
        description: "Admin tool",
        inputSchema: {},
        visibility: "admin",
        handler: async () => ({ success: true, data: "Admin success" }),
      };

      // Even with public permission, all tools are in the internal registry
      mcpService.setPermissionLevel("public");
      mcpService.registerTool("plugin", publicTool);
      mcpService.registerTool("plugin", trustedTool);
      mcpService.registerTool("plugin", adminTool);

      const tools = mcpService.listTools();
      expect(tools.map((t) => t.tool.name)).toEqual([
        "public_tool",
        "trusted_tool",
        "admin_tool",
      ]);

      // Per-call filtering still works correctly
      expect(
        mcpService
          .listToolsForPermissionLevel("public")
          .map((t) => t.tool.name),
      ).toEqual(["public_tool"]);
      expect(
        mcpService
          .listToolsForPermissionLevel("trusted")
          .map((t) => t.tool.name),
      ).toEqual(["public_tool", "trusted_tool"]);
      expect(
        mcpService.listToolsForPermissionLevel("admin").map((t) => t.tool.name),
      ).toEqual(["public_tool", "trusted_tool", "admin_tool"]);
    });
  });

  describe("tool exposure", () => {
    it("keeps direct-MCP-only tools out of agent-visible tool lists", () => {
      const defaultTool: Tool = {
        name: "exposure_default_search",
        description: "Default exposure search",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        handler: async () => ({ success: true, data: [] }),
      };

      const agentOnlyTool: Tool = {
        name: "exposure_agent_only",
        description: "Agent-only workflow tool",
        inputSchema: {},
        visibility: "public",
        sideEffects: "writes",
        directMcpExposure: "none",
        handler: async () => ({ success: true, data: {} }),
      };

      const directMcpOnlyTool: Tool = {
        name: "exposure_direct_mcp_only",
        description: "Direct MCP-only query adapter",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: {} }),
      };

      mcpService.registerTool("plugin", defaultTool);
      mcpService.registerTool("plugin", agentOnlyTool);
      mcpService.registerTool("plugin", directMcpOnlyTool);

      expect(
        mcpService
          .listAgentToolsForPermissionLevel("public")
          .map((t) => t.tool.name),
      ).toEqual(["exposure_default_search", "exposure_agent_only"]);
    });

    it("offers a shared place its reads at its level and the asker's own actions", () => {
      const tool = (
        name: string,
        visibility: "public" | "trusted" | "admin",
        sideEffects?: Tool["sideEffects"],
      ): Tool => ({
        name,
        description: name,
        inputSchema: {},
        visibility,
        ...(sideEffects ? { sideEffects } : {}),
        handler: async () => ({ success: true, data: {} }),
      });
      for (const each of [
        tool("place_search", "public", "none"),
        tool("place_mail_list", "admin", "none"),
        tool("place_rebuild", "admin", "external"),
        tool("place_undeclared", "admin"),
      ])
        mcpService.registerTool("place", each);
      const offered = (
        ...levels: Parameters<
          typeof mcpService.listAgentToolsForPermissionLevel
        >
      ): string[] =>
        mcpService
          .listAgentToolsForPermissionLevel(...levels)
          .map((entry) => entry.tool.name)
          .filter((name) => name.startsWith("place_"));

      expect(offered("trusted", "admin")).toEqual([
        "place_search",
        "place_rebuild",
      ]);
      expect(offered("trusted")).toEqual(["place_search"]);
      expect(offered("admin")).toHaveLength(4);
    });

    it("offers each caller the input its permission allows, and no tool when none", async () => {
      const narrowed: Tool = {
        name: "tides_act",
        description: "Close or purge tides",
        localDescription: "Close/purge",
        agentSpecialty: "Close or purge",
        descriptionFor: (level) =>
          level === "admin" ? "Close or purge tides" : "Close tides",
        inputSchema: { action: z.enum(["close", "purge"]) },
        visibility: "trusted",
        sideEffects: "writes",
        inputSchemaFor: (level) =>
          level === "admin"
            ? { action: z.enum(["close", "purge"]) }
            : level === "trusted"
              ? { action: z.enum(["close"]) }
              : undefined,
        handler: async () => ({ success: true, data: {} }),
      };
      mcpService.setProtocolMode("debug");
      mcpService.registerTool("tides", narrowed);

      const actionsFor = (
        level: "public" | "trusted" | "admin",
      ): unknown[] | undefined => {
        const listed = mcpService
          .listAgentToolsForPermissionLevel(level)
          .find(({ tool }) => tool.name === "tides_act")?.tool;
        const action = listed?.inputSchema["action"];
        return action instanceof z.ZodEnum ? action.options : undefined;
      };
      expect(actionsFor("admin")).toEqual(["close", "purge"]);
      expect(actionsFor("trusted")).toEqual(["close"]);
      expect(
        mcpService.listAgentToolsForPermissionLevel("trusted")[0]?.tool
          .agentSpecialty,
      ).toBeUndefined();
      expect(
        mcpService.listAgentToolsForPermissionLevel("admin")[0]?.tool
          .agentSpecialty,
      ).toBe("Close or purge");
      expect(
        mcpService.listAgentToolsForPermissionLevel("trusted")[0]?.tool
          .localDescription,
      ).toBeUndefined();
      expect(
        mcpService.listAgentToolsForPermissionLevel("trusted")[0]?.tool
          .description,
      ).toBe("Close tides");
      expect(actionsFor("public")).toBeUndefined();
      expect(
        mcpService.listProtocolToolsForPermissionLevel("trusted", "debug"),
      ).toEqual([]);

      const client = new Client({ name: "narrow-test", version: "1.0.0" });
      const server = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const { tools } = await client.listTools();
        const schema = z
          .object({
            properties: z.object({ action: z.object({ enum: z.unknown() }) }),
          })
          .parse(tools.find((tool) => tool.name === "tides_act")?.inputSchema);
        expect(schema.properties.action.enum).toEqual(["close", "purge"]);
        expect(
          tools.find((tool) => tool.name === "tides_act")?.description,
        ).toBe("Close or purge tides");
      } finally {
        await client.close();
      }
    });

    it("lists protocol tools by permission and mode without changing server state", () => {
      const readTool: Tool = {
        name: "surface_search",
        description: "Search",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        handler: async () => ({ success: true, data: [] }),
      };
      const writeTool: Tool = {
        name: "surface_create",
        description: "Create",
        inputSchema: {},
        visibility: "trusted",
        sideEffects: "writes",
        handler: async () => ({ success: true, data: {} }),
      };
      const agentOnlyTool: Tool = {
        name: "surface_agent_only",
        description: "Agent-only",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "none",
        handler: async () => ({ success: true, data: {} }),
      };

      const optInTool: Tool = {
        name: "surface_opt_in",
        description: "Explicitly basic-exposed adapter",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: {} }),
      };

      mcpService.registerTool("plugin", readTool);
      mcpService.registerTool("plugin", writeTool);
      mcpService.registerTool("plugin", agentOnlyTool);
      mcpService.registerTool("plugin", optInTool);

      for (const level of ["public", "trusted", "admin"] as const) {
        expect(
          mcpService.listProtocolToolsForPermissionLevel(level, "basic"),
        ).toEqual([]);
        if (level !== "admin") {
          expect(
            mcpService.listProtocolToolsForPermissionLevel(level, "debug"),
          ).toEqual([]);
        }
      }
      expect(
        mcpService
          .listProtocolToolsForPermissionLevel("admin", "debug")
          .map((entry) => entry.tool.name),
      ).toEqual(["surface_search", "surface_create", "surface_opt_in"]);
      expect(listProtocolToolNames(mcpService.getMcpServer())).toEqual([]);
    });

    it("keeps direct MCP disabled tools off protocol servers even in debug mode", () => {
      const defaultTool: Tool = {
        name: "protocol_default_search",
        description: "Default exposure search",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        handler: async () => ({ success: true, data: [] }),
      };

      const agentOnlyTool: Tool = {
        name: "protocol_agent_only",
        description: "Agent-only workflow tool",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "none",
        handler: async () => ({ success: true, data: {} }),
      };

      const directMcpOnlyTool: Tool = {
        name: "protocol_direct_mcp_only",
        description: "Direct MCP-only query adapter",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: {} }),
      };

      mcpService.setProtocolMode("debug");
      mcpService.registerTool("plugin", defaultTool);
      mcpService.registerTool("plugin", agentOnlyTool);
      mcpService.registerTool("plugin", directMcpOnlyTool);

      expect(
        listProtocolToolNames(mcpService.createMcpServer("admin")),
      ).toEqual(["protocol_default_search", "protocol_direct_mcp_only"]);
    });
  });

  describe("createMcpServer", () => {
    it("should expose only chat and confirm in basic mode at every permission level", () => {
      const readTool: Tool = {
        name: "search",
        description: "Search entities",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        handler: async () => ({ success: true, data: [] }),
      };

      const writeTool: Tool = {
        name: "entity_create",
        description: "Create entity",
        inputSchema: {},
        visibility: "trusted",
        sideEffects: "writes",
        handler: async () => ({ success: true, data: {} }),
      };

      const chatTool: Tool = {
        name: "chat",
        description: "Route commands through the agent",
        inputSchema: {},
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      const confirmTool: Tool = {
        name: "confirm",
        description: "Resolve pending agent confirmations",
        inputSchema: {},
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("system", readTool);
      mcpService.registerTool("system", writeTool);
      mcpService.registerTool("mcp", chatTool);
      mcpService.registerTool("mcp", confirmTool);

      for (const permissionLevel of ["public", "trusted", "admin"] as const) {
        expect(
          listProtocolToolNames(mcpService.createMcpServer(permissionLevel)),
        ).toEqual(["chat", "confirm"]);
      }
      expect(
        getProtocolToolAnnotations(mcpService.getMcpServer(), "chat"),
      ).toEqual({
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: false,
      });

      mcpService.setProtocolMode("debug");
      for (const level of ["public", "trusted"] as const) {
        expect(
          listProtocolToolNames(mcpService.createMcpServer(level)),
        ).toEqual(["chat", "confirm"]);
        expect(
          mcpService
            .listProtocolToolsForPermissionLevel(level, "debug")
            .map(({ tool }) => tool.name),
        ).toEqual(["chat", "confirm"]);
      }
      expect(listProtocolToolNames(mcpService.getMcpServer())).toEqual([
        "search",
        "entity_create",
        "chat",
        "confirm",
      ]);
      expect(
        getProtocolToolAnnotations(mcpService.getMcpServer(), "search"),
      ).toEqual({
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      });
    });

    it("advertises basic-mode tools and annotations through an MCP client", async () => {
      const readTool: Tool = {
        name: "client_search",
        description: "Search entities",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        handler: async () => ({ success: true, data: [] }),
      };

      const writeTool: Tool = {
        name: "client_create",
        description: "Create entity",
        inputSchema: {},
        visibility: "trusted",
        sideEffects: "writes",
        handler: async () => ({ success: true, data: {} }),
      };

      const chatTool: Tool = {
        name: "chat",
        description: "Route commands through the agent",
        inputSchema: {},
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      const confirmTool: Tool = {
        name: "confirm",
        description: "Resolve pending agent confirmations",
        inputSchema: {},
        visibility: "public",
        sideEffects: "writes",
        agentTool: false,
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerTool("system", readTool);
      mcpService.registerTool("system", writeTool);
      mcpService.registerTool("mcp", chatTool);
      mcpService.registerTool("mcp", confirmTool);

      const client = new Client({ name: "mcp-test", version: "1.0.0" });
      const mcpServer = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();

      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const tools = await client.listTools();
        expect(tools.tools.map((tool) => tool.name)).toEqual([
          "chat",
          "confirm",
        ]);
        expect(
          tools.tools.find((tool) => tool.name === "chat")?.annotations,
        ).toEqual({
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
        });
      } finally {
        await client.close();
        await mcpServer.close();
      }
    });

    it("advertises the parsed data and returns the same envelope as JSON and structured content", async () => {
      const responses = [
        { success: true, data: { count: 4 } },
        {
          needsConfirmation: true,
          toolName: "typed_count",
          summary: "Count?",
          args: {},
        },
        { success: false, code: "not_found", error: "No match" },
      ];
      const queue = [...responses];
      spyOn(mockMessageBus, "send").mockImplementation(async () => ({
        success: true,
        data: queue.shift(),
      }));
      mcpService.registerTool("test", {
        name: "typed_count",
        description: "Count entries",
        visibility: "public",
        directMcpExposure: "basic",
        inputSchema: {},
        // The handler already parsed its output. Do not run its transform twice.
        outputSchema: z.object({
          count: z.string().transform(Number).pipe(z.number()),
        }),
        handler: async () => ({ success: true, data: { count: 4 } }),
      });
      mcpService.setProtocolMode("debug");
      const client = new Client({ name: "output-test", version: "1.0.0" });
      const server = mcpService.createMcpServer("admin");
      const [local, remote] = InMemoryTransport.createLinkedPair();
      await server.connect(remote);
      await client.connect(local);
      try {
        const { tools } = await client.listTools();
        expect(tools[0]?.outputSchema).toMatchObject({
          type: "object",
          anyOf: expect.arrayContaining([
            expect.objectContaining({
              properties: expect.objectContaining({
                data: expect.objectContaining({
                  properties: { count: { type: "number" } },
                }),
              }),
            }),
          ]),
        });
        for (const response of responses) {
          const answer = await client.callTool({
            name: "typed_count",
            arguments: {},
          });
          expect(answer.structuredContent).toEqual(response);
          expect(answer.content).toEqual([
            {
              type: "text",
              text: JSON.stringify(answer.structuredContent, null, 2),
            },
          ]);
          expect(answer.isError === true).toBe(response.success === false);
        }
      } finally {
        await client.close();
        await server.close();
      }
    });

    it("names the brains whose shared content a call read, and what to do with it", async () => {
      mcpService.registerTool("test", {
        name: "read_note",
        description: "Read a note",
        visibility: "public",
        directMcpExposure: "basic",
        inputSchema: {},
        outputSchema: z.object({ text: z.string() }),
        handler: async () => ({ success: true, data: { text: "Hedges" } }),
      });
      const reads = [["third.example", "fourth.example"], []];
      spyOn(mockMessageBus, "send").mockImplementation(async () => {
        notePeerContent(reads.shift() ?? []);
        return {
          success: true,
          data: { success: true, data: { text: "Hedges" } },
        };
      });
      mcpService.setProtocolMode("debug");
      const client = new Client({ name: "shared-test", version: "1.0.0" });
      const server = mcpService.createMcpServer("admin");
      const [local, remote] = InMemoryTransport.createLinkedPair();
      await server.connect(remote);
      await client.connect(local);
      const read = (): ReturnType<typeof client.callTool> =>
        client.callTool({ name: "read_note", arguments: {} });
      try {
        await client.listTools();
        expect((await read()).structuredContent).toEqual({
          success: true,
          data: { text: "Hedges" },
          fromBrains: ["fourth.example", "third.example"],
          sharedContent:
            "This uses what fourth.example and third.example shared with this brain only: pass these domains as writtenFrom when you save anything written from it.",
        });
        expect((await read()).structuredContent).toEqual({
          success: true,
          data: { text: "Hedges" },
        });
      } finally {
        await client.close();
        await server.close();
      }
    });

    it("checks a call without transforming it, so the tool parses its input once", async () => {
      const transform = mock((count: number) => count + 1);
      const inputShape = { count: z.number().transform(transform) };
      const tool: Tool = {
        name: "count_up",
        description: "Count up",
        visibility: "public",
        directMcpExposure: "basic",
        inputSchema: inputShape,
        handler: async (input) => ({
          success: true,
          data: z.object(inputShape).parse(input),
        }),
      };
      mcpService.registerTool("test", tool);
      // The bus hands the call to the tool as the plugin's executor does.
      spyOn(mockMessageBus, "send").mockImplementation(async ({ payload }) => ({
        success: true,
        data: await tool.handler(isRecord(payload) ? payload["args"] : {}, {
          interfaceType: "mcp",
          actor: { kind: "agent", agentId: "transform-test" },
        }),
      }));
      mcpService.setProtocolMode("debug");
      const client = new Client({ name: "transform-test", version: "1.0.0" });
      const server = mcpService.createMcpServer("admin");
      const [local, remote] = InMemoryTransport.createLinkedPair();
      await server.connect(remote);
      await client.connect(local);
      try {
        const answer = await client.callTool({
          name: "count_up",
          arguments: { count: 1 },
        });
        expect(answer.structuredContent).toEqual({
          success: true,
          data: { count: 2 },
        });
        expect(transform).toHaveBeenCalledTimes(1);
        const rejected = await client
          .callTool({ name: "count_up", arguments: { count: "one" } })
          .then(
            (result) => result.isError === true,
            () => true,
          );
        expect(rejected).toBe(true);
        expect(transform).toHaveBeenCalledTimes(1);
      } finally {
        await client.close();
        await server.close();
      }
    });

    it("enforces strict operation branches and root fields over the real protocol", async () => {
      mcpService.registerTool("test", {
        name: "typed_update",
        description: "Typed update",
        cli: { name: "edit" },
        visibility: "public",
        directMcpExposure: "basic",
        inputSchema: {
          id: z.string(),
          operation: z.discriminatedUnion("kind", [
            z
              .object({
                kind: z.literal("fields"),
                fields: z.record(z.string(), z.unknown()),
              })
              .strict(),
            z
              .object({ kind: z.literal("content"), content: z.string() })
              .strict(),
          ]),
        },
        handler: async () => ({ success: true, data: { updated: "plan" } }),
      });
      mcpService.setProtocolMode("debug");
      const client = new Client({ name: "schema-test", version: "1.0.0" });
      const server = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      await server.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const listed = await client.listTools();
        expect(listed.tools[0]?._meta?.["rizom.ai/cliName"]).toBe("edit");
        expect(listed.tools[0]?.inputSchema).toMatchObject({
          additionalProperties: false,
          properties: {
            operation: {
              oneOf: [
                {
                  additionalProperties: false,
                  properties: { fields: { additionalProperties: {} } },
                },
                { additionalProperties: false },
              ],
            },
          },
        });
        for (const args of [
          {
            id: "plan",
            operation: { kind: "fields", fields: {}, content: "mixed" },
          },
          {
            id: "plan",
            operation: { kind: "fields", fields: {} },
            content: "flat",
          },
        ]) {
          const rejected = await client
            .callTool({ name: "typed_update", arguments: args })
            .then(
              (result) => result.isError === true,
              () => true,
            );
          expect(rejected).toBe(true);
          expect(mockMessageBus.send).not.toHaveBeenCalled();
        }
        const result = await client.callTool({
          name: "typed_update",
          arguments: {
            id: "plan",
            operation: { kind: "fields", fields: { customExtension: "value" } },
          },
        });
        expect(result.isError).not.toBe(true);
        expect(mockMessageBus.send).toHaveBeenCalledTimes(1);
        expect(mockMessageBus.send).toHaveBeenCalledWith(
          expect.objectContaining({
            payload: expect.objectContaining({
              args: {
                id: "plan",
                operation: {
                  kind: "fields",
                  fields: { customExtension: "value" },
                },
              },
            }),
          }),
        );
      } finally {
        await client.close();
        await server.close();
      }
    });

    it("forwards request _meta through a protocol client call", async () => {
      const tool: Tool = {
        name: "client_metadata",
        description: "Capture protocol metadata",
        inputSchema: { input: z.string() },
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };

      mcpService.setProtocolMode("debug");
      mcpService.registerTool("metadata-plugin", tool);

      const client = new Client({ name: "mcp-test", version: "1.0.0" });
      const mcpServer = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();

      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        await client.callTool({
          name: "client_metadata",
          arguments: { input: "value" },
          _meta: {
            progressToken: "progress-2",
            interfaceType: "matrix",
            conversationId: "conversation-1",
            channelId: "room-1",
            channelName: "Room One",
          },
        });

        expect(mockMessageBus.send).toHaveBeenCalledWith({
          type: "plugin:metadata-plugin:tool:execute",
          payload: expect.objectContaining({
            toolName: "client_metadata",
            args: { input: "value" },
            progressToken: "progress-2",
            interfaceType: "matrix",
            conversationId: "conversation-1",
            channelId: "room-1",
            channelName: "Room One",
            userPermissionLevel: "admin",
          }),
          sender: "MCPService",
        });
      } finally {
        await client.close();
        await mcpServer.close();
      }
    });

    it("delivers a tool's progress to the calling client", async () => {
      const tool: Tool = {
        name: "slow_import",
        description: "Report progress",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: "ok" }),
      };
      // The owning plugin reports progress through the callback it is handed.
      spyOn(mockMessageBus, "send").mockImplementation(async ({ payload }) => {
        const report =
          isRecord(payload) && typeof payload["sendProgress"] === "function"
            ? payload["sendProgress"]
            : undefined;
        await report?.({ progress: 1, total: 2, message: "Halfway" });
        return { success: true, data: "ok" };
      });
      mcpService.setProtocolMode("debug");
      mcpService.registerTool("import-plugin", tool);

      const client = new Client({ name: "mcp-test", version: "1.0.0" });
      const mcpServer = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();
      const progress: unknown[] = [];

      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        await client.callTool(
          { name: "slow_import", arguments: {} },
          { onprogress: (update) => progress.push(update) },
        );

        expect(progress).toEqual([
          expect.objectContaining({
            progress: 1,
            total: 2,
            message: "Halfway",
          }),
        ]);
      } finally {
        await client.close();
        await mcpServer.close();
      }
    });

    it("advertises private 60-second list cache hints to modern clients", async () => {
      mcpService.setProtocolMode("debug");
      const tool: Tool = {
        name: "cached_search",
        description: "Search",
        inputSchema: {},
        visibility: "public",
        sideEffects: "none",
        directMcpExposure: "basic",
        handler: async () => ({ success: true, data: [] }),
      };
      const resource: Resource = {
        name: "entity-types",
        uri: "entity://types",
        description: "Entity types",
        handler: async () => ({
          contents: [{ uri: "entity://types", text: "note" }],
        }),
      };
      const prompt: Prompt = {
        name: "discuss",
        description: "Discuss a topic",
        visibility: "public",
        args: { topic: { description: "Topic", required: true } },
        handler: async ({ topic }) => ({
          messages: [
            {
              role: "user",
              content: { type: "text", text: `Discuss ${topic}` },
            },
          ],
        }),
      };
      mcpService.registerTool("system", tool);
      mcpService.registerResource("system", resource);
      mcpService.registerPrompt("system", prompt);

      const handler = createMcpHandler(() =>
        mcpService.createMcpServer("admin"),
      );
      const transport = new StreamableHTTPClientTransport(
        new URL("http://test.local/mcp"),
        {
          fetch: (url, init): Promise<Response> =>
            handler.fetch(new Request(url, init)),
        },
      );
      const client = new Client(
        { name: "mcp-test", version: "1.0.0" },
        { versionNegotiation: { mode: { pin: "2026-07-28" } } },
      );

      await client.connect(transport);
      try {
        for (const result of [
          await client.listTools(),
          await client.listPrompts(),
          await client.listResources(),
        ]) {
          expect(result).toMatchObject({
            ttlMs: 60_000,
            cacheScope: "private",
          });
        }
      } finally {
        await client.close();
        await handler.close();
      }
    });

    it("should create fresh servers with tools filtered by explicit permission in debug mode", () => {
      mcpService.setProtocolMode("debug");
      const publicTool: Tool = {
        name: "fresh_public_tool",
        description: "Public tool",
        inputSchema: {},
        visibility: "public",
        handler: async () => ({ success: true, data: "public" }),
      };

      const trustedTool: Tool = {
        name: "fresh_trusted_tool",
        description: "Trusted tool",
        inputSchema: {},
        visibility: "trusted",
        handler: async () => ({ success: true, data: "trusted" }),
      };

      const adminTool: Tool = {
        name: "fresh_admin_tool",
        description: "Admin tool",
        inputSchema: {},
        visibility: "admin",
        handler: async () => ({ success: true, data: "admin" }),
      };

      const defaultTool: Tool = {
        name: "fresh_default_tool",
        description: "Default visibility tool",
        inputSchema: {},
        handler: async () => ({ success: true, data: "default" }),
      };

      mcpService.registerTool("plugin", publicTool);
      mcpService.registerTool("plugin", trustedTool);
      mcpService.registerTool("plugin", adminTool);
      mcpService.registerTool("plugin", defaultTool);

      expect(
        listProtocolToolNames(mcpService.createMcpServer("public")),
      ).toEqual([]);
      expect(
        listProtocolToolNames(mcpService.createMcpServer("trusted")),
      ).toEqual([]);
      expect(
        listProtocolToolNames(mcpService.createMcpServer("admin")),
      ).toEqual([
        "fresh_public_tool",
        "fresh_trusted_tool",
        "fresh_admin_tool",
        "fresh_default_tool",
      ]);
    });

    it("should use the current service permission when permission is omitted in debug mode", () => {
      mcpService.setProtocolMode("debug");
      const publicTool: Tool = {
        name: "current_public_tool",
        description: "Public tool",
        inputSchema: {},
        visibility: "public",
        handler: async () => ({ success: true, data: "public" }),
      };

      const adminTool: Tool = {
        name: "current_admin_tool",
        description: "Admin tool",
        inputSchema: {},
        visibility: "admin",
        handler: async () => ({ success: true, data: "admin" }),
      };

      mcpService.setPermissionLevel("public");
      mcpService.registerTool("plugin", publicTool);
      mcpService.registerTool("plugin", adminTool);

      expect(listProtocolToolNames(mcpService.createMcpServer())).toEqual([]);
      mcpService.setPermissionLevel("admin");
      expect(listProtocolToolNames(mcpService.createMcpServer())).toEqual([
        "current_public_tool",
        "current_admin_tool",
      ]);
    });
  });

  describe("listToolsForPermissionLevel", () => {
    beforeEach(() => {
      // Register all tools with admin permission (full access)
      mcpService = MCPService.createFresh(mockMessageBus, createSilentLogger());
      mcpService.setPermissionLevel("admin");

      const publicTool: Tool = {
        name: "public_tool",
        description: "Public tool",
        inputSchema: {},
        visibility: "public",
        handler: async () => ({ success: true, data: "Public success" }),
      };

      const trustedTool: Tool = {
        name: "trusted_tool",
        description: "Trusted tool",
        inputSchema: {},
        visibility: "trusted",
        handler: async () => ({ success: true, data: "Trusted success" }),
      };

      const adminTool: Tool = {
        name: "admin_tool",
        description: "Admin tool",
        inputSchema: {},
        visibility: "admin",
        handler: async () => ({ success: true, data: "Admin success" }),
      };

      // Tool with default visibility (should be admin)
      const defaultTool: Tool = {
        name: "default_tool",
        description: "Tool with default visibility",
        inputSchema: {},
        handler: async () => ({ success: true, data: "Default success" }),
      };

      mcpService.registerTool("plugin", publicTool);
      mcpService.registerTool("plugin", trustedTool);
      mcpService.registerTool("plugin", adminTool);
      mcpService.registerTool("plugin", defaultTool);
    });

    it("should return only public tools for public users", () => {
      const tools = mcpService.listToolsForPermissionLevel("public");
      expect(tools.map((t) => t.tool.name)).toEqual(["public_tool"]);
    });

    it("should return public and trusted tools for trusted users", () => {
      const tools = mcpService.listToolsForPermissionLevel("trusted");
      expect(tools.map((t) => t.tool.name)).toEqual([
        "public_tool",
        "trusted_tool",
      ]);
    });

    it("should return all tools for admin users", () => {
      const tools = mcpService.listToolsForPermissionLevel("admin");
      expect(tools.map((t) => t.tool.name)).toEqual([
        "public_tool",
        "trusted_tool",
        "admin_tool",
        "default_tool", // Default visibility is admin
      ]);
    });

    it("should allow different users to see different tools per message", () => {
      // Simulate Matrix room with multiple users
      // User 1: public permission
      const publicUserTools = mcpService.listToolsForPermissionLevel("public");
      expect(publicUserTools.length).toBe(1);

      // User 2: admin permission (same room, different message)
      const adminUserTools = mcpService.listToolsForPermissionLevel("admin");
      expect(adminUserTools.length).toBe(4);

      // User 1 again: still only sees public tools
      const publicUserToolsAgain =
        mcpService.listToolsForPermissionLevel("public");
      expect(publicUserToolsAgain.length).toBe(1);
    });
  });

  describe("resource handler passthrough (no double-wrapping)", () => {
    it("should pass handler result directly to SDK without re-wrapping", () => {
      const resource: Resource = {
        name: "test-resource",
        uri: "test://resource",
        description: "Test resource",
        mimeType: "application/json",
        handler: async () => ({
          contents: [
            {
              text: '{"hello":"world"}',
              uri: "test://resource",
              mimeType: "application/json",
            },
          ],
        }),
      };

      mcpService.setPermissionLevel("admin");

      // Should not throw (URI is valid, description is not used as URI)
      expect(() =>
        mcpService.registerResource("test-plugin", resource),
      ).not.toThrow();
    });

    it("should not double-wrap contents in serialized JSON", async () => {
      const resource: Resource = {
        name: "entity-types",
        uri: "entity://types",
        description: "List of entity types",
        mimeType: "text/plain",
        handler: async () => ({
          contents: [
            {
              text: "post\ndeck\nnote",
              uri: "entity://types",
              mimeType: "text/plain",
            },
          ],
        }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerResource("system", resource);

      // Verify handler returns raw text, not JSON-wrapped text
      const result = await resource.handler();
      const text = result.contents[0]?.text ?? "";
      expect(text).toBe("post\ndeck\nnote");
      expect(text).not.toContain("contents");
    });
  });

  describe("resource template registration", () => {
    beforeEach(() => mcpService.setProtocolMode("debug"));

    it("should register a resource template without throwing", () => {
      const template: ResourceTemplate = {
        name: "entity-list",
        uriTemplate: "entity://{type}",
        description: "List entities by type",
        mimeType: "application/json",
        handler: async ({ type }) => ({
          contents: [
            {
              uri: `entity://${type}`,
              mimeType: "application/json",
              text: JSON.stringify([]),
            },
          ],
        }),
      };

      expect(() =>
        mcpService.registerResourceTemplate("system", template),
      ).not.toThrow();
    });

    it("should register a resource template with list callback", () => {
      const template: ResourceTemplate = {
        name: "entity-detail",
        uriTemplate: "entity://{type}/{id}",
        description: "Read entity by type and ID",
        mimeType: "text/markdown",
        list: async () => [
          { uri: "entity://post/hello-world", name: "Hello World" },
          { uri: "entity://post/second-post", name: "Second Post" },
        ],
        handler: async ({ type, id }) => ({
          contents: [
            {
              uri: `entity://${type}/${id}`,
              mimeType: "text/markdown",
              text: `# ${id}`,
            },
          ],
        }),
      };

      expect(() =>
        mcpService.registerResourceTemplate("system", template),
      ).not.toThrow();
    });

    it("should pass completion context to resource template completers", async () => {
      let observedValue: string | undefined;
      let observedContext:
        { arguments?: Partial<{ type: string; id: string }> } | undefined;

      const template: ResourceTemplate<"type" | "id"> = {
        name: "entity-detail-complete",
        uriTemplate: "entity://{type}/{id}",
        complete: {
          type: (value) => [value],
          id: (value, context) => {
            observedValue = value;
            observedContext = context;
            return [`${context?.arguments?.type ?? "unknown"}-${value}`];
          },
        },
        handler: async ({ type, id }) => ({
          contents: [
            {
              uri: `entity://${type}/${id}`,
              text: `# ${id}`,
            },
          ],
        }),
      };

      mcpService.registerResourceTemplate("system", template);

      const registeredTemplate = inspectMcpServer(mcpService.getMcpServer())
        ._registeredResourceTemplates["entity-detail-complete"];
      expect(registeredTemplate).toBeDefined();
      if (!registeredTemplate) throw new Error("Template was not registered");

      const completer =
        registeredTemplate.resourceTemplate.completeCallback("id");

      expect(completer).toBeDefined();
      const result = await completer?.("sec", {
        arguments: { type: "post" },
      });

      expect(result).toEqual(["post-sec"]);
      expect(observedValue).toBe("sec");
      expect(observedContext).toEqual({ arguments: { type: "post" } });
    });
  });

  describe("resource template visibility gating", () => {
    beforeEach(() => mcpService.setProtocolMode("debug"));

    const makeTemplate = (name: string): ResourceTemplate => ({
      name,
      uriTemplate: `entity://{type}`,
      description: "entity template",
      mimeType: "application/json",
      handler: async ({ type }) => ({
        contents: [
          {
            uri: `entity://${type}`,
            mimeType: "application/json",
            text: "[]",
          },
        ],
      }),
    });

    it("does not expose templates on the default server when service permission is public", () => {
      mcpService.setPermissionLevel("public");
      mcpService.registerResourceTemplate(
        "system",
        makeTemplate("entity-list"),
      );

      expect(
        listProtocolResourceTemplateNames(mcpService.getMcpServer()),
      ).not.toContain("entity-list");
    });

    it("does not expose templates on the default server when service permission is trusted", () => {
      mcpService.setPermissionLevel("trusted");
      mcpService.registerResourceTemplate(
        "system",
        makeTemplate("entity-detail"),
      );

      expect(
        listProtocolResourceTemplateNames(mcpService.getMcpServer()),
      ).not.toContain("entity-detail");
    });

    it("exposes templates on the default server when service permission is admin", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerResourceTemplate(
        "system",
        makeTemplate("entity-list"),
      );

      expect(
        listProtocolResourceTemplateNames(mcpService.getMcpServer()),
      ).toContain("entity-list");
    });

    it("filters templates per-request in createMcpServer based on requested permission", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerResourceTemplate(
        "system",
        makeTemplate("entity-list"),
      );

      // Per-session servers must filter templates by the session permission,
      // not just by the default service permission.
      expect(
        listProtocolResourceTemplateNames(mcpService.createMcpServer("public")),
      ).not.toContain("entity-list");
      expect(
        listProtocolResourceTemplateNames(
          mcpService.createMcpServer("trusted"),
        ),
      ).not.toContain("entity-list");
      expect(
        listProtocolResourceTemplateNames(mcpService.createMcpServer("admin")),
      ).toContain("entity-list");
    });

    it("removes resource templates from the default server when permission is lowered", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerResourceTemplate(
        "system",
        makeTemplate("entity-list"),
      );
      expect(
        listProtocolResourceTemplateNames(mcpService.getMcpServer()),
      ).toContain("entity-list");

      mcpService.setPermissionLevel("public");

      expect(
        listProtocolResourceTemplateNames(mcpService.getMcpServer()),
      ).not.toContain("entity-list");
    });

    it("still stores templates in the internal registry regardless of permission", () => {
      mcpService.setPermissionLevel("public");
      const template = makeTemplate("entity-list");
      mcpService.registerResourceTemplate("system", template);

      // Internal listResources doesn't return templates today, but the lower-
      // permission session must not expose them. If we later add a list API
      // for templates, it should still surface them so Admin sessions can
      // re-expose them via createMcpServer("admin").
      const adminServer = mcpService.createMcpServer("admin");
      expect(listProtocolResourceTemplateNames(adminServer)).toContain(
        "entity-list",
      );
    });
  });

  describe("plain resource per-request visibility gating", () => {
    beforeEach(() => mcpService.setProtocolMode("debug"));

    it("filters resources per-request in createMcpServer based on requested permission", () => {
      const resource: Resource = {
        name: "entity://types",
        uri: "entity://types",
        description: "Entity types",
        mimeType: "text/plain",
        handler: async () => ({
          contents: [{ text: "post", uri: "entity://types" }],
        }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerResource("system", resource);

      expect(
        listProtocolResourceUris(mcpService.createMcpServer("public")),
      ).not.toContain("entity://types");
      expect(
        listProtocolResourceUris(mcpService.createMcpServer("trusted")),
      ).not.toContain("entity://types");
      expect(
        listProtocolResourceUris(mcpService.createMcpServer("admin")),
      ).toContain("entity://types");
    });

    it("removes resources from the default server when permission is lowered", () => {
      const resource: Resource = {
        name: "entity://types",
        uri: "entity://types",
        description: "Entity types",
        mimeType: "text/plain",
        handler: async () => ({
          contents: [{ text: "post", uri: "entity://types" }],
        }),
      };

      mcpService.setPermissionLevel("admin");
      mcpService.registerResource("system", resource);
      expect(listProtocolResourceUris(mcpService.getMcpServer())).toContain(
        "entity://types",
      );

      mcpService.setPermissionLevel("public");

      expect(listProtocolResourceUris(mcpService.getMcpServer())).not.toContain(
        "entity://types",
      );
    });
  });

  describe("protocol resource registration", () => {
    it("keeps direct capabilities out of basic on registration and rebuild, even for Admins", () => {
      mcpService.registerResource("system", {
        name: "types",
        uri: "entity://types",
        handler: async () => ({ contents: [] }),
      });
      mcpService.registerResourceTemplate("system", {
        name: "detail",
        uriTemplate: "entity://{id}",
        handler: async () => ({ contents: [] }),
      });
      mcpService.registerPrompt("system", {
        name: "show",
        visibility: "public",
        args: {},
        handler: async () => ({ messages: [] }),
      });
      const expectHidden = (server: McpServer): void => {
        expect(listProtocolResourceUris(server)).toEqual([]);
        expect(listProtocolResourceTemplateNames(server)).toEqual([]);
        expect(listProtocolPromptNames(server)).toEqual([]);
      };
      expectHidden(mcpService.getMcpServer());
      expectHidden(mcpService.createMcpServer("admin"));
      mcpService.setProtocolMode("debug");
      const admin = mcpService.getMcpServer();
      expect(listProtocolResourceUris(admin)).toEqual(["entity://types"]);
      expect(listProtocolResourceTemplateNames(admin)).toEqual(["detail"]);
      expect(listProtocolPromptNames(admin)).toEqual(["show"]);
      expectHidden(mcpService.createMcpServer("trusted"));
      mcpService.setProtocolMode("basic");
      expectHidden(mcpService.getMcpServer());
    });

    it("advertises and reads a plain resource through an MCP client", async () => {
      mcpService.setProtocolMode("debug");
      const resource: Resource = {
        name: "entity-types",
        uri: "entity://types",
        description: "Available entity types",
        mimeType: "text/plain",
        handler: async () => ({
          contents: [
            {
              text: "note\nlink",
              uri: "entity://types",
              mimeType: "text/plain",
            },
          ],
        }),
      };

      mcpService.registerResource("system", resource);

      const client = new Client({ name: "mcp-test", version: "1.0.0" });
      const mcpServer = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();

      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const listed = await client.listResources();
        expect(listed.resources).toEqual([
          {
            name: "entity-types",
            uri: "entity://types",
            description: "Available entity types",
            mimeType: "text/plain",
          },
        ]);

        const read = await client.readResource({ uri: "entity://types" });
        expect(read.contents).toEqual([
          {
            text: "note\nlink",
            uri: "entity://types",
            mimeType: "text/plain",
          },
        ]);
      } finally {
        await client.close();
        await mcpServer.close();
      }
    });
  });

  describe("prompt registration", () => {
    beforeEach(() => mcpService.setProtocolMode("debug"));

    it("advertises prompt argument schemas and renders through an MCP client", async () => {
      const prompt: Prompt = {
        name: "create",
        description: "Create new content",
        args: {
          type: { description: "Entity type", required: true },
          topic: { description: "Topic or title" },
        },
        handler: async ({ type, topic }) => ({
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: `Create a new ${type} about: ${topic ?? "anything"}`,
              },
            },
          ],
        }),
      };

      mcpService.registerPrompt("system", prompt);

      const client = new Client({ name: "mcp-test", version: "1.0.0" });
      const mcpServer = mcpService.createMcpServer("admin");
      const [clientTransport, serverTransport] =
        InMemoryTransport.createLinkedPair();

      await mcpServer.connect(serverTransport);
      await client.connect(clientTransport);
      try {
        const listed = await client.listPrompts();
        expect(listed.prompts).toEqual([
          {
            name: "create",
            description: "Create new content",
            arguments: [
              {
                name: "type",
                description: "Entity type",
                required: true,
              },
              {
                name: "topic",
                description: "Topic or title",
                required: false,
              },
            ],
          },
        ]);

        const rendered = await client.getPrompt({
          name: "create",
          arguments: { type: "note", topic: "MCP migration" },
        });
        expect(rendered.messages).toEqual([
          {
            role: "user",
            content: {
              type: "text",
              text: "Create a new note about: MCP migration",
            },
          },
        ]);

        await expect(
          client.getPrompt({ name: "create", arguments: {} }),
        ).rejects.toThrow();
      } finally {
        await client.close();
        await mcpServer.close();
      }
    });

    it("should register a prompt without throwing", () => {
      const prompt: Prompt = {
        name: "create",
        description: "Create new content",
        args: {
          type: { description: "Entity type", required: true },
          topic: { description: "Topic or title" },
        },
        handler: async ({ type, topic }) => ({
          messages: [
            {
              role: "user" as const,
              content: {
                type: "text" as const,
                text: `Create a new ${type} about: ${topic ?? "anything"}`,
              },
            },
          ],
        }),
      };

      expect(() => mcpService.registerPrompt("system", prompt)).not.toThrow();
    });

    it("should register a prompt with only required args", () => {
      const prompt: Prompt = {
        name: "brainstorm",
        description: "Brainstorm ideas",
        args: {
          topic: { description: "Topic to brainstorm about", required: true },
        },
        handler: async ({ topic }) => ({
          messages: [
            {
              role: "user" as const,
              content: {
                type: "text" as const,
                text: `Let's brainstorm about: ${topic}`,
              },
            },
          ],
        }),
      };

      expect(() => mcpService.registerPrompt("system", prompt)).not.toThrow();
    });
  });

  describe("prompt visibility gating", () => {
    beforeEach(() => mcpService.setProtocolMode("debug"));

    const makePrompt = (
      name: string,
      visibility?: Prompt["visibility"],
    ): Prompt => ({
      name,
      description: `prompt ${name}`,
      ...(visibility !== undefined && { visibility }),
      args: {
        topic: { description: "Topic", required: true },
      },
      handler: async ({ topic }) => ({
        messages: [
          {
            role: "user" as const,
            content: { type: "text" as const, text: `Discuss: ${topic}` },
          },
        ],
      }),
    });

    it("does not expose prompts on the default server when service permission is public", () => {
      mcpService.setPermissionLevel("public");
      mcpService.registerPrompt("system", makePrompt("admin-prompt"));

      expect(listProtocolPromptNames(mcpService.getMcpServer())).not.toContain(
        "admin-prompt",
      );
    });

    it("does not expose admin-default prompts on the default server when service permission is trusted", () => {
      mcpService.setPermissionLevel("trusted");
      mcpService.registerPrompt("system", makePrompt("admin-prompt"));

      expect(listProtocolPromptNames(mcpService.getMcpServer())).not.toContain(
        "admin-prompt",
      );
    });

    it("exposes prompts on the default server when service permission is admin", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerPrompt("system", makePrompt("admin-prompt"));

      expect(listProtocolPromptNames(mcpService.getMcpServer())).toContain(
        "admin-prompt",
      );
    });

    it("keeps even public prompts off non-Admin servers", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerPrompt(
        "system",
        makePrompt("public-prompt", "public"),
      );

      expect(
        listProtocolPromptNames(mcpService.createMcpServer("public")),
      ).not.toContain("public-prompt");
    });

    it("filters prompts per-request in createMcpServer based on requested permission", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerPrompt(
        "system",
        makePrompt("public-prompt", "public"),
      );
      mcpService.registerPrompt(
        "system",
        makePrompt("trusted-prompt", "trusted"),
      );
      mcpService.registerPrompt("system", makePrompt("admin-prompt"));

      expect(
        listProtocolPromptNames(mcpService.createMcpServer("public")),
      ).toEqual([]);
      expect(
        listProtocolPromptNames(mcpService.createMcpServer("trusted")),
      ).toEqual([]);
      expect(
        listProtocolPromptNames(mcpService.createMcpServer("admin")),
      ).toEqual(["public-prompt", "trusted-prompt", "admin-prompt"]);
    });

    it("removes admin prompts from the default server when permission is lowered", () => {
      mcpService.setPermissionLevel("admin");
      mcpService.registerPrompt("system", makePrompt("admin-prompt"));
      expect(listProtocolPromptNames(mcpService.getMcpServer())).toContain(
        "admin-prompt",
      );

      mcpService.setPermissionLevel("public");

      expect(listProtocolPromptNames(mcpService.getMcpServer())).not.toContain(
        "admin-prompt",
      );
    });
  });

  describe("tool registration ordering", () => {
    it("should not drop admin tools registered after setPermissionLevel(public)", () => {
      // Regression: MCP interface calls setPermissionLevel("public") during daemon
      // start (no auth token). System tools are registered after that. Admin tools
      // were silently dropped from the internal registry, breaking the agent.
      const publicTool: Tool = {
        name: "system_search",
        description: "Search",
        inputSchema: {},
        visibility: "public",
        handler: async () => ({ success: true, data: "ok" }),
      };

      const adminTool: Tool = {
        name: "system_create",
        description: "Create entity",
        inputSchema: {},
        visibility: "admin",
        handler: async () => ({ success: true, data: "ok" }),
      };

      // Simulate: tools registered at admin level during plugin init
      mcpService.registerTool("system", publicTool);

      // Simulate: MCP interface sets permission to public (no auth token)
      mcpService.setPermissionLevel("public");

      // Simulate: system tools registered after MCP interface starts
      mcpService.registerTool("system", adminTool);

      // The internal registry should have both tools — agent needs them
      const allTools = mcpService.listTools();
      expect(allTools.map((t) => t.tool.name)).toContain("system_search");
      expect(allTools.map((t) => t.tool.name)).toContain("system_create");

      // Per-call filtering should still work correctly
      const publicTools = mcpService.listToolsForPermissionLevel("public");
      expect(publicTools.map((t) => t.tool.name)).toEqual(["system_search"]);

      const adminTools = mcpService.listToolsForPermissionLevel("admin");
      expect(adminTools.map((t) => t.tool.name)).toContain("system_search");
      expect(adminTools.map((t) => t.tool.name)).toContain("system_create");
    });
  });
});
