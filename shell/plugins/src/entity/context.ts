import type { BasePluginContext, IPermissionsNamespace } from "../base/context";
import { createBasePluginContext } from "../base/context";
import type { IShell, PluginRegistrationContext } from "../interfaces";
import type { ContentGenerationConfig } from "../contracts/generation";
import type { AIGenerationSchema, IEntityAINamespace } from "./ai-types";
import type {
  ImageEditOptions,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "@brains/ai-service";
import type {
  IEntityService,
  IEntitiesNamespace,
} from "@brains/entity-service";
import {
  createEntitiesNamespace,
  createPromptsNamespace,
  createViewsNamespace,
} from "./namespaces";
import type { IPromptsNamespace, IViewsNamespace } from "./namespaces";
export type { IEntitiesNamespace };
export type { IPromptsNamespace };
export type { AIGenerationSchema, IEntityAINamespace } from "./ai-types";
// Part of the entity plugin surface, but owned by the AI service.
export type {
  AspectRatio,
  ImageGenerationOptions,
  ImageGenerationResult,
} from "@brains/ai-service";

export interface FrontmatterSchemaParser {
  parse(data: unknown): unknown;
}

export interface EntityPluginEntitiesNamespace extends Omit<
  IEntitiesNamespace,
  "getEffectiveFrontmatterSchema"
> {
  getEffectiveFrontmatterSchema(
    type: string,
  ): FrontmatterSchemaParser | undefined;
}

/**
 * Bind the AI namespace to a shell. Entity and service plugin contexts expose
 * the same surface, so they share this rather than each rebinding it.
 */
export function createAINamespace(shell: IShell): IEntityAINamespace {
  return {
    query: (prompt, context) => shell.query(prompt, context),
    generate: async <T>(
      config: ContentGenerationConfig,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<T> => {
      signal?.throwIfAborted();
      return schema.parse(await shell.generateContent(config, signal));
    },
    generateObject: async <T>(
      prompt: string,
      schema: AIGenerationSchema<T>,
      signal?: AbortSignal,
    ): Promise<{ object: T }> => {
      return shell.generateObject(prompt, schema, signal);
    },
    generateImage: async (
      prompt: string,
      options?: ImageGenerationOptions,
    ): Promise<ImageGenerationResult> => {
      return shell.generateImage(prompt, options);
    },
    canGenerateImages: (): boolean => {
      return shell.canGenerateImages();
    },
    editImage: (image, prompt, options?: ImageEditOptions) =>
      shell.editImage(image, prompt, options),
    canEditImages: (): boolean => shell.canEditImages(),
    describeImage: (image, instruction) =>
      shell.describeImage(image, instruction),
    canDescribeImages: (): boolean => shell.canDescribeImages(),
  };
}

/**
 * Context for entity plugins.
 *
 * Includes: entity registration, AI generation, prompt resolution, view
 * templates (read-only), messaging, jobs.
 * Excludes: template registration, MCP registration, transport.
 */
export interface EntityPluginContext extends BasePluginContext {
  readonly entityService: IEntityService;
  readonly entities: EntityPluginEntitiesNamespace;
  readonly ai: IEntityAINamespace;
  readonly prompts: IPromptsNamespace;
  readonly views: IViewsNamespace;
  readonly permissions: IPermissionsNamespace;
}

/**
 * Create an EntityPluginContext from the shell.
 */
export function createEntityPluginContext(
  shell: IShell,
  pluginId: string,
  registrationContext?: PluginRegistrationContext,
): EntityPluginContext {
  const baseContext = createBasePluginContext(
    shell,
    pluginId,
    registrationContext,
  );
  const entityService = shell.getEntityService();

  return {
    ...baseContext,

    entityService,

    entities: createEntitiesNamespace(shell),

    ai: createAINamespace(shell),

    prompts: createPromptsNamespace(entityService),

    views: createViewsNamespace(shell),

    permissions: baseContext.permissions,
  };
}
