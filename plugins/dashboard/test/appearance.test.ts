import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import {
  dashboardAppearancePath,
  defaultDashboardAppearance,
} from "@brains/contracts/dashboard-appearance";
import {
  createPluginHarness,
  baseEntitySchema,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import { createTempDir } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  dashboardWidgetRegisterContract,
} from "@brains/plugins";
import { dashboardPlugin, type DashboardPlugin } from "./dashboard-plugins";

const origin = "http://brain";
const imagePath = `${dashboardAppearancePath}/image`;
const draft = {
  ...defaultDashboardAppearance,
  introduction: "The public garden",
};

describe("public Dashboard appearance", () => {
  let harness: ReturnType<typeof createPluginHarness>;
  let plugin: DashboardPlugin;
  let admin: string;
  beforeEach(async () => {
    harness = createPluginHarness({
      dataDir: await createTempDir("dashboard-appearance-"),
    });
    plugin = dashboardPlugin({ routePath: "/" });
    await harness.installPlugin(plugin);
    await harness.installPlugin(
      authServicePlugin({
        storageDir: await createTempDir("dashboard-owner-"),
      }),
    );
    const auth = authServiceOf(harness.getMockShell().getAuthRegistry());
    const session = await auth.createAuthSession();
    admin = session.cookie.split(";")[0] ?? session.cookie;
  });
  afterEach(async () => {
    await harness.reset();
  });

  async function request(
    path: string,
    cookie = "",
    body?: unknown,
    from = origin,
  ): Promise<Response> {
    const method = body === undefined ? "GET" : "POST";
    const route = plugin
      .getWebRoutes()
      .find(
        (route) => route.path === path.split("?")[0] && route.method === method,
      );
    if (!route) throw new Error(`Missing ${method} ${path}`);
    return route.handler(
      new Request(`${origin}${path}`, {
        method,
        headers: {
          Cookie: cookie,
          Origin: from,
          "Content-Type": "application/json",
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
    );
  }
  it("requires an admin even for reads, and rejects foreign origins and unrecognised fields", async () => {
    const auth = authServiceOf(harness.getMockShell().getAuthRegistry());
    const user = await auth.createUser({
      role: "trusted",
      displayName: "Member",
    });
    const { cookie } = await auth.createAuthSession(user.userId);
    for (const body of [undefined, draft]) {
      expect((await request(dashboardAppearancePath, "", body)).status).toBe(
        401,
      );
      expect(
        (await request(dashboardAppearancePath, cookie.split(";")[0], body))
          .status,
      ).toBe(403);
    }
    expect(
      (
        await request(
          dashboardAppearancePath,
          admin,
          draft,
          "https://other.test",
        )
      ).status,
    ).toBe(403);
    for (const patch of [
      { accent: "pine" },
      { css: "body{display:none}" },
      { introduction: "a".repeat(281) },
      { logoId: "https://other.test/a.png" },
      { featured: { skills: "not-public" } },
      { featured: { private: "not-allowed" } },
    ]) {
      expect(
        (await request(dashboardAppearancePath, admin, { ...draft, ...patch }))
          .status,
      ).toBe(400);
    }
  });
  it("keeps the editorial content and revision of a card saved with an accent", async () => {
    const store = harness.getMockShell().getRuntimeState().scoped({
      namespace: "brains.dashboard.appearance",
      schema: z.unknown(),
    });
    const saved = {
      ...draft,
      revision: 7,
      logoId: "garden",
      featured: { topics: "soil" },
    };
    await store.set("public-card", { ...saved, accent: "pine" });
    const view = await (await request(dashboardAppearancePath, admin)).json();
    expect(view.appearance).toEqual(saved);
    const html = await (await request("/")).text();
    expect(html).toContain(draft.introduction);
    expect(html).not.toContain("data-profile-accent");
    const edit = { ...draft, revision: 7 };
    expect((await request(dashboardAppearancePath, admin, edit)).status).toBe(
      200,
    );
    expect(await store.get("public-card")).toEqual({ ...edit, revision: 8 });
  });
  it("features only current public choices and falls back when one is withdrawn", async () => {
    const items = [
      { id: "plan", title: "Plan a meeting" },
      { id: "host", title: "Host a reading group" },
    ];
    await harness.sendMessage(dashboardWidgetRegisterContract.name, {
      id: "skills",
      pluginId: "agent-discovery",
      title: "Skills",
      group: "network",
      visibility: "public",
      rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
      dataProvider: async () => ({
        view: {
          blocks: [{ type: "list", id: "skills", empty: "No skills", items }],
        },
      }),
    });
    expect(
      await (await request(dashboardAppearancePath, admin)).json(),
    ).toMatchObject({
      choices: items.map((item) => ({ ...item, kind: "skills" })),
    });
    const save = await request(dashboardAppearancePath, admin, {
      ...draft,
      featured: { skills: "host" },
    });
    expect(save.status).toBe(200);
    expect(await (await request("/")).text()).toContain(
      'class="brain-quote" href="#skills-1">Host a reading group',
    );
    items.pop();
    const html = await (await request("/")).text();
    expect(html).not.toContain("Host a reading group");
    expect(html).toContain(
      'class="brain-quote" href="#skills-0">Plan a meeting',
    );
  });
  it("persists on this brain, rejects competing first and subsequent saves, and restores defaults", async () => {
    const get = async (): Promise<unknown> =>
      (await request(dashboardAppearancePath, admin)).json();
    expect(await get()).toMatchObject({
      appearance: defaultDashboardAppearance,
      href: "/?view=public",
    });
    for (const revision of [0, 1]) {
      const write = (): Promise<Response> =>
        request(dashboardAppearancePath, admin, { ...draft, revision });
      const results = await Promise.all([write(), write()]);
      expect(results.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      expect(await get()).toMatchObject({
        appearance: { ...draft, revision: revision + 1 },
      });
    }
    const html = await (await request("/")).text();
    expect(html).not.toContain("data-profile-accent");
    expect(html).toContain(draft.introduction);
    expect(
      (
        await request(dashboardAppearancePath, admin, {
          ...defaultDashboardAppearance,
          revision: 2,
        })
      ).status,
    ).toBe(200);
    expect(await (await request("/")).text()).not.toContain(draft.introduction);
  });
  it("can only serve a selected public image, and rechecks visibility on the page and byte routes", async () => {
    harness
      .getEntityRegistry()
      .registerEntityType(
        "image",
        baseEntitySchema,
        createTestEntityAdapter("image"),
      );
    const service = harness.getEntityService();
    const image = {
      entityType: "image",
      id: "garden",
      created: "2026-01-01T00:00:00.000Z",
      updated: "2026-01-01T00:00:00.000Z",
      metadata: { mediaType: "image/png" },
      content: (await service.stageAsset(new TextEncoder().encode("abc"))).ref,
    };
    await service.createEntity({ entity: { ...image, visibility: "public" } });
    await service.createEntity({
      entity: { ...image, id: "members-only", visibility: "shared" },
    });
    const save = (logoId: string): Promise<Response> =>
      request(dashboardAppearancePath, admin, { ...draft, logoId });
    expect((await save("members-only")).status).toBe(400);
    expect((await save("garden")).status).toBe(200);
    const url = `${imagePath}?slot=logo&revision=1`;
    const response = await request(url);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("abc");
    expect((await request(`${imagePath}?slot=cover&revision=1`)).status).toBe(
      404,
    );
    expect((await request(`${imagePath}?slot=logo&revision=0`)).status).toBe(
      404,
    );
    expect(await (await request("/")).text()).toContain(
      `${imagePath}?slot=logo`,
    );
    await service.updateEntity({
      entity: { ...image, contentHash: "", visibility: "restricted" },
    });
    expect((await request(url)).status).toBe(404);
    expect(await (await request("/")).text()).not.toContain(imagePath);
  });
});
