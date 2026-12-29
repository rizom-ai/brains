import {
  findEmbeddingProfile,
  PROVIDERS,
  type KeyProviderId,
} from "@brains/ai-service";
import {
  connectionChangeSchema,
  type ConnectionView,
  type ConnectionType,
} from "@brains/contracts/owner-connection";
import {
  modelCatalogRequestSchema,
  modelCatalogSchema,
  modelChangeSchema,
  modelViewSchema,
} from "@brains/contracts/owner-models";
import {
  ownerRoutes,
  type AuthBackend,
  type WebRouteDefinition,
} from "@brains/plugins";
import {
  ownerConnectionMachine,
  type OwnerConnectionState,
} from "@brains/plugins/internal/owner-connection-machine";
import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";
import { SerialQueue } from "@brains/utils/serial-queue";
import type { ShellConfig } from "./config";
import { createCatalog, readCatalog } from "./owner-model-catalog";
import type { ShellServices } from "./types/shell-types";
import {
  approvedProviders,
  assignmentMachine,
  assignmentState,
  candidate,
  describeModels,
  emptyModels,
  modelStore,
  runningValue,
  uses,
  type AssignmentState,
  type ModelState,
} from "./owner-models";

const credential = z.strictObject({
  apiKey: z
    .string()
    .trim()
    .min(1)
    .max(1024)
    .regex(/^[!-~]+$/)
    .optional(),
});
const restartSchema = z.strictObject({
  action: z.literal("restart"),
  revision: z.number().int().nonnegative(),
});
const checkLocal = z.strictObject({ action: z.literal("check-local") });
function declaration(provider: KeyProviderId): ConnectionType {
  const label = PROVIDERS[provider].label;
  return {
    kind: "connection",
    id: `ai-${provider}`,
    workspace: "models",
    title: label,
    group: "AI providers",
    limit: 1,
    description: `Use ${label} for approved models.`,
    guidance:
      "Use a key with permission to list models. We check the model list without sending Brain content. This does not test generation or billing. The key is shared by this Brain.",
    fields: [{ key: "apiKey", kind: "secret", label: `${label} API key` }],
    afterChange:
      "Review Brain → Models. A changed key takes effect after a full restart.",
  };
}
function reply(status: number): Response {
  return Response.json(
    { error: "Model settings could not be applied." },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
/** A saved provider key, as a connection with nothing of its own to run. */
function keyState(
  account: ModelState["accounts"][KeyProviderId],
): Extract<OwnerConnectionState, "empty" | "saved" | "paused"> {
  if (!account) return "empty";
  return account.paused ? "paused" : "saved";
}
export function ownerModelRoutes(
  config: ShellConfig,
  services: Pick<
    ShellServices,
    "authRegistry" | "entityService" | "runtimeStateService"
  >,
  fetcher: FetchLike = fetch,
  supervisor?: { restart(): void; busy(): Promise<boolean> },
): WebRouteDefinition[] {
  if (!config.ownerModels) return [];
  const runtime = {
    auth: (): AuthBackend | undefined => services.authRegistry.get(),
  };
  const store = modelStore(config, services.runtimeStateService);
  const catalog = createCatalog(config, fetcher);
  const load = async (): Promise<{ revision: number; state: ModelState }> => {
    const row = await store?.read();
    return { revision: row?.revision ?? 0, state: row?.value ?? emptyModels() };
  };
  // Fence all provider and model mutations after accepting a reviewed restart.
  const queue = new SerialQueue();
  let restarting = false;
  const assignmentOf = (state: ModelState): AssignmentState =>
    restarting ? "restarting" : assignmentState(config, state);
  const guarded =
    (
      handle: Parameters<typeof ownerRoutes>[2],
    ): Parameters<typeof ownerRoutes>[2] =>
    (actor, request, principal) =>
      request.method === "GET"
        ? handle(actor, request, principal)
        : queue.run(async () =>
            restarting ? reply(409) : handle(actor, request, principal),
          );
  const canRestart = !!(store && supervisor && config.ownerModels.allowRestart);
  const models = ownerRoutes(
    runtime,
    { kind: "models", id: "models" },
    guarded(async (actor, request) => {
      let { revision, state } = await load();
      if (request.method === "POST") {
        const body: unknown = await request.json();
        if (checkLocal.safeParse(body).success) {
          const url = config.ai.modelRuntimeUrl;
          if (!url) return reply(403);
          const ok = await readCatalog("local", url, fetcher);
          return ok ? new Response(null, { status: 204 }) : reply(422);
        }
        if (!store) return reply(403);
        const discovery = modelCatalogRequestSchema.safeParse(body);
        if (discovery.success) {
          if (discovery.data.revision !== revision) return reply(409);
          const entries = await catalog.list(
            state,
            revision,
            discovery.data.role,
          );
          return Response.json(modelCatalogSchema.parse(entries), {
            headers: { "Cache-Control": "no-store" },
          });
        }
        const restart = restartSchema.safeParse(body);
        if (restart.success) {
          if (!canRestart) return reply(403);
          if (
            restart.data.revision !== revision ||
            !assignmentMachine.can(assignmentOf(state), "restart")
          )
            return reply(409);
          if (!candidate(config, state)) return reply(422);
          if (
            (await supervisor.busy()) ||
            (config.embedding.enabled &&
              !(await services.entityService.getIndexReadinessStatus()).ready)
          )
            return reply(423);
          restarting = true;
          supervisor.restart();
          return new Response(null, {
            status: 202,
            headers: { "Cache-Control": "no-store" },
          });
        }
        const parsed = modelChangeSchema.safeParse(body);
        if (!parsed.success) return reply(400);
        const change = parsed.data;
        if (change.revision !== revision) return reply(409);
        const next = { ...state, choices: change.choices };
        if (!candidate(config, next)) return reply(422);
        const before = runningValue(config, state, "embeddingModel");
        const target = next.choices.embeddingModel ?? config.ai.embeddingModel;
        if (
          findEmbeddingProfile(before)?.model !==
            findEmbeddingProfile(target)?.model &&
          change.confirmRebuild !== findEmbeddingProfile(target)?.model
        )
          return reply(412);
        if (!(await catalog.accepts(state, revision, change.choices)))
          return reply(422);
        const saved = await store.replace(revision, actor, next);
        if (!saved) return reply(409);
        revision = saved.revision;
        state = next;
      }
      const view = describeModels(config, state, revision, !!store);
      view.canRestart = canRestart;
      if (config.embedding.enabled)
        view.index = await services.entityService.getIndexReadinessStatus();
      return Response.json(modelViewSchema.parse(view), {
        headers: { "Cache-Control": "no-store" },
      });
    }),
  );
  const providers = approvedProviders(config).flatMap((provider) => {
    const surface = declaration(provider);
    const operator = !!config.ai.providerKeys[provider];
    return ownerRoutes(
      runtime,
      surface,
      guarded(async (actor, request) => {
        const { revision: initial, state } = await load();
        let revision = initial;
        const current = state.accounts[provider];
        const inUse =
          uses(state.choices, provider) ||
          uses(state.running.choices, provider);
        const view = (verified?: string): Response => {
          const key = keyState(state.accounts[provider]);
          return Response.json({
            revision,
            management: operator ? "operator" : store ? "owner" : "missing-key",
            verified,
            instances:
              key !== "empty" && !operator
                ? [
                    {
                      id: "primary",
                      identity: `${surface.title} API key`,
                      state: key,
                      values: {},
                    },
                  ]
                : [],
            inUse,
            prerequisite: inUse
              ? "In use. Switch models and restart before pausing or disconnecting this key."
              : undefined,
          } satisfies ConnectionView);
        };
        if (request.method === "GET") return view();
        if (!store || operator) return reply(403);
        const parsed = connectionChangeSchema.safeParse(await request.json());
        if (!parsed.success) return reply(400);
        const change = parsed.data;
        const from = keyState(current);
        const step =
          "input" in change
            ? from === "paused"
              ? "revise"
              : "save"
            : change.action;
        const to = ownerConnectionMachine.next(from, step);
        if (
          change.revision !== revision ||
          change.instanceId !== (current ? "primary" : undefined) ||
          to === undefined
        )
          return reply(409);
        const paused = to === "paused";
        let verified: Awaited<ReturnType<typeof readCatalog>>;
        if ("input" in change) {
          const input = credential.safeParse(change.input);
          if (!input.success) return reply(400);
          const key = input.data.apiKey ?? current?.key;
          if (!key) return reply(422);
          verified = await readCatalog(provider, key, fetcher);
          if (!verified) return reply(422);
          if (change.action === "test")
            return view(`${surface.title} model list`);
          state.accounts[provider] = { key, paused };
        } else {
          if (!current || inUse) return reply(409);
          if (to === "empty") delete state.accounts[provider];
          else current.paused = paused;
        }
        const saved = await store.replace(revision, actor, state);
        if (!saved) return reply(409);
        revision = saved.revision;
        if (verified) catalog.remember(provider, revision, verified);
        return view();
      }),
    );
  });
  return [...models, ...providers];
}
