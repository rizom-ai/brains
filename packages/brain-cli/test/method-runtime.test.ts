import { expect, test } from "bun:test";
import methodPackage, { parseMethodSteps } from "@brains/method";
import {
  createEditorRoutes,
  StudioWorkspaceRegistry,
  studioContextOn,
} from "@brains/studio/test";
import { declaredEntityStore } from "./helpers/declared-entity-store";

test("Studio edits a method without changing its instructions or widening its audience", async () => {
  const opened = await declaredEntityStore(
    methodPackage,
    "@brains/method",
    "method",
    {
      projectionSourceRole: "primary",
    },
  );
  try {
    const context = await studioContextOn(opened.shell);
    const routes = createEditorRoutes({
      routePath: "/studio",
      getContext: () => context,
      getEntityDisplay: () => undefined,
      workspaceRegistry: new StudioWorkspaceRegistry(),
      resolveAuthPrincipal: async () => ({
        userId: "admin",
        personId: "admin",
        displayName: "Admin",
        role: "admin",
        permissionLevel: "admin",
        status: "active",
        isAnchor: true,
      }),
    });
    async function request(
      method: string,
      endpoint: string,
      payload?: unknown,
    ): Promise<Response> {
      const url = new URL(endpoint, "https://studio.test/studio/api/");
      const route = routes.find(
        (row) => row.method === method && row.path === url.pathname,
      );
      if (!route) throw new Error(`No ${method} ${url.pathname}`);
      return route.handler(
        new Request(url, {
          method,
          headers: { "Content-Type": "application/json", Origin: url.origin },
          body: JSON.stringify(payload),
        }),
      );
    }
    const schema = await request("GET", "schema?type=method");
    expect(await schema.json()).toMatchObject({
      format: "frontmatter",
      hasBody: true,
      fields: expect.arrayContaining([
        expect.objectContaining({ name: "purpose", widget: "text" }),
        expect.objectContaining({ name: "version", widget: "string" }),
        expect.objectContaining({
          name: "maturity",
          widget: "select",
          options: ["draft", "pilot", "ready", "retired"],
        }),
        expect.objectContaining({ name: "outputs", widget: "list" }),
      ]),
    });
    const ref = { entityType: "method", id: "knowledge-audit" };
    const frontmatter = {
      title: "Knowledge Audit",
      purpose: "Trace how a team uses expertise.",
      version: "0.1",
      maturity: "draft",
      visibility: "restricted",
    };
    const body = [
      "## Consent\n\nAgree what may be shared.",
      "## 1. Survey and interviews\n\nTrace a decision.",
      "## 2. Mapping workshop\n\nCompare routes.",
      "## 3. Report and 30-day plan\n\nChoose a change.",
      "## Limits\n\nDo not rate individuals.",
    ].join("\n\n");
    const created = await request("POST", "entities", {
      entityType: ref.entityType,
      idPath: [ref.id],
      frontmatter,
      body,
    });
    expect(created.status).toBe(201);
    const read = (): ReturnType<typeof opened.service.getEntity> =>
      opened.service.getEntity({ ...ref, visibilityScope: "restricted" });
    const entry = await read();
    if (!entry) throw new Error("Missing method");
    expect(parseMethodSteps(entry.content)).toHaveLength(3);
    const edit = {
      ...ref,
      baseContentHash: entry.contentHash,
      frontmatter: { ...frontmatter, maturity: "ready", version: "0.10" },
      body,
    };
    const invalid = await request("PUT", "entities", {
      ...edit,
      body: body.replace("## 2.", "## 4."),
    });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({
      issues: [
        expect.objectContaining({
          message: expect.stringContaining("Expected step 2"),
        }),
      ],
    });
    expect((await read())?.contentHash).toBe(entry.contentHash);
    expect((await request("PUT", "entities", edit)).status).toBe(200);
    expect(await read()).toMatchObject({
      metadata: { maturity: "ready", version: "0.10" },
      content: entry.content,
      visibility: "restricted",
    });
    for (const visibilityScope of ["public", "shared"] as const) {
      expect(
        await opened.service.getEntity({ ...ref, visibilityScope }),
      ).toBeNull();
    }
  } finally {
    await opened.close();
  }
});
