import {
  checkModels,
  createProviderClients,
  findEmbeddingProfile,
  resolveTextProvider,
  selectImageProvider,
  isKeyProviderId,
  KEY_PROVIDER_IDS,
  providerKeysSchema,
  PROVIDERS,
  type ProviderKeys,
  type KeyProviderId,
} from "@brains/ai-service";
import {
  modelChoicesSchema,
  modelRoles,
  type ModelChoices,
  type ModelRole,
  type ModelView,
} from "@brains/contracts/owner-models";
import {
  ownerSettingsFor,
  hasOwnerSetting,
  type OwnerSetting,
} from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import {
  RuntimeStateService,
  type IRuntimeStateNamespace,
} from "@brains/runtime-state";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import type { ShellConfig } from "./config";
import { allowedModel, discoveryProviders } from "./owner-model-catalog";
import { createDatabaseConfig } from "./initialization/service-config";

const id = "ai.models";
const account = z.strictObject({
  key: z.string().min(1).max(1024),
  paused: z.boolean(),
});
const assignment = z.strictObject({
  choices: modelChoicesSchema,
  keys: providerKeysSchema,
});
export interface ModelState {
  accounts: Partial<
    Record<KeyProviderId, { key: string; paused: boolean } | undefined>
  >;
  choices: ModelChoices;
  running: { choices: ModelChoices; keys: ProviderKeys };
}
const stateSchema: z.ZodType<ModelState> = z.strictObject({
  accounts: z.strictObject({
    anthropic: account.optional(),
    openai: account.optional(),
    google: account.optional(),
  }),
  choices: modelChoicesSchema,
  running: assignment,
});

/** What the runtime runs, beside the models and keys that are chosen. */
export type AssignmentState = "running" | "staged" | "restarting";
export const assignmentMachine: StateMachine<
  AssignmentState,
  "stage" | "unstage" | "restart" | "activate"
> = defineStateMachine({
  name: "model assignment",
  initial: ["running"],
  states: ["running", "staged", "restarting"],
  steps: {
    /** Another model is chosen, or a key one of them uses changed. */
    stage: { from: ["running", "staged"], to: "staged" },
    /** The choice is what runs already. */
    unstage: { from: ["running", "staged"], to: "running" },
    /** An Admin accepted it; until the restart nothing changes any more. */
    restart: { from: ["staged"], to: "restarting" },
    /** A full runtime start runs what was chosen, however it came about. */
    activate: { from: ["staged", "restarting"], to: "running" },
  },
});
export function assignmentState(
  config: ShellConfig,
  state: ModelState,
): Exclude<AssignmentState, "restarting"> {
  const next = candidate(config, state);
  return next && same(state.running, next) ? "running" : "staged";
}
export function emptyModels(): ModelState {
  return { choices: {}, accounts: {}, running: { choices: {}, keys: {} } };
}
export function modelStore(
  config: ShellConfig,
  state: IRuntimeStateNamespace,
): OwnerSetting<ModelState> | undefined {
  return ownerSettingsFor(state, createSealing(config.encryptionKey))(
    id,
    stateSchema,
  );
}
export function approvedProviders(config: ShellConfig): KeyProviderId[] {
  return KEY_PROVIDER_IDS.filter((provider) =>
    modelRoles.some((role) =>
      options(config, role).some((value) => value.startsWith(`${provider}:`)),
    ),
  );
}
function options(config: ShellConfig, role: ModelRole): string[] {
  if (role === "embeddingModel" && !config.embedding.enabled) return [];
  return [...new Set(config.ownerModels?.[role] ?? [])];
}
export function uses(choices: ModelChoices, provider: KeyProviderId): boolean {
  return Object.values(choices).some((value) =>
    value?.startsWith(`${provider}:`),
  );
}
function unavailable(
  config: ShellConfig,
  accounts: ModelState["accounts"],
  role: ModelRole,
  value: string,
): string | undefined {
  if (role === "reasoningEffort") return;
  if (role === "embeddingModel" && !findEmbeddingProfile(value))
    return "Unsupported embedding model";
  const provider = value.split(":")[0] ?? "";
  if (provider === "local")
    return config.ai.modelRuntimeUrl
      ? undefined
      : "Local runtime not configured";
  if (!isKeyProviderId(provider)) return "Unsupported provider";
  if (config.ai.providerKeys[provider]) return;
  const saved = accounts[provider];
  if (!saved) return `Connect ${PROVIDERS[provider].label} first`;
  return saved.paused ? `Resume ${PROVIDERS[provider].label} first` : undefined;
}

/** A key is never activated by saving it alone, or persisted from deployment configuration. */
export function candidate(
  config: ShellConfig,
  state: ModelState,
): ModelState["running"] | undefined {
  const { accounts, choices } = state;
  const keys: ProviderKeys = {};
  for (const role of modelRoles) {
    const value = choices[role];
    if (!value) continue;
    if (
      (role === "embeddingModel" && !config.embedding.enabled) ||
      !allowedModel(config, role, value) ||
      unavailable(config, accounts, role, value)
    )
      return;
    const provider = value.split(":")[0] ?? "";
    if (isKeyProviderId(provider) && !config.ai.providerKeys[provider])
      keys[provider] = accounts[provider]?.key;
  }
  const clients = createProviderClients({
    providerKeys: { ...keys, ...config.ai.providerKeys },
    modelRuntimeUrl: config.ai.modelRuntimeUrl,
  });
  if (checkModels(clients, choices).length) return;
  return { choices, keys };
}
function same(a: ModelState["running"], b: ModelState["running"]): boolean {
  return (
    modelRoles.every((role) => a.choices[role] === b.choices[role]) &&
    KEY_PROVIDER_IDS.every((provider) => a.keys[provider] === b.keys[provider])
  );
}
export function runningValue(
  config: ShellConfig,
  state: ModelState,
  role: ModelRole,
): string {
  return state.running.choices[role] ?? config.ai[role] ?? "";
}
/** Match the provider's effective default, including bare deployment IDs and
 * implicit image generation with a deployment-owned OpenAI key. */
function fallbackValue(config: ShellConfig, role: ModelRole): string {
  const value = config.ai[role];
  if (role === "reasoningEffort") return value ?? "";
  if (role === "embeddingModel")
    return (
      findEmbeddingProfile(config.ai.embeddingModel)?.model ??
      config.ai.embeddingModel
    );
  if (
    !value &&
    !(
      role === "imageModel" &&
      config.ai.providerKeys.openai &&
      !config.disableDefaultImageModel
    )
  )
    return "";
  const resolved =
    role === "imageModel"
      ? selectImageProvider(value)
      : resolveTextProvider(value ?? "");
  return `${resolved.provider}:${resolved.modelId}`;
}
export function describeModels(
  config: ShellConfig,
  state: ModelState,
  revision: number,
  writable: boolean,
): ModelView {
  const providers: ModelView["providers"] = approvedProviders(config).map(
    (provider) => ({
      id: provider,
      label: PROVIDERS[provider].label,
      access: config.ai.providerKeys[provider]
        ? "operator"
        : !state.accounts[provider]
          ? "missing"
          : state.accounts[provider].paused
            ? "paused"
            : "owner",
    }),
  );
  if (config.ai.modelRuntimeUrl)
    providers.push({ id: "local", label: "Local runtime", access: "operator" });
  return {
    revision,
    writable,
    providers,
    pending: assignmentState(config, state) === "staged",
    choices: state.choices,
    roles: modelRoles.map((role) => ({
      role,
      running: state.running.choices[role] ?? fallbackValue(config, role),
      fallback: fallbackValue(config, role),
      discover: discoveryProviders(config, role),
      options: options(config, role)
        .filter((value) => !value.endsWith(":*"))
        .map((value) => ({
          id: value,
          unavailable: unavailable(config, state.accounts, role, value),
        })),
    })),
  };
}

/** Only a full runtime start publishes a snapshot. A replacement worker, CLI or
 * startup check must never apply a staged model to the shared index by itself. */
export async function resolveOwnerModels(
  config: ShellConfig,
  activate: boolean,
): Promise<ShellConfig> {
  if (!config.ownerModels) return config;
  const db = RuntimeStateService.createFresh(
    createDatabaseConfig(config.runtimeStateDatabase),
  );
  try {
    const store = modelStore(config, db);
    if (!store) {
      if (await hasOwnerSetting(db, id))
        throw new Error("Missing encryption key");
      return config;
    }
    const row = await store.read();
    if (!row.value) return config;
    const state = row.value;
    if (activate) {
      const next = candidate(config, state);
      if (!next) throw new Error("Invalid staged assignment");
      if (assignmentMachine.can(assignmentState(config, state), "activate")) {
        state.running = next;
        if (!(await store.replace(row.revision, "runtime-start", state)))
          throw new Error("Assignment changed during boot");
      }
    }
    const { choices, keys } = state.running;
    const pinned: ModelState = { ...state, choices, accounts: {} };
    for (const provider of KEY_PROVIDER_IDS) {
      const key = keys[provider];
      if (key) pinned.accounts[provider] = { key, paused: false };
    }
    if (!candidate(config, pinned))
      throw new Error("Invalid running assignment");
    return {
      ...config,
      disableDefaultImageModel: !!keys.openai && !config.ai.providerKeys.openai,
      ai: {
        ...config.ai,
        ...choices,
        model: choices.model ?? config.ai.model,
        embeddingModel: choices.embeddingModel ?? config.ai.embeddingModel,
        providerKeys: { ...keys, ...config.ai.providerKeys },
      },
    };
  } catch {
    // Never surface decrypted validation inputs or database credentials in boot errors.
    throw new Error(
      "Cannot load Studio models. Restore the encryption key and approved models, or remove ownerModels to start with deployment defaults.",
    );
  } finally {
    db.close();
  }
}
