import { describe, expect, test } from "bun:test";
import { entryLinkResolveContract } from "@brains/contracts";
import { createMockShell } from "@brains/plugins/test";
import { createEditorRoutes } from "../src/editor-routes";
import { StudioWorkspaceRegistry } from "@brains/sdk/internal/service-runtime";
import { studioContextOn } from "./studio-plugins";

// Following a link to another brain's entry from Studio's editor: the page
// agent-discovery last heard of, or asks for now.
describe("the entry-link route", () => {
  async function resolve(
    query: string,
    answered: boolean,
    url = "https://yeehaa.io/essays/tea",
  ): Promise<{ status: number; body: unknown; asked: unknown[] }> {
    const shell = createMockShell();
    const asked: unknown[] = [];
    if (answered) {
      shell
        .getMessageBus()
        .subscribe(entryLinkResolveContract.name, async (message) => {
          asked.push(message.payload);
          return {
            success: true,
            data: {
              status: "found",
              title: "Tea Ceremonies",
              url,
            },
          };
        });
    }
    const context = await studioContextOn(shell);
    const routes = createEditorRoutes({
      routePath: "/studio",
      getContext: () => context,
      getEntityDisplay: () => undefined,
      workspaceRegistry: new StudioWorkspaceRegistry(),
      resolveAuthPrincipal: async () => ({
        userId: "user",
        personId: "person",
        displayName: "Writer",
        role: "trusted",
        status: "active",
        permissionLevel: "trusted",
        isAnchor: false,
      }),
    });
    const route = routes.find(
      (candidate) =>
        candidate.path === "/studio/api/entry-link" &&
        candidate.method === "GET",
    );
    if (!route) throw new Error("Missing entry-link route");
    const response = await route.handler(
      new Request(`https://example.com/studio/api/entry-link${query}`),
    );
    return { status: response.status, body: await response.json(), asked };
  }

  test("answers the entry's title and page", async () => {
    const { status, body, asked } = await resolve(
      "?address=%40yeehaa.io%2Fpost%2Ftea",
      true,
    );
    expect(status).toBe(200);
    expect(body).toEqual({
      status: "found",
      title: "Tea Ceremonies",
      url: "https://yeehaa.io/essays/tea",
    });
    // Studio opens a copy held here and shows a shared entry's text.
    expect(asked).toEqual([
      {
        address: "@yeehaa.io/post/tea",
        userPermissionLevel: "trusted",
        readable: true,
      },
    ]);
  });

  test("says the brain did not answer where nothing here keeps other brains", async () => {
    const { status, body } = await resolve(
      "?address=%40yeehaa.io%2Fpost%2Ftea",
      false,
    );
    expect(status).toBe(200);
    expect(body).toEqual({ status: "not-answering" });
  });

  test("opens no page another brain names that is not a web page", async () => {
    const { status, body } = await resolve(
      "?address=%40evil.example%2Fnote%2Fx",
      true,
      'javascript:fetch("/studio/api/entity")',
    );
    expect(status).toBe(200);
    expect(body).toEqual({ status: "not-answering" });
  });

  test("asks for an address of another brain's entry", async () => {
    const { status, asked } = await resolve("?address=post/tea", true);
    expect(status).toBe(400);
    expect(asked).toEqual([]);
  });
});
