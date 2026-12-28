import { interpolateEnv } from "@brains/utils/string-utils";
import { parseYamlDocument } from "@brains/utils/yaml";
import {
  EntityActionRequiredLevelSchema,
  UserPermissionLevelSchema,
  groupActionPolicyConfigSchema,
} from "@brains/templates";
import { z } from "@brains/utils/zod";
import { brainAnchorConfigKindSchema } from "./brain-definition";
import { modelPolicySchema } from "@brains/contracts/owner-models";
import { reasoningEffortSchema } from "@brains/contracts";
import {
  httpSettingsSchema,
  jobSlotsSchema,
  logLevelSchema,
} from "@brains/core/config-schemas";
import { unknownFields, type UnknownField } from "./unknown-fields";

/**
 * Zod schema for instance overrides parsed from brain.yaml.
 *
 * Validates the structure after YAML parsing + env interpolation.
 */
const pluginConfigOverrideSchema: z.ZodRecord<z.ZodString, z.ZodUnknown> =
  z.record(z.string(), z.unknown());
const rawRecordSchema: z.ZodRecord<z.ZodString, z.ZodUnknown> = z.record(
  z.string(),
  z.unknown(),
);

const overrideModeSchema: z.ZodEnum<{ eval: "eval" }> = z.enum(["eval"]);
const overridePermissionLevelSchema: typeof UserPermissionLevelSchema =
  UserPermissionLevelSchema;
const overrideEntityActionRequiredLevelSchema: typeof EntityActionRequiredLevelSchema =
  EntityActionRequiredLevelSchema;
const overrideEntityActionPolicyRuleSchema: z.ZodObject<{
  create: z.ZodOptional<typeof overrideEntityActionRequiredLevelSchema>;
  update: z.ZodOptional<typeof overrideEntityActionRequiredLevelSchema>;
  delete: z.ZodOptional<typeof overrideEntityActionRequiredLevelSchema>;
  extract: z.ZodOptional<typeof overrideEntityActionRequiredLevelSchema>;
  publish: z.ZodOptional<typeof overrideEntityActionRequiredLevelSchema>;
}> = z.strictObject({
  create: overrideEntityActionRequiredLevelSchema.optional(),
  update: overrideEntityActionRequiredLevelSchema.optional(),
  delete: overrideEntityActionRequiredLevelSchema.optional(),
  extract: overrideEntityActionRequiredLevelSchema.optional(),
  publish: overrideEntityActionRequiredLevelSchema.optional(),
});
const overrideEntityActionPolicyConfigSchema: z.ZodRecord<
  z.ZodString,
  typeof overrideEntityActionPolicyRuleSchema
> = z.record(z.string(), overrideEntityActionPolicyRuleSchema);

export type PluginConfigOverride = Record<string, unknown>;
export type PluginOverrideEntry = Record<string, unknown>;

export const pluginOverrideEntrySchema: z.ZodRecord<z.ZodString, z.ZodUnknown> =
  pluginConfigOverrideSchema.superRefine((entry, ctx) => {
    if (typeof entry["package"] !== "string") return;

    ctx.addIssue({
      code: "custom",
      message: `"package" uses the removed alpha external-plugin contract. Default-export a declarative package definition from a @rizom/brain define helper and compose it with use() in defineBrain().`,
    });
  });

type InstanceOverridesSchema = z.ZodObject<
  {
    brain: z.ZodOptional<z.ZodString>;
    bundleContract: z.ZodOptional<z.ZodString>;
    anchor: z.ZodOptional<typeof brainAnchorConfigKindSchema>;
    site: z.ZodOptional<
      z.ZodObject<{
        package: z.ZodOptional<z.ZodString>;
        variant: z.ZodOptional<z.ZodString>;
        theme: z.ZodOptional<z.ZodString>;
        themeOverride: z.ZodOptional<z.ZodString>;
      }>
    >;
    name: z.ZodOptional<z.ZodString>;
    kind: z.ZodOptional<z.ZodString>;
    logLevel: z.ZodOptional<typeof logLevelSchema>;
    logFile: z.ZodOptional<z.ZodString>;
    port: z.ZodOptional<z.ZodNumber>;
    http: z.ZodOptional<typeof httpSettingsSchema>;
    domain: z.ZodOptional<z.ZodString>;
    database: z.ZodOptional<z.ZodString>;
    embedding: z.ZodOptional<
      z.ZodObject<{ enabled: z.ZodOptional<z.ZodBoolean> }, z.core.$strict>
    >;
    jobQueue: z.ZodOptional<
      z.ZodObject<
        {
          workerConcurrency: z.ZodOptional<z.ZodNumber>;
          slots: z.ZodOptional<typeof jobSlotsSchema>;
        },
        z.core.$strict
      >
    >;
    model: z.ZodOptional<z.ZodString>;
    embeddingModel: z.ZodOptional<z.ZodString>;
    ownerModels: z.ZodOptional<typeof modelPolicySchema>;
    answerModel: z.ZodOptional<z.ZodString>;
    visionModel: z.ZodOptional<z.ZodString>;
    imageModel: z.ZodOptional<z.ZodString>;
    modelRuntime: z.ZodOptional<
      z.ZodObject<
        { url: z.ZodString; prepareAnchorChat: z.ZodOptional<z.ZodBoolean> },
        z.core.$strict
      >
    >;
    reasoningEffort: z.ZodOptional<typeof reasoningEffortSchema>;
    bundles: z.ZodOptional<z.ZodArray<z.ZodString>>;
    mode: z.ZodOptional<typeof overrideModeSchema>;
    add: z.ZodOptional<z.ZodArray<z.ZodString>>;
    remove: z.ZodOptional<z.ZodArray<z.ZodString>>;
    admins: z.ZodOptional<z.ZodArray<z.ZodString>>;
    anchors: z.ZodOptional<z.ZodArray<z.ZodString>>;
    trusted: z.ZodOptional<z.ZodArray<z.ZodString>>;
    spaces: z.ZodOptional<z.ZodArray<z.ZodString>>;
    plugins: z.ZodOptional<
      z.ZodRecord<z.ZodString, typeof pluginOverrideEntrySchema>
    >;
    permissions: z.ZodOptional<
      z.ZodObject<{
        admins: z.ZodOptional<z.ZodArray<z.ZodString>>;
        anchors: z.ZodOptional<z.ZodArray<z.ZodString>>;
        trusted: z.ZodOptional<z.ZodArray<z.ZodString>>;
        rules: z.ZodOptional<
          z.ZodArray<
            z.ZodObject<{
              pattern: z.ZodString;
              level: typeof overridePermissionLevelSchema;
            }>
          >
        >;
        entityActions: z.ZodOptional<
          typeof overrideEntityActionPolicyConfigSchema
        >;
        groupActions: z.ZodOptional<typeof groupActionPolicyConfigSchema>;
      }>
    >;
  },
  z.core.$strict
>;

const instanceOverridesSchema: InstanceOverridesSchema = z.strictObject({
  /** Brain package name (required) */
  brain: z.string().optional(),

  /** Exact bundle-composition contract expected by the selected definition. */
  bundleContract: z.string().trim().min(1).optional(),

  /** Anchor profile flavor. Team and organization both use collective ownership. */
  anchor: brainAnchorConfigKindSchema.optional(),

  /**
   * Site and theme overrides.
   *
   * - `package` names the site package to load (e.g. `@brains/site-default`).
   *   Overrides any `site` set by the brain definition.
   * - `variant` is forwarded to the site plugin's config schema, so a
   *   single site package can ship multiple structural flavors
   *   (for example a wrapper or multi-flavor site package).
   * - `theme` selects the base theme package or inline CSS string to use
   *   for styling. It is resolved separately from the site plugin.
   * - `themeOverride` appends extra CSS after the base theme. This is used
   *   by the local `src/theme.css` convention so apps can layer local theme
   *   overrides on top of a shared base theme without forking it.
   *
   * The whole block is optional; any subfield is optional.
   */
  site: z
    .object({
      package: z.string().optional(),
      variant: z.string().optional(),
      theme: z.string().optional(),
      themeOverride: z.string().optional(),
    })
    .optional(),

  /** Override instance name */
  name: z.string().optional(),

  /** Optional semantic profile kind selected from the composed catalog */
  kind: z.string().trim().min(1).optional(),

  /** Log level */
  logLevel: logLevelSchema.optional(),

  /** Log file path (enables usage tracking) */
  logFile: z.string().optional(),

  /** Production server port */
  port: z.number().optional(),

  /** How the runtime's HTTP listener serves; preview shares `port`. */
  http: httpSettingsSchema.optional(),

  /** Production domain */
  domain: z.string().optional(),

  /** Database URL */
  database: z.string().optional(),

  /** Provider-backed semantic indexing. Lexical search remains available when disabled. */
  embedding: z
    .strictObject({
      enabled: z.boolean().optional(),
    })
    .optional(),

  /**
   * Background jobs: `workerConcurrency`, how many run at once in the shared
   * slots; `slots`, job types that run in slots of their own beside them, and
   * how many at once (e.g. jobs that mostly wait on an AI provider).
   */
  jobQueue: z
    .strictObject({
      workerConcurrency: z.number().int().min(1).max(32).optional(),
      slots: jobSlotsSchema.optional(),
    })
    .optional(),

  /** AI model — determines provider. e.g. "gpt-4o-mini", "claude-haiku-4-5", "openai:gpt-4o" */
  model: z.string().optional(),

  /** Embedding model, e.g. "openai:text-embedding-3-large". Changing it rebuilds the semantic index. */
  embeddingModel: z.string().optional(),
  ownerModels: modelPolicySchema.optional(),

  /** A `local:` model that answers tool results while `model` chooses tools. */
  answerModel: z.string().optional(),

  /** A `local:` model that describes images for a model reading only text. */
  visionModel: z.string().optional(),

  /** The image model, `provider:model`; `local:` runs on the model runtime. */
  imageModel: z.string().optional(),

  /** The model runtime serving `local:` models: an OpenAI-compatible API. */
  modelRuntime: z
    .strictObject({
      url: z.string(),
      prepareAnchorChat: z.boolean().optional(),
    })
    .optional(),

  /** OpenAI reasoning effort. Ignored by providers that do not support it. */
  reasoningEffort: reasoningEffortSchema.optional(),

  /** Capability bundles selected from the canonical definition. */
  bundles: z.array(z.string().min(1)).optional(),

  /** Eval mode — disables plugins with side effects (defined by evalDisable in brain model) */
  mode: overrideModeSchema.optional(),

  /** Plugin/interface IDs to add on top of the selected bundles */
  add: z.array(z.string()).optional(),

  /** Plugin/interface IDs to remove from the selected bundles */
  remove: z.array(z.string()).optional(),

  /** Admin users (full access) */
  admins: z.array(z.string()).optional(),

  /** Identities that represent this personal brain's anchor in chat. */
  anchors: z.array(z.string()).optional(),

  /** Trusted users (elevated access) */
  trusted: z.array(z.string()).optional(),

  /** Shared conversation spaces for this brain/team */
  spaces: z.array(z.string()).optional(),

  /**
   * Per-plugin config overrides, keyed by plugin ID:
   *   plugins.directory-sync.git.repo: ...
   *
   * A `package` key is rejected: external plugins are no longer declared
   * here but composed with use() in defineBrain().
   */
  plugins: z.record(z.string(), pluginOverrideEntrySchema).optional(),

  /** Permission rules */
  permissions: z
    .object({
      admins: z.array(z.string()).optional(),
      anchors: z.array(z.string()).optional(),
      trusted: z.array(z.string()).optional(),
      rules: z
        .array(
          z.object({
            pattern: z.string(),
            level: overridePermissionLevelSchema,
          }),
        )
        .optional(),
      entityActions: overrideEntityActionPolicyConfigSchema.optional(),
      groupActions: groupActionPolicyConfigSchema.optional(),
    })
    .optional(),
});

export type InstanceOverrides = z.output<typeof instanceOverridesSchema>;

/** brain.yaml as someone wrote it, before the build adds anything to it. */
export interface BrainYaml {
  overrides: InstanceOverrides;
  /** Fields it names that no setting has. */
  unknownFields: UnknownField[];
}

/**
 * Instance overrides — parsed from brain.yaml.
 *
 * These are deployment-specific settings that vary between instances
 * of the same brain model. Secrets stay in .env; everything else
 * goes here (with ${ENV_VAR} interpolation for referencing secrets).
 */
export function getPluginConfigOverrides(
  plugins: InstanceOverrides["plugins"] | undefined,
): Record<string, PluginConfigOverride> {
  return plugins ?? {};
}

export const CONVENTIONAL_SITE_PACKAGE_REF = "@brains/local-site";
export const CONVENTIONAL_THEME_PACKAGE_REF = "@brains/local-theme";
export const CONVENTIONAL_SITE_CONTENT_PACKAGE_REF =
  "@brains/local-site-content";

interface ConventionalSiteRefs {
  sitePackageRef?: string;
  themeRef?: string;
  themeOverrideRef?: string;
  siteContentDefinitionsRef?: string;
}

type SiteOverrides = NonNullable<InstanceOverrides["site"]>;
type PluginOverrides = NonNullable<InstanceOverrides["plugins"]>;

function hasConventionalSiteRefs(conventions: ConventionalSiteRefs): boolean {
  return [
    conventions.sitePackageRef,
    conventions.themeRef,
    conventions.themeOverrideRef,
    conventions.siteContentDefinitionsRef,
  ].some(Boolean);
}

function applyConventionalSiteBlock(
  site: SiteOverrides,
  conventions: ConventionalSiteRefs,
): SiteOverrides {
  const nextSite = { ...site };

  if (conventions.sitePackageRef) {
    nextSite.package = conventions.sitePackageRef;
  }

  if (!nextSite.theme && conventions.themeRef) {
    nextSite.theme = conventions.themeRef;
  }

  if (!nextSite.themeOverride && conventions.themeOverrideRef) {
    nextSite.themeOverride = conventions.themeOverrideRef;
  }

  return nextSite;
}

function applyConventionalSiteContentDefinitions(
  plugins: PluginOverrides,
  conventions: ConventionalSiteRefs,
): PluginOverrides {
  const nextPlugins = { ...plugins };
  const siteContentConfig = { ...(nextPlugins["site-content"] ?? {}) };

  if (
    siteContentConfig["definitions"] === undefined &&
    conventions.siteContentDefinitionsRef
  ) {
    siteContentConfig["definitions"] = conventions.siteContentDefinitionsRef;
  }

  if (Object.keys(siteContentConfig).length > 0) {
    nextPlugins["site-content"] = siteContentConfig;
  }

  return nextPlugins;
}

/**
 * Apply convention-discovered local authoring refs.
 *
 * `sitePackageRef` selects the already-composed local site package. When
 * brain.yaml names a base package, registration composes `src/site.tsx` over it
 * before this helper replaces the effective package ref.
 *
 * `themeOverrideRef` is additive: it layers local theme CSS after the base
 * theme from `site.theme` or the brain definition's default theme.
 *
 * `siteContentDefinitionsRef` wires app-local `src/site-content.ts` into the
 * `site-content` plugin config when that plugin does not already define a
 * `definitions` value explicitly.
 */
export function applyConventionalSiteRefs(
  overrides: InstanceOverrides,
  conventions: ConventionalSiteRefs,
): InstanceOverrides {
  if (!hasConventionalSiteRefs(conventions)) {
    return overrides;
  }

  const site = applyConventionalSiteBlock(overrides.site ?? {}, conventions);
  const plugins = applyConventionalSiteContentDefinitions(
    overrides.plugins ?? {},
    conventions,
  );

  return {
    ...overrides,
    ...(Object.keys(site).length > 0 ? { site } : {}),
    ...(Object.keys(plugins).length > 0 ? { plugins } : {}),
  };
}

/**
 * Strip site fields consumed by the resolver before constructing the
 * site plugin config.
 *
 * - `package` is consumed by site-package resolution
 * - `theme` and `themeOverride` are consumed by theme resolution
 *
 * Remaining fields (for example `variant`) flow into the site plugin's
 * own config schema.
 */
export function stripSiteConfig(
  site: NonNullable<InstanceOverrides["site"]> | undefined,
): Omit<
  NonNullable<InstanceOverrides["site"]>,
  "package" | "theme" | "themeOverride"
> {
  const {
    package: _pkg,
    theme: _theme,
    themeOverride: _themeOverride,
    ...config
  } = site ?? {};
  return config;
}

/**
 * Error thrown when brain.yaml fails to parse or validate.
 *
 * The message is pre-formatted for direct display to the operator
 * (multi-line, includes actionable context).
 */
export class InstanceOverridesParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InstanceOverridesParseError";
  }
}

/**
 * Recursively strip `null` values from an object/array structure.
 *
 * YAML has no way to spell "undefined", and empty mapping values
 * (`anchors:` with nothing after the colon) parse as `null`. The
 * Zod schema uses `.optional()` which only accepts `undefined`, so
 * without this preprocessing an empty field would invalidate the
 * entire overrides object.
 *
 * Semantics: `key: null` / `key:` in YAML is treated as "key is not
 * set". If you want an explicit empty array or object, spell it
 * (`key: []` or `key: {}`).
 */
function nullsToUndefined(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.map((v) => nullsToUndefined(v)).filter((v) => v !== undefined);
  }
  const parsedRecord = rawRecordSchema.safeParse(value);
  if (parsedRecord.success) {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(parsedRecord.data)) {
      const converted = nullsToUndefined(v);
      if (converted !== undefined) {
        result[k] = converted;
      }
    }
    return result;
  }
  return value;
}

interface ValidationIssueList {
  issues: readonly {
    path: readonly PropertyKey[];
    message: string;
  }[];
}

/**
 * Format validation issues into an operator-readable multi-line
 * message. Example:
 *
 *   invalid brain.yaml:
 *     - anchors: Expected array, received string
 *     - plugins.mcp.port: Expected number, received string
 */
function formatValidationIssues(error: ValidationIssueList): string {
  const lines = error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
    return `  - ${path}: ${issue.message}`;
  });
  return `invalid brain.yaml:\n${lines.join("\n")}`;
}

/**
 * Parse a brain.yaml string into InstanceOverrides.
 *
 * Pipeline: YAML parse → env interpolation → null-strip → Zod validate.
 *
 * Throws {@link InstanceOverridesParseError} with a pre-formatted
 * message if any step fails. Callers should catch it and either
 * surface the message to the operator or exit with a clear error.
 *
 * Previously this function silently returned `{}` on any failure,
 * which meant a typo or an empty YAML field could cause _all_
 * instance overrides to be discarded without any operator-visible
 * signal — producing a brain that booted with completely wrong
 * config. Failing loud is a deliberate choice.
 */
export function parseInstanceOverrides(yamlContent: string): InstanceOverrides {
  return parseBrainYaml(yamlContent).overrides;
}

/** As parseInstanceOverrides, with what parsing left out of the result. */
export function parseBrainYaml(yamlContent: string): BrainYaml {
  const yamlResult = parseYamlDocument(yamlContent);
  if (!yamlResult.ok) {
    throw new InstanceOverridesParseError(
      `failed to parse brain.yaml: ${yamlResult.error}`,
    );
  }

  const interpolated = interpolateEnv(yamlResult.data);
  const normalized = nullsToUndefined(interpolated);
  const parsed = instanceOverridesSchema.safeParse(normalized);

  if (!parsed.success) {
    throw new InstanceOverridesParseError(formatValidationIssues(parsed.error));
  }

  return {
    overrides: parsed.data,
    unknownFields: unknownFields(instanceOverridesSchema, normalized),
  };
}
