import type { AuthPrincipal } from "@brains/contracts";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { StudioContext } from "./studio-context";
import type { EditorRouteOptions } from "./editor-contracts";
import { hierarchyParams } from "./collection-query";
import { handleGetEntityHierarchy } from "./editor-entity-read";
import { libraryPageSize, libraryViewResult } from "./library-view-contract";
import {
  type LibraryContext,
  librarySelectionSchema,
} from "./library-selection";
import type { LibraryContexts } from "./library-context";

interface Snapshot {
  summary: Summary;
  preview: { id: string; title: string }[];
}
interface Summary {
  entityType: string;
  total: number;
  modes: string[];
  dateLabel?: string;
  undated?: number;
}
/** Every launch and turn goes through the same provider, admission and membership checks as Library. */
export class LibraryReader {
  private readonly contexts: LibraryContexts;
  private readonly context: StudioContext;
  private readonly registry: EditorRouteOptions["workspaceRegistry"];
  private readonly definitions: EditorRouteOptions["getGroupingDefinitions"];
  constructor(
    contexts: LibraryContexts,
    context: StudioContext,
    registry: EditorRouteOptions["workspaceRegistry"],
    definitions: EditorRouteOptions["getGroupingDefinitions"],
  ) {
    this.contexts = contexts;
    this.context = context;
    this.registry = registry;
    this.definitions = definitions;
  }
  private async read(
    owner: AuthPrincipal,
    selection: LibraryContext,
    signal?: AbortSignal,
  ): Promise<Snapshot | null> {
    if (owner.status !== "active" || owner.permissionLevel === "public")
      return null;
    const { provider, entityType, query, mode } = selection;
    const views = this.registry.get(provider)?.lifecycle?.libraryViews;
    if (!views) return null;
    const params = hierarchyParams(entityType, {
      ...query,
      offset: 0,
      limit: libraryPageSize,
    });
    params.set("libraryView", provider);
    params.set("presentation", mode === "list" ? "board" : mode);
    const request = new Request(`https://studio.invalid/hierarchy?${params}`, {
      headers: { "X-Studio-Principal": owner.userId },
      ...(signal && { signal }),
    });
    const result = await handleGetEntityHierarchy(
      this.context,
      request,
      {
        principal: owner,
        actor: {
          kind: "user",
          userId: owner.userId,
          ...(owner.canonicalId && { canonicalId: owner.canonicalId }),
        },
        permissionLevel: owner.permissionLevel,
        visibilityScope: permissionToVisibilityScope(owner.permissionLevel),
        isAnchor: owner.isAnchor,
      },
      this.registry,
      undefined,
      this.definitions,
    );
    if (!result.ok) return null;
    const page = libraryViewResult.parse(await result.json());
    return {
      preview: page.rows.slice(0, 5).map(({ id, title }) => ({ id, title })),
      summary: {
        entityType,
        total: page.total,
        modes: [
          "list",
          "board",
          ...(views.calendar ? ["calendar"] : []),
          ...(views.timeline ? ["timeline"] : []),
          ...(views.map ? ["map"] : []),
        ],
        ...(views.calendar && {
          dateLabel: views.calendar.label,
          ...(page.next === null && {
            undated: page.rows.filter((row) => !row.date).length,
          }),
        }),
      },
    };
  }
  async current(
    owner: AuthPrincipal,
    id: string,
    signal?: AbortSignal,
  ): Promise<({ selection: LibraryContext } & Snapshot) | null> {
    const selection = await this.contexts.resolve(owner, id);
    if (!selection) return null;
    const snapshot = await this.read(owner, selection, signal);
    return snapshot ? { selection, ...snapshot } : null;
  }
  async handle(request: Request, owner: AuthPrincipal): Promise<Response> {
    const missing = (): Response =>
      new Response("Private selection unavailable", { status: 404 });
    if (request.headers.get("X-Studio-Principal") !== owner.userId)
      return missing();
    const reply = (data: unknown): Response =>
      Response.json(data, {
        headers: { "Cache-Control": "private, no-store" },
      });
    if (request.method === "POST") {
      const value = librarySelectionSchema.safeParse(
        await request.json().catch(() => null),
      );
      if (!value.success)
        return new Response("Invalid selection", { status: 400 });
      if (!(await this.read(owner, value.data, request.signal)))
        return missing();
      return reply({ id: await this.contexts.save(owner, value.data) });
    }
    const [raw, ...extra] = new URL(request.url).searchParams.getAll("id");
    const id = z.uuid().safeParse(raw);
    if (!id.success || extra.length) return missing();
    const resolved = await this.current(owner, id.data, request.signal);
    return resolved
      ? reply({
          selection: resolved.selection,
          preview: resolved.preview,
          ...resolved.summary,
        })
      : missing();
  }
}
