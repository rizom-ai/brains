import {
  dashboardAppearancePath,
  dashboardAppearanceSchema,
  defaultDashboardAppearance,
  type DashboardAppearance,
  type DashboardChoice,
} from "@brains/contracts/dashboard-appearance";
import {
  createArtifactResponse,
  requireSameOriginJson,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import type {
  ClassRuntimeStateStore,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { DashboardArtwork } from "./render/types";

const key = "public-card";
const imagePath = `${dashboardAppearancePath}/image`;
const json = (body: unknown, status = 200): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

type Store = Pick<
  ClassRuntimeStateStore<DashboardAppearance>,
  "get" | "setIfNotExists" | "compareAndSet"
>;

/** The Dashboard owns this setting. It never writes the site's theme or the
 * underlying profile, and never promotes an image to public visibility. */
export class DashboardAppearanceService {
  private readonly runtime: ServiceRuntime;
  private readonly store: Store;
  private readonly path: string;

  private readonly choices: (signal: AbortSignal) => Promise<DashboardChoice[]>;

  constructor(
    runtime: ServiceRuntime,
    store: Store,
    path: string,
    choices: (signal: AbortSignal) => Promise<DashboardChoice[]>,
  ) {
    this.choices = choices;
    this.runtime = runtime;
    this.store = store;
    this.path = path;
  }

  private async image(id: string | null): Promise<BaseEntity | null> {
    if (!id || !this.runtime.entityReads.hasEntityType("image")) return null;
    return this.runtime.entityReads.getEntityRaw({
      entityType: "image",
      id,
      visibilityScope: "public",
    });
  }

  async artwork(): Promise<DashboardArtwork | undefined> {
    const saved = await this.store.get(key);
    if (!saved) return undefined;
    const [logo, cover] = await Promise.all([
      this.image(saved.logoId),
      this.image(saved.coverId),
    ]);
    const src = (slot: string): string =>
      `${imagePath}?slot=${slot}&revision=${saved.revision}`;
    return {
      accent: saved.accent,
      introduction: saved.introduction,
      featured: saved.featured,
      ...(logo ? { logo: src("logo") } : {}),
      ...(cover ? { cover: src("cover") } : {}),
    };
  }

  private async serveImage(request: Request): Promise<Response> {
    const params = new URL(request.url).searchParams;
    const slot = params.get("slot");
    const saved = await this.store.get(key);
    const missing = (): Response => json({ error: "Image unavailable" }, 404);
    if (!saved || params.get("revision") !== String(saved.revision))
      return missing();
    // Re-check the public scope on every request, including old open pages.
    const entity = await this.image(
      slot === "logo" ? saved.logoId : slot === "cover" ? saved.coverId : null,
    );
    if (!entity) return missing();
    const response = await createArtifactResponse(this.runtime.entityReads, {
      entityType: "image",
      entity,
      id: entity.id,
      disposition: "inline",
    });
    if (!response) return missing();
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  private async settings(request: Request): Promise<Response> {
    const principal = await this.runtime.auth()?.resolveSession(request);
    if (principal?.permissionLevel !== "admin")
      return json({ error: "Admin access required" }, principal ? 403 : 401);
    if (request.method === "POST") {
      const denied = requireSameOriginJson(request);
      if (denied) return denied;
    }
    const [current, choices] = await Promise.all([
      this.store.get(key),
      this.choices(request.signal),
    ]);
    let appearance = current ?? defaultDashboardAppearance;
    if (request.method === "POST") {
      const result = dashboardAppearanceSchema.safeParse(
        await request.json().catch(() => null),
      );
      if (!result.success)
        return json({ error: "Invalid appearance settings" }, 400);
      const draft = result.data;
      const conflict = (): Response =>
        json(
          {
            error:
              "Appearance changed in another tab. Reload to review the latest version.",
          },
          409,
        );
      if (draft.revision !== appearance.revision) return conflict();
      for (const [kind, id] of Object.entries(draft.featured ?? {})) {
        if (!choices.some((option) => option.kind === kind && option.id === id))
          return json({ error: "Choose a record that is still public." }, 400);
      }
      for (const id of [draft.logoId, draft.coverId]) {
        if (id && !(await this.image(id)))
          return json(
            { error: "Choose an image that is still public, or remove it." },
            400,
          );
      }
      appearance = {
        ...draft,
        introduction: draft.introduction.trim(),
        revision: draft.revision + 1,
      };
      const written = current
        ? await this.store.compareAndSet(key, current, appearance)
        : await this.store.setIfNotExists(key, appearance);
      if (!written) return conflict();
    }
    const profile = this.runtime.identity.getProfile();
    return json({
      appearance,
      choices,
      title: profile.name || "Public Brain",
      description: profile.description ?? "",
      href: `${this.path}?view=public`,
    });
  }

  routes(): WebRouteDefinition[] {
    return [
      {
        path: dashboardAppearancePath,
        method: "GET",
        public: true,
        handler: (request) => this.settings(request),
      },
      {
        path: dashboardAppearancePath,
        method: "POST",
        public: true,
        handler: (request) => this.settings(request),
      },
      {
        path: imagePath,
        method: "GET",
        public: true,
        handler: (request) => this.serveImage(request),
      },
    ];
  }
}
