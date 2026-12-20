import type { Prompt, Resource } from "@brains/mcp-service";
import type { IShell } from "../interfaces";
import type {
  ServicePromptDefinition,
  ServiceResourceDefinition,
  ServiceSchema,
} from "./service-definition-contract";

/** The MCP prompts and resources a service package serves. */

function promptInput(value: string | undefined): unknown {
  if (value === undefined) return {};
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

export function registerServicePrompts(
  shell: IShell,
  pluginId: string,
  publicId: string,
  prompts: Readonly<Record<string, ServicePromptDefinition<ServiceSchema>>>,
): void {
  for (const [name, definition] of Object.entries(prompts)) {
    const prompt: Prompt = {
      name: `${publicId}_${name}`,
      ...(definition.description
        ? { description: definition.description }
        : {}),
      args: {
        input: {
          description: "JSON input",
          required: true,
        },
      },
      handler: async (args) => {
        const input = definition.input.parse(promptInput(args["input"]));
        return {
          messages: [
            {
              role: "user",
              content: {
                type: "text",
                text: definition.render({ input }),
              },
            },
          ],
        };
      },
    };
    shell.registerPrompt(pluginId, prompt);
  }
}

export function runtimeServiceResource(
  name: string,
  definition: ServiceResourceDefinition,
): Resource {
  return {
    uri: definition.uri,
    name,
    ...(definition.description ? { description: definition.description } : {}),
    mimeType: definition.mimeType ?? "text/plain",
    handler: async () => ({
      contents: [
        {
          uri: definition.uri,
          mimeType: definition.mimeType ?? "text/plain",
          text: await definition.read(),
        },
      ],
    }),
  };
}
