/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { installDomGlobals } from "@brains/test-utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { untilIdle } from "../../test/fixtures/settled";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import {
  CollectionMembersList,
  StudioCollectionMembers,
} from "./studio-collection-members";

const harbor = {
  id: "harbor",
  entityType: "post",
  frontmatter: { title: "Harbor" },
  displayTitle: "Harbor",
  updated: "2026-11-02T00:00:00.000Z",
};

function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (element) => element.textContent === label,
  );
  if (!found) throw new Error(`Missing ${label}`);
  return found;
}

async function withMembers(
  api: StudioApi,
  check: (
    render: (principal: string) => Promise<void>,
    settle: () => Promise<void>,
  ) => Promise<void>,
): Promise<void> {
  const window = new Window({ url: "https://studio.test/studio" });
  const restore = installDomGlobals(window);
  const container = document.body.appendChild(document.createElement("div"));
  container.setAttribute("data-studio-root", "");
  const root = createRoot(container);
  const client = createStudioQueryClient();
  const render = async (principal: string): Promise<void> => {
    container.setAttribute("data-studio-principal-id", principal);
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <StudioApiProvider api={api}>
            <StudioCollectionMembers
              entityType="series"
              entityId="cities"
              onOpen={() => {}}
            />
          </StudioApiProvider>
        </QueryClientProvider>,
      ),
    );
  };
  try {
    await check(render, () => untilIdle(() => client.isFetching() > 0));
  } finally {
    await act(async () => root.unmount());
    client.clear();
    await window.happyDOM.close();
    restore();
  }
}

// An opened series or topic lists the entries it holds, each a link.
describe("a collection's members", () => {
  it("names how many it holds and links each one", () => {
    const html = renderToStaticMarkup(
      <CollectionMembersList
        page={{ count: 1, label: "1 post", total: 1, entities: [harbor] }}
        offset={0}
        onPage={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(html).toContain("Members");
    expect(html).toContain("1 post");
    expect(html).toMatch(/<a href="[^"]*\/entities\/post\/harbor"[^>]*>/);
    expect(html).toContain("Harbor");
    expect(html).not.toContain("<nav");
  });

  it("says so when it holds nothing yet", () => {
    const html = renderToStaticMarkup(
      <CollectionMembersList
        page={{ count: 0, label: "No posts", total: 0, entities: [] }}
        offset={0}
        onPage={() => {}}
        onOpen={() => {}}
      />,
    );
    expect(html).toContain("No posts yet.");
    expect(html).toContain('role="status"');
    expect(html).not.toContain("<a ");
  });

  it("loads, retries a failed page and moves in both directions", async () => {
    const first = Promise.withResolvers<Response>();
    const offsets: number[] = [];
    const posts = Array.from({ length: 51 }, (_, i) => ({
      ...harbor,
      id: String(i),
      displayTitle: `Post ${i + 1}`,
    }));
    const page = (offset: number): Response =>
      Response.json({
        count: posts.length,
        label: `${posts.length} posts`,
        total: posts.length,
        entities: posts.slice(offset, offset + 50),
      });
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (input): Promise<Response> => {
        const url = new URL(String(input), "https://studio.test");
        const offset = Number(url.searchParams.get("offset"));
        offsets.push(offset);
        if (offsets.length === 1) return first.promise;
        if (offsets.length === 2) return new Response(null, { status: 503 });
        return page(offset);
      },
    });
    const rows = (): number => document.querySelectorAll("a").length;
    await withMembers(api, async (render, settle) => {
      await render("alice");
      expect(document.querySelector('[role="status"]')?.textContent).toBe(
        "Loading members…",
      );
      await act(async () => first.resolve(page(0)));
      await settle();
      expect(rows()).toBe(50);
      expect(button("Previous").disabled).toBe(true);
      await act(async () => button("Next").click());
      await settle();
      expect(document.querySelector('[role="alert"]')).not.toBeNull();
      expect(rows()).toBe(0);
      await act(async () => button("Retry").click());
      await settle();
      expect(rows()).toBe(1);
      expect(document.querySelector("a span")?.textContent).toBe("51");
      expect(document.querySelector("nav")?.textContent).toContain(
        "51–51 of 51",
      );
      expect(button("Next").disabled).toBe(true);
      await act(async () => button("Previous").click());
      await settle();
      expect(rows()).toBe(50);
      expect(document.activeElement?.id).toBe("studio-collection-members");
      expect(offsets).toEqual([0, 50, 50, 0]);

      // The final item is removed after viewing page one.
      posts.pop();
      await act(async () => button("Next").click());
      await settle();
      expect(rows()).toBe(50);
      expect(document.querySelector("nav")).toBeNull();
      expect(offsets.slice(-2)).toEqual([50, 0]);
    });
  });

  it("never shows a previous reader's cached page while a new reader waits", async () => {
    const next = Promise.withResolvers<Response>();
    let calls = 0;
    const api = new StudioApi({
      basePath: "/studio",
      fetch: async (): Promise<Response> => {
        calls += 1;
        if (calls > 1) return next.promise;
        return Response.json({
          count: 1,
          label: "1 post",
          total: 1,
          entities: [harbor],
        });
      },
    });
    await withMembers(api, async (render, settle) => {
      await render("alice");
      await settle();
      expect(document.querySelector("a")?.textContent).toContain("Harbor");
      await render("bob");
      expect(document.querySelector("a")).toBeNull();
      expect(document.body.textContent).toContain("Loading members…");
      await act(async () =>
        next.resolve(
          Response.json({
            count: 0,
            label: "No posts",
            total: 0,
            entities: [],
          }),
        ),
      );
      await settle();
      expect(document.body.textContent).toContain("No posts yet.");
      expect(calls).toBe(2);
    });
  });
});
