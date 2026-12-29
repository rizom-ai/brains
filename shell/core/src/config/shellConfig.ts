import {
  DEFAULT_EMBEDDING_MODEL,
  findEmbeddingProfile,
  hasUnsupportedPrefix,
  isSupportedTextModel,
  providerKeysSchema,
  selectImageProvider,
  selectTextProvider,
  unsupportedEmbeddingModelMessage,
  unsupportedProviderMessage,
} from "@brains/ai-service";
import { modelPolicySchema } from "@brains/contracts/owner-models";
import { reasoningEffortSchema } from "@brains/contracts";
import { dbConfigSchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  entityDisplaySchema,
  guestLinkReplacementsSchema,
} from "@brains/site-composition";
import { jobSlotsSchema } from "./job-slots";
import { parseSettings } from "./parse-settings";
import { definedFields } from "@brains/utils/strip-undefined";
import type {
  Plugin,
  IEvalHandlerRegistry,
  EntityDisplayEntry,
} from "@brains/plugins";
import { pluginMetadataSchema } from "@brains/plugins";
import type { PermissionConfig } from "@brains/templates";
import type { BrainCharacter, AnchorProfile } from "@brains/identity-service";
import {
  createStandardConfig,
  createStandardPaths,
  type StandardConfig,
  type StandardPaths,
} from "./standardConfig";
import { httpHostConfigSchema, type HttpHostConfigInput } from "./http-config";

export type { StandardConfig } from "./standardConfig";

export const STANDARD_PATHS: StandardPaths = createStandardPaths();

const entityDisplayEntrySchema: z.ZodObject<
  {
    label: z.ZodString;
    pluralName: z.ZodOptional<z.ZodString>;
    layout: z.ZodOptional<z.ZodString>;
    paginate: z.ZodOptional<z.ZodBoolean>;
    pageSize: z.ZodOptional<z.ZodNumber>;
    citationPages: (typeof entityDisplaySchema)["shape"]["citationPages"];
    navigation: (typeof entityDisplaySchema)["shape"]["navigation"];
  },
  z.core.$loose
> = z.looseObject({
  label: z.string().min(1),
  pluralName: z.string().optional(),
  layout: z.string().optional(),
  paginate: z.boolean().optional(),
  pageSize: z.number().optional(),
  citationPages: entityDisplaySchema.shape.citationPages,
  // The site's own navigation shape, so what a site sets (its menu label
  // included) reaches the route generator whole.
  navigation: entityDisplaySchema.shape.navigation,
});

export function getStandardConfig(): StandardConfig {
  return createStandardConfig(STANDARD_PATHS);
}

export { logLevelSchema } from "./log-level";
import { logLevelSchema } from "./log-level";

export { reasoningEffortSchema };

export const shellConfigSchema: z.ZodObject<{
  name: z.ZodDefault<z.ZodString>;
  version: z.ZodDefault<z.ZodString>;
  database: typeof dbConfigSchema;
  jobQueueDatabase: typeof dbConfigSchema;
  jobQueue: z.ZodPrefault<
    z.ZodObject<{
      workerConcurrency: z.ZodDefault<z.ZodNumber>;
      slots: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    }>
  >;
  conversationDatabase: typeof dbConfigSchema;
  runtimeStateDatabase: typeof dbConfigSchema;
  ownerModels: z.ZodOptional<typeof modelPolicySchema>;
  embeddingDatabase: typeof dbConfigSchema;
  ai: z.ZodObject<{
    providerKeys: z.ZodDefault<typeof providerKeysSchema>;
    model: z.ZodString;
    embeddingModel: z.ZodDefault<z.ZodString>;
    modelRuntimeUrl: z.ZodOptional<z.ZodString>;
    prepareAnchorChat: z.ZodOptional<z.ZodBoolean>;
    answerModel: z.ZodOptional<z.ZodString>;
    visionModel: z.ZodOptional<z.ZodString>;
    imageModel: z.ZodOptional<z.ZodString>;
    temperature: z.ZodDefault<z.ZodNumber>;
    webSearch: z.ZodDefault<z.ZodBoolean>;
    reasoningEffort: z.ZodOptional<typeof reasoningEffortSchema>;
  }>;
  embedding: z.ZodObject<{ enabled: z.ZodDefault<z.ZodBoolean> }>;
  logging: z.ZodPrefault<
    z.ZodObject<{
      level: z.ZodDefault<typeof logLevelSchema>;
      format: z.ZodDefault<z.ZodEnum<{ text: "text"; json: "json" }>>;
      file: z.ZodOptional<z.ZodString>;
      context: z.ZodDefault<z.ZodString>;
    }>
  >;
  features: z.ZodDefault<z.ZodObject<Record<never, never>>>;
  plugins: z.ZodDefault<z.ZodArray<typeof pluginMetadataSchema>>;
  dataDir: z.ZodDefault<z.ZodString>;
  encryptionKey: z.ZodOptional<z.ZodString>;
  gitBrokerSocket: z.ZodOptional<z.ZodString>;
  gitBrokerCheckout: z.ZodOptional<z.ZodString>;
  spaces: z.ZodDefault<z.ZodArray<z.ZodString>>;
  siteBaseUrl: z.ZodOptional<z.ZodString>;
  guestLinkReplacements: typeof guestLinkReplacementsSchema;
  localSiteUrl: z.ZodOptional<z.ZodString>;
  preferLocalUrls: z.ZodDefault<z.ZodBoolean>;
  production: z.ZodDefault<z.ZodBoolean>;
  themeCSS: z.ZodDefault<z.ZodString>;
  entityDisplay: z.ZodOptional<
    z.ZodRecord<z.ZodString, typeof entityDisplayEntrySchema>
  >;
  profileKind: z.ZodOptional<z.ZodString>;
  http: z.ZodPrefault<typeof httpHostConfigSchema>;
}> = z.object({
  name: z.string().default("brain-app"),
  version: z.string().default("1.0.0"),

  database: dbConfigSchema,
  jobQueueDatabase: dbConfigSchema,
  jobQueue: z
    .object({
      /** The shared slots: how many jobs run at once, of every type without
       * slots of its own. */
      workerConcurrency: z.number().int().min(1).max(32).default(4),
      /** Job types that run in slots of their own, beside the shared ones,
       * and how many: over a type's declared slots. */
      slots: jobSlotsSchema.default({}),
    })
    .prefault({}),
  conversationDatabase: dbConfigSchema,
  runtimeStateDatabase: dbConfigSchema,
  ownerModels: modelPolicySchema.optional(),
  embeddingDatabase: dbConfigSchema,

  ai: z
    .object({
      /** Each provider's key; empty when none is configured yet. */
      providerKeys: providerKeysSchema.default({}),
      model: z.string().refine(isSupportedTextModel, {
        error: (issue) => unsupportedProviderMessage(String(issue.input)),
      }),
      /** `provider:model`; changing it rebuilds the semantic index. */
      embeddingModel: z
        .string()
        .refine((model) => findEmbeddingProfile(model) !== undefined, {
          error: (issue) =>
            unsupportedEmbeddingModelMessage(String(issue.input)),
        })
        .default(DEFAULT_EMBEDDING_MODEL),
      /** The model runtime serving `local:` models (brain.yaml `modelRuntime.url`). */
      modelRuntimeUrl: z.string().url().optional(),
      prepareAnchorChat: z.boolean().optional(),
      /** A `local:` model that answers tool results in place of `model`. */
      answerModel: z.string().optional(),
      /** A `local:` model that describes images for a model reading only text. */
      visionModel: z.string().optional(),
      /** The image model, `provider:model`; `local:` runs on the model runtime. */
      imageModel: z.string().optional(),
      temperature: z.number().min(0).max(2).default(0.7),
      webSearch: z.boolean().default(true),
      reasoningEffort: reasoningEffortSchema.optional(),
    })
    .superRefine((ai, context) => {
      if (ai.answerModel && selectTextProvider(ai.answerModel) !== "local") {
        context.addIssue({
          code: "custom",
          path: ["answerModel"],
          message: `answerModel must be a local: model, not ${ai.answerModel}`,
        });
      }
      if (ai.visionModel && selectTextProvider(ai.visionModel) !== "local") {
        context.addIssue({
          code: "custom",
          path: ["visionModel"],
          message: `visionModel must be a local: model, not ${ai.visionModel}`,
        });
      }
      if (ai.modelRuntimeUrl) return;
      const textModels = Object.entries({
        model: ai.model,
        answerModel: ai.answerModel,
        visionModel: ai.visionModel,
      }).flatMap(([role, model]) =>
        model && selectTextProvider(model) === "local" ? [{ role, model }] : [],
      );
      // "mistral:large" reads as a runtime's tag or as a provider that is not
      // supported; with no runtime set, it is the second.
      const unsupported = textModels.filter(({ model }) =>
        hasUnsupportedPrefix(model),
      );
      for (const { role, model } of unsupported) {
        context.addIssue({
          code: "custom",
          path: [role],
          message: unsupportedProviderMessage(model),
        });
      }
      const localModels = [
        ...textModels
          .filter((entry) => !unsupported.includes(entry))
          .map(({ model }) => model),
        ...(ai.imageModel &&
        selectImageProvider(ai.imageModel).provider === "local"
          ? [ai.imageModel]
          : []),
        ...(findEmbeddingProfile(ai.embeddingModel)?.provider === "local"
          ? [ai.embeddingModel]
          : []),
      ];
      for (const model of localModels) {
        context.addIssue({
          code: "custom",
          path: ["modelRuntimeUrl"],
          message: `required by ${model}`,
        });
      }
    }),

  embedding: z.object({
    enabled: z.boolean().default(true),
  }),

  logging: z
    .object({
      level: logLevelSchema.default("info"),
      format: z.enum(["text", "json"]).default("text"),
      file: z.string().optional(),
      context: z.string().default("shell"),
    })
    .prefault({ level: "info", context: "shell" }),

  features: z.object({}).default({}),
  plugins: z.array(pluginMetadataSchema).default([]),
  dataDir: z.string().default("./brain-data"),
  /**
   * The deployment's `BRAIN_ENCRYPTION_KEY`: the shell derives a key from
   * it for each purpose that seals the secrets the brain stores.
   */
  encryptionKey: z.string().min(32).optional(),
  /**
   * Where the Git checkout owner listens, when this Brain has one.
   * Assigned by the supervisor and resolved by the app layer; absent from
   * `brain.yaml`, because it is a runtime endpoint rather than a choice.
   */
  gitBrokerSocket: z.string().min(1).optional(),
  /** Absolute checkout path assigned with the broker socket. */
  gitBrokerCheckout: z.string().min(1).optional(),
  spaces: z.array(z.string()).default([]),
  siteBaseUrl: z.string().optional(),
  guestLinkReplacements: guestLinkReplacementsSchema,
  localSiteUrl: z.string().optional(),
  preferLocalUrls: z.boolean().default(false),
  /** Whether the runtime environment is production, read by the app layer. */
  production: z.boolean().default(false),
  themeCSS: z.string().default(""),
  entityDisplay: z.record(z.string(), entityDisplayEntrySchema).optional(),
  profileKind: z.string().trim().min(1).optional(),
  /** The runtime's HTTP listener, resolved by the app layer. */
  http: httpHostConfigSchema.prefault({}),
});

export type ShellConfigSchemaOutput = z.output<typeof shellConfigSchema>;

export type ShellConfig = Omit<
  ShellConfigSchemaOutput,
  "entityDisplay" | "plugins"
> & {
  plugins: Plugin[];
  permissions: PermissionConfig;
  identity?: BrainCharacter;
  profile?: AnchorProfile;
  agentInstructions?: string[];
  evalHandlerRegistry?: IEvalHandlerRegistry;
  /** A key delegated to a non-image role must not activate the implicit image model. */
  disableDefaultImageModel?: boolean;
  entityDisplay?: Record<string, EntityDisplayEntry>;
};

export type ShellConfigInput = Partial<
  Omit<
    ShellConfig,
    "ai" | "logging" | "database" | "embedding" | "jobQueue" | "http"
  > & {
    ai?: Partial<ShellConfig["ai"]>;
    logging?: Partial<ShellConfig["logging"]>;
    database?: Partial<ShellConfig["database"]>;
    embedding?: Partial<ShellConfig["embedding"]>;
    jobQueue?: Partial<ShellConfig["jobQueue"]>;
    http?: HttpHostConfigInput;
  }
>;

/**
 * Resolve a shell configuration: the schema owns every default, the standard
 * config owns the database locations, and the runtime objects that are not
 * data (plugin instances, permissions, identity) pass through untouched.
 */
export function createShellConfig(
  overrides: ShellConfigInput = {},
): ShellConfig {
  const {
    plugins = [],
    permissions = {},
    identity,
    profile,
    agentInstructions,
    evalHandlerRegistry,
    ai,
    logging,
    embedding,
    jobQueue,
    ...fields
  } = overrides;

  const { entityDisplay, ...validated } = parseSettings(shellConfigSchema, {
    ...getStandardConfig(),
    ...definedFields(fields),
    ai: definedFields({ ...ai }),
    logging: definedFields({ ...logging }),
    embedding: definedFields({ ...embedding }),
    jobQueue: definedFields({ ...jobQueue }),
    plugins: [],
  });

  return {
    ...validated,
    plugins,
    permissions,
    ...definedFields({
      entityDisplay,
      identity,
      profile,
      agentInstructions,
      evalHandlerRegistry,
    }),
  };
}
