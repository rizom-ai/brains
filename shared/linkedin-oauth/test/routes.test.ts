import { describe, expect, it } from "bun:test";
import type { AuthPrincipal } from "@brains/contracts";
import { createSilentLogger } from "@brains/test-utils";
import {
  createOAuthRoutes,
  createOAuthStates,
  LinkedInOAuthClient,
  PUBLISHING_SCOPES,
  type LinkedInToken,
} from "../src";

const paths = {
  start: "/linkedin/publishing/oauth/start",
  callback: "/linkedin/publishing/oauth/callback",
  brokerReturn: "/linkedin/publishing/oauth/broker/return",
};

const anchor: AuthPrincipal = {
  userId: "anchor-1",
  personId: "person-1",
  displayName: "Ada",
  role: "admin",
  status: "active",
  permissionLevel: "admin",
  isAnchor: true,
};

function routesWith(session: AuthPrincipal | undefined): {
  routes: ReturnType<typeof createOAuthRoutes>;
  saved: { userId: string; token: LinkedInToken }[];
} {
  const saved: { userId: string; token: LinkedInToken }[] = [];
  const oauth = new LinkedInOAuthClient(
    {
      clientId: "client-1",
      clientSecret: "secret-1",
      redirectUri: `https://brain.example${paths.callback}`,
      scopes: PUBLISHING_SCOPES,
    },
    async () =>
      Response.json({
        access_token: "member-token",
        expires_in: 60,
        scope: "openid,profile,w_member_social",
      }),
  );
  const routes = createOAuthRoutes({
    paths,
    mode: { kind: "direct", oauth: async () => oauth },
    states: createOAuthStates(),
    connections: {
      save: async (userId, token): Promise<void> => {
        saved.push({ userId, token });
      },
    },
    resolveSession: async () => session,
    workspaceUrl: () => "/studio/linkedin-publishing",
    now: () => 0,
    logger: createSilentLogger(),
  });
  return { routes, saved };
}

function handler(
  routes: ReturnType<typeof createOAuthRoutes>,
  path: string,
): (request: Request) => Promise<Response> {
  const route = routes.find((candidate) => candidate.path === path);
  if (!route) throw new Error(`No route at ${path}`);
  return async (request) => route.handler(request);
}

describe("createOAuthRoutes", () => {
  it("serves start and callback at the paths it is given", () => {
    const { routes } = routesWith(anchor);

    expect(routes.map(({ path, method }) => [path, method])).toEqual([
      [paths.start, "GET"],
      [paths.callback, "GET"],
    ]);
  });

  it("lets only the Anchor start a connection", async () => {
    const admin = { ...anchor, isAnchor: false };

    const refused = await handler(
      routesWith(admin).routes,
      paths.start,
    )(new Request(`https://brain.example${paths.start}`));

    expect(refused.status).toBe(403);
  });

  it("saves the token for the Anchor who started, and sends back no token", async () => {
    const { routes, saved } = routesWith(anchor);
    const started = await handler(
      routes,
      paths.start,
    )(new Request(`https://brain.example${paths.start}`));
    const consent = new URL(started.headers.get("Location") ?? "");
    const state = consent.searchParams.get("state") ?? "";

    const returned = await handler(
      routes,
      paths.callback,
    )(
      new Request(
        `https://brain.example${paths.callback}?code=code-1&state=${state}`,
      ),
    );

    expect(consent.searchParams.get("scope")).toBe(
      "openid profile w_member_social",
    );
    expect(saved).toEqual([
      {
        userId: "anchor-1",
        token: {
          accessToken: "member-token",
          expiresAt: "1970-01-01T00:01:00.000Z",
        },
      },
    ]);
    expect(returned.headers.get("Location")).toBe(
      "/studio/linkedin-publishing?connection=connected",
    );
    expect(await returned.text()).not.toContain("member-token");
  });
});
