import { describe, expect, it } from "bun:test";
import { createChatApiPaths } from "@brains/contracts/chat";
import type { WebRouteDefinition } from "@brains/plugins";
import { createWebChatRoutes } from "../src/web-routes";

const ok = (): Promise<Response> => Promise.resolve(new Response("ok"));

function routesBelow(apiPath: string): WebRouteDefinition[] {
  return createWebChatRoutes({
    routePath: "/ask",
    apiPath,
    handlers: {
      handleChatPage: ok,
      handleChatRequest: ok,
      handleRemoteAgentChatRequest: ok,
      handleRemoteAgentConfirmRequest: ok,
      handleActionRequest: ok,
      handleContinuityRequest: ok,
      handleSessionsRequest: ok,
      handleBranchSessionRequest: ok,
      handleDeleteSessionRequest: ok,
      handleRenameSessionRequest: ok,
      handleArchiveSessionRequest: ok,
      handleReadersRequest: ok,
      handleShareRequest: ok,
      handleMessagesRequest: ok,
      handleContextSessionRequest: ok,
      handleArtifactAttachmentRequest: ok,
      handleJobStatusRequest: ok,
      handleUploadRequest: ok,
      handleUploadDownloadRequest: ok,
    },
  });
}

describe("Web Chat public API routes", () => {
  it("registers every headless Chat operation below the configured API path", () => {
    const apiPath = "/custom/chat-api";
    const paths = createChatApiPaths(apiPath);
    const routes = routesBelow(apiPath);
    const registered = new Set(routes.map((route) => route.path));

    expect(registered).toContain(paths.stream);
    expect(registered).toContain(paths.actions);
    expect(registered).toContain(paths.sessions);
    expect(registered).toContain(paths.sessionArchive);
    expect(registered).toContain(paths.sessionSharing);
    expect(registered).toContain(paths.messages);
    expect(registered).toContain(paths.uploads);
    expect(registered).toContain(paths.contextSessions);
    expect(registered).toContain(paths.documentAttachments);
    expect(registered).toContain(paths.imageAttachments);
    expect(registered).toContain(paths.videoAttachments);
    expect(registered).toContain(paths.jobStatus);
    expect(registered).not.toContain("/api/chat/sessions");
  });

  describe("writes that carry cookies", () => {
    const paths = createChatApiPaths("/api/chat");
    const routes = routesBelow("/api/chat");
    const name = (route: WebRouteDefinition): string =>
      `${route.method} ${route.path}`;
    const writes = routes.filter((route) => route.method !== "GET");
    // The writes whose request is not a JSON body.
    const otherBodies = new Set([
      `DELETE ${paths.sessions}`,
      `PUT ${paths.sessionArchive}`,
      `POST ${paths.uploads}`,
    ]);
    const jsonWrites = writes.filter((route) => !otherBodies.has(name(route)));
    const send = async (
      route: WebRouteDefinition,
      headers: Record<string, string>,
    ): Promise<number> =>
      (
        await route.handler(
          new Request(`http://brain.internal:8080${route.path}`, {
            ...(route.method ? { method: route.method } : {}),
            headers: {
              "X-Forwarded-Host": "brain.example.com",
              "X-Forwarded-Proto": "https",
              ...headers,
            },
          }),
        )
      ).status;
    const cookie = { Cookie: "__Host-brains_auth_session=session-token" };
    const json = { "Content-Type": "application/json" };
    const own = { Origin: "https://brain.example.com" };

    it("covers every write the interface serves", () => {
      expect(writes.map(name).sort()).toEqual(
        [
          "POST /api/chat",
          "POST /api/chat/actions",
          "POST /api/chat/continuity",
          "POST /api/chat/sessions",
          "DELETE /api/chat/sessions",
          "PUT /api/chat/sessions",
          "PUT /api/chat/sessions/archive",
          "PUT /api/chat/sessions/sharing",
          "POST /api/chat/context-sessions",
          "POST /api/chat/uploads",
          "POST /api/agent/chat",
          "POST /api/agent/chat/confirm",
        ].sort(),
      );
    });

    it.each(writes.map((route) => [name(route), route] as const))(
      "refuses %s from a sibling subdomain",
      async (_name, route) => {
        expect(
          await send(route, {
            ...cookie,
            ...json,
            Origin: "https://evil.example.com",
          }),
        ).toBe(403);
      },
    );

    it.each(writes.map((route) => [name(route), route] as const))(
      "refuses %s when no origin is named",
      async (_name, route) => {
        expect(await send(route, { ...cookie, ...json })).toBe(403);
      },
    );

    it.each(writes.map((route) => [name(route), route] as const))(
      "serves %s from the brain's own origin",
      async (_name, route) => {
        expect(await send(route, { ...cookie, ...json, ...own })).toBe(200);
      },
    );

    it.each(jsonWrites.map((route) => [name(route), route] as const))(
      "refuses %s when its body is not declared JSON",
      async (_name, route) => {
        expect(
          await send(route, {
            ...cookie,
            ...own,
            "Content-Type": "text/plain",
          }),
        ).toBe(415);
      },
    );

    it.each(
      writes
        .filter((route) => otherBodies.has(name(route)))
        .map((route) => [name(route), route] as const),
    )(
      "serves %s from its own origin whatever its body",
      async (_name, route) => {
        expect(await send(route, { ...cookie, ...own })).toBe(200);
      },
    );

    it.each(writes.map((route) => [name(route), route] as const))(
      "leaves %s without cookies to its handler",
      async (_name, route) => {
        expect(
          await send(route, {
            Authorization: "Bearer token",
            Origin: "https://elsewhere.example",
          }),
        ).toBe(200);
      },
    );

    it("leaves reads alone", async () => {
      const reads = routes.filter((route) => route.method === "GET");
      const statuses = await Promise.all(
        reads.map((route) => send(route, cookie)),
      );
      expect(statuses).toEqual(reads.map(() => 200));
    });
  });
});
