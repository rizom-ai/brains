import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import type { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { sdkErrorHttpStatus, toSdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { toStudioWorkspaceActor } from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import { ownView } from "./group-notes";
import { pageVersion } from "./page-reference";
import { projectMembership } from "./project-selection";
import type { StudioContext } from "./studio-context";

const workspaceActionPayloadSchema = z.object({
  id: z.string().trim().min(1),
  action: z.unknown(),
});

/** What a workspace that a package declares shows, and the actions it takes. */
export function workspaceRoutes({
  api,
  getContext,
  workspaceRegistry,
  options,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
  workspaceRegistry: StudioWorkspaceRegistry;
  options: Pick<EditorRouteOptions, "getGroupingDefinitions" | "pageOrders">;
}): WebRouteDefinition[] {
  return [
    api(
      "GET",
      "workspace",
      { level: "active" },
      async (request, access): Promise<Response> => {
        return handleGetWorkspace(
          workspaceRegistry,
          request,
          access,
          getContext(),
          options.getGroupingDefinitions,
          options.pageOrders,
        );
      },
    ),
    api(
      "POST",
      "workspace",
      { level: "active", sameOrigin: "json" },
      async (request, access): Promise<Response> => {
        return handleWorkspaceAction(workspaceRegistry, request, access);
      },
    ),
  ];
}

async function handleGetWorkspace(
  workspaceRegistry: StudioWorkspaceRegistry,
  request: Request,
  access: StudioRequestAccess,
  context: StudioContext,
  definitions: EditorRouteOptions["getGroupingDefinitions"],
  pageOrders: EditorRouteOptions["pageOrders"],
): Promise<Response> {
  const searchParams = new URL(request.url).searchParams;
  const id = searchParams.get("id");
  if (!id) {
    return jsonResponse({ error: "id query parameter is required" }, 400);
  }

  const workspace = workspaceRegistry.get(id);
  if (!workspace) {
    return jsonResponse({ error: `Unknown Studio workspace: ${id}` }, 404);
  }

  const actor = toStudioWorkspaceActor(access);
  if (!(await workspace.accessHandler(actor))) {
    return jsonResponse({ error: `Unknown Studio workspace: ${id}` }, 404);
  }

  try {
    if (workspace.ask?.presentTool && searchParams.getAll("project").length > 1)
      return jsonResponse({ error: "Invalid project selection" }, 400);
    const query = workspaceQueryFromSearchParams(searchParams);
    let project;
    if (searchParams.has("projectScope")) {
      const [scope, ...extra] = searchParams.getAll("projectScope");
      const calendar = workspace.opens?.projectCalendar;
      const type =
        calendar || workspace.opens?.projectBoard
          ? workspace.opens?.entityType
          : undefined;
      const unavailable = (): Response =>
        jsonResponse({ error: "Project view unavailable" }, 404);
      if (
        !scope ||
        extra.length ||
        searchParams.getAll("id").length !== 1 ||
        !type ||
        request.headers.get("X-Studio-Principal") !== access.principal.userId
      )
        return unavailable();
      const membership = await projectMembership(
        context,
        access,
        definitions,
        await ownView(context, access),
        scope,
        type,
      );
      if (membership instanceof Response) return membership;
      project = { id: scope, ...membership };
      if (calendar)
        query["projectScope"] = JSON.stringify({
          grouping: membership.grouping,
          value: membership.value,
        });
      else {
        if (
          query["project"] !== membership.value ||
          query["projectKey"] !== membership.grouping ||
          searchParams.getAll("project").length !== 1 ||
          searchParams.getAll("projectKey").length !== 1
        )
          return unavailable();
        delete query["projectScope"];
      }
    }
    const data = await workspace.dataProvider(actor, query, request.signal);
    const version = workspace.ask?.presentTool
      ? pageVersion(
          actor.userId,
          workspace.id,
          workspaceQueryFromSearchParams(searchParams),
          data,
        )
      : undefined;
    if (version) pageOrders?.keep(version, data);
    return jsonResponse({
      workspace: {
        id: workspace.id,
        ...(version && { pageVersion: version }),
        rendererName: workspace.rendererName,
        ...(project && { project }),
        data,
      },
    });
  } catch (error) {
    return workspaceFailure(error, request);
  }
}

/**
 * A workspace's failure in its public form, `{ error, code }`, with the status
 * its code names: never 502, which a proxy in front of the brain (Cloudflare)
 * replaces with its own page. The diagnostic is the declaring package's to
 * log, and the runtime has logged it there.
 */
function workspaceFailure(error: unknown, request: Request): Response {
  const { code, message } = toSdkError(
    error,
    request.signal.aborted ? "cancelled" : "handler_failed",
  ).toJSON();
  return jsonResponse({ error: message, code }, sdkErrorHttpStatus(code));
}

function workspaceQueryFromSearchParams(
  searchParams: URLSearchParams,
): Record<string, string> {
  const { id: _id, ...query } = Object.fromEntries(searchParams);
  return query;
}

async function handleWorkspaceAction(
  workspaceRegistry: StudioWorkspaceRegistry,
  request: Request,
  access: StudioRequestAccess,
): Promise<Response> {
  let payload: z.infer<typeof workspaceActionPayloadSchema>;
  try {
    payload = workspaceActionPayloadSchema.parse(await request.json());
  } catch {
    return jsonResponse({ error: "Invalid workspace action payload" }, 400);
  }

  const workspace = workspaceRegistry.get(payload.id);
  if (!workspace) {
    return jsonResponse(
      { error: `Unknown Studio workspace: ${payload.id}` },
      404,
    );
  }
  const actor = toStudioWorkspaceActor(access);
  if (!(await workspace.accessHandler(actor))) {
    return jsonResponse(
      { error: `Unknown Studio workspace: ${payload.id}` },
      404,
    );
  }
  if (!workspace.actionHandler) {
    return jsonResponse(
      { error: `Studio workspace ${payload.id} does not provide actions` },
      405,
    );
  }

  try {
    return jsonResponse({
      result: await workspace.actionHandler(
        payload.action,
        actor,
        request.signal,
      ),
    });
  } catch (error) {
    return workspaceFailure(error, request);
  }
}
