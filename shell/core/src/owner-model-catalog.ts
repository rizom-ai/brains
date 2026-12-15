import {
  findEmbeddingProfile,
  isProviderId,
  keyMismatchWarning,
  type KeyProviderId,
  type ProviderId,
} from "@brains/ai-service";
import {
  modelChoicesSchema,
  type ModelRole,
  type ModelCatalog,
  type ModelChoices,
} from "@brains/contracts/owner-models";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import type { ShellConfig } from "./config";
interface CatalogAccess {
  choices: ModelChoices;
  accounts: Partial<
    Record<KeyProviderId, { key: string; paused: boolean } | undefined>
  >;
}
interface CatalogReader {
  list(
    state: CatalogAccess,
    revision: number,
    role: ModelRole,
  ): Promise<ModelCatalog>;
  remember(provider: ProviderId, revision: number, rows: ListedModel[]): void;
  accepts(
    state: CatalogAccess,
    revision: number,
    choices: ModelChoices,
  ): Promise<boolean>;
}

const endpoints = {
  openai: "https://api.openai.com/v1/models",
  anthropic: "https://api.anthropic.com/v1/models",
  google: "https://generativelanguage.googleapis.com/v1beta/models",
};
const entry = z.object({
  id: z.string().optional(),
  name: z.string().optional(),
  supportedGenerationMethods: z.array(z.string()).optional(),
});
const page = z.object({
  data: z.array(z.unknown()).optional(),
  models: z.array(z.unknown()).optional(),
  has_more: z.boolean().optional(),
  last_id: z.string().max(512).optional(),
  nextPageToken: z.string().max(2048).optional(),
});
interface ListedModel {
  id: string;
  methods?: string[] | undefined;
}
/** Never follow a provider-supplied URL or return the raw catalog, display
 * names, error body, cursors or credentials to Studio. */
export async function readCatalog(
  provider: ProviderId,
  access: string,
  fetcher: FetchLike,
): Promise<ListedModel[] | undefined> {
  if (provider !== "local" && keyMismatchWarning(provider, access)) return;
  const headers: Record<string, string> =
    provider === "local"
      ? {}
      : provider === "anthropic"
        ? { "x-api-key": access, "anthropic-version": "2023-06-01" }
        : provider === "google"
          ? { "x-goog-api-key": access }
          : { Authorization: `Bearer ${access}` };
  const endpoint =
    provider === "local"
      ? `${access.replace(/\/+$/, "")}/v1/models`
      : endpoints[provider];
  const signal = AbortSignal.timeout(10000);
  try {
    const url = new URL(endpoint);
    const models: ListedModel[] = [];
    for (let n = 0; n < 10; n++) {
      const response = await fetcher(url.href, {
        headers,
        redirect: "error",
        signal,
      });
      if (!response.ok) return;
      const body = page.parse(await response.json());
      const rows = provider === "google" ? body.models : body.data;
      if (!rows) return;
      for (const row of rows) {
        const parsed = entry.safeParse(row);
        if (!parsed.success) continue;
        const name =
          provider === "google"
            ? parsed.data.name?.replace(/^models\//, "")
            : parsed.data.id;
        if (
          !name ||
          name.includes("..") ||
          (provider !== "local" &&
            (name.includes(access) || name.includes("/") || name.includes(":")))
        )
          continue;
        const id = `${provider}:${name}`;
        if (modelChoicesSchema.safeParse({ model: id }).success)
          models.push({ id, methods: parsed.data.supportedGenerationMethods });
      }
      if (provider === "google" && body.nextPageToken)
        url.searchParams.set("pageToken", body.nextPageToken);
      else if (provider === "anthropic" && body.has_more && body.last_id)
        url.searchParams.set("after_id", body.last_id);
      else return models;
    }
    return models;
  } catch {
    // Provider exceptions can include keys and account data. Only surface availability.
    return undefined;
  }
}

/** List endpoints don't promise every capability. Filter conservatively;
 * a catalog match is not a claim of tool support or successful inference. */
export function compatible(role: ModelRole, id: string): boolean {
  if (role === "embeddingModel") return !!findEmbeddingProfile(id);
  if (role === "imageModel")
    return /^(openai:gpt-image-\d|google:imagen-\d)/.test(id);
  if (
    role !== "model" ||
    /(?:^|[-:/_.])(embed\w*|moderation|whisper|realtime|tts|transcribe|audio|image|rerank\w*|search|deep-research|robotics|computer-use|codex)(?:[\W_]|$)/i.test(
      id,
    )
  )
    return false;
  return /^(openai:(?:gpt-[4-9]|o[1-9])|anthropic:claude-|google:gemini-|local:)/.test(
    id,
  );
}
export function discoveryProviders(
  config: ShellConfig,
  role: ModelRole,
): ProviderId[] {
  if (role === "embeddingModel" && !config.embedding.enabled) return [];
  return [
    ...new Set(
      (config.ownerModels?.[role] ?? [])
        .filter((id) => id.endsWith(":*"))
        .map((id) => id.slice(0, -2))
        .filter(isProviderId),
    ),
  ].filter((id) => id !== "local" || !!config.ai.modelRuntimeUrl);
}
export function allowedModel(
  config: ShellConfig,
  role: ModelRole,
  id: string,
): boolean {
  return (
    !!config.ownerModels?.[role]?.includes(id) ||
    (compatible(role, id) &&
      discoveryProviders(config, role).some((provider) =>
        id.startsWith(`${provider}:`),
      ))
  );
}

/** Discovery is on demand, not part of startup, polling or activation. A new
 * dynamic selection is checked against the actual account before committing. */
export function createCatalog(
  config: ShellConfig,
  fetcher: FetchLike,
): CatalogReader {
  // Only reuse a successful verification for the immediately following picker.
  // Key rotation, disconnect, pause and policy changes invalidate it by revision.
  const verified = new Map<
    ProviderId,
    { revision: number; expires: number; rows: ListedModel[] }
  >();
  async function list(
    state: CatalogAccess,
    revision: number,
    role: ModelRole,
    only?: string,
  ): Promise<ModelCatalog> {
    const output: ModelCatalog = { ids: [], failed: [] };
    const providers = discoveryProviders(config, role).filter(
      (provider) => !only || only === provider,
    );
    await Promise.all(
      providers.map(async (provider) => {
        const account =
          provider === "local" ? undefined : state.accounts[provider];
        const access =
          provider === "local"
            ? config.ai.modelRuntimeUrl
            : (config.ai.providerKeys[provider] ??
              (!account?.paused ? account?.key : undefined));
        if (!access) return;
        const cached = verified.get(provider);
        const rows =
          !only && cached?.revision === revision && cached.expires > Date.now()
            ? cached.rows
            : await readCatalog(provider, access, fetcher);
        if (!rows) {
          output.failed.push(provider);
          return;
        }
        for (const { id, methods } of rows) {
          if (
            provider === "google" &&
            methods &&
            !methods.includes(
              role === "imageModel" ? "predict" : "generateContent",
            )
          )
            continue;
          if (compatible(role, id)) output.ids.push(id);
        }
      }),
    );
    return {
      ids: [...new Set(output.ids)].sort(),
      failed: output.failed.sort(),
    };
  }
  return {
    list,
    remember(
      provider: ProviderId,
      revision: number,
      rows: ListedModel[],
    ): void {
      verified.set(provider, { revision, rows, expires: Date.now() + 30000 });
    },
    async accepts(
      state: CatalogAccess,
      revision: number,
      choices: ModelChoices,
    ): Promise<boolean> {
      for (const role of ["model", "embeddingModel", "imageModel"] as const) {
        const id = choices[role];
        if (
          !id ||
          id === state.choices[role] ||
          config.ownerModels?.[role]?.includes(id)
        )
          continue;
        const result = await list(state, revision, role, id.split(":")[0]);
        if (!result.ids.includes(id)) return false;
      }
      return true;
    },
  };
}
