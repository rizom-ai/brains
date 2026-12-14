import { expect, it } from "bun:test";
import type { ConnectionType } from "@brains/contracts/owner-connection";
import { ownerRoutes, ownerSurfaces } from "../src/internal/owner-connection";
import { createMockAuthBackend } from "../src/test/mock-auth-backend";
const calendar: ConnectionType = {
  kind: "connection",
  id: "calendar",
  title: "Calendar",
  description: "Read events.",
  guidance: "Enter a token.",
  group: "Planning",
  limit: 2,
  fields: [
    { key: "token", label: "Key", kind: "secret" },
    { key: "folder", label: "Calendar", kind: "text" },
  ],
};
const runtime = {
  auth: (): ReturnType<typeof createMockAuthBackend> =>
    createMockAuthBackend({
      resolveSession: async () => ({
        userId: "admin",
        displayName: "Admin",
        personId: "person",
        status: "active",
        permissionLevel: "admin",
        role: "admin",
        isAnchor: true,
      }),
    }),
};
it("discovers private route pairs without a provider list, never a different plugin's POST or a lookalike path", () => {
  const routes = ownerRoutes(runtime, calendar, async () => new Response()).map(
    (definition) => ({
      pluginId: "events",
      definition,
      fullPath: definition.path,
    }),
  );
  expect(ownerSurfaces(routes)).toEqual([calendar]);
  expect(ownerSurfaces(routes.slice(0, 1))).toEqual([]);
  expect(
    ownerSurfaces(
      routes.map((r) =>
        r.definition.method === "POST" ? { ...r, pluginId: "other" } : r,
      ),
    ),
  ).toEqual([]);
  expect(
    ownerSurfaces(
      routes.map((r) => ({ ...r, fullPath: "/api/connections/other" })),
    ),
  ).toEqual([]);
  expect(
    ownerSurfaces(
      routes.map((r) => ({
        ...r,
        definition: {
          ...r.definition,
          handler: (): Response => new Response(),
        },
      })),
    ),
  ).toEqual([]);
  for (const extra of [
    { id: "../evil" },
    { url: "https://example.org" },
    { fields: [...calendar.fields, ...calendar.fields] },
  ])
    expect(() =>
      ownerRoutes(
        runtime,
        { ...calendar, ...extra },
        async () => new Response(),
      ),
    ).toThrow();
});
it("refuses secret and undeclared defaults before responding to an admin", async () => {
  for (const key of ["token", "unexpected", "folder"]) {
    const [get] = ownerRoutes(runtime, calendar, async () =>
      Response.json({
        management: "owner",
        revision: 1,
        instances: [
          {
            id: "one",
            state: "saved",
            identity: "Test",
            values: { [key]: "synthetic-only" },
          },
        ],
      }),
    );
    if (!get) throw new Error("Missing GET");
    const response = await get.handler(
      new Request(`https://example.org${get.path}`),
    );
    expect(response.status).toBe(key === "folder" ? 200 : 503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.text()).includes("synthetic-only")).toBe(
      key === "folder",
    );
  }
});
