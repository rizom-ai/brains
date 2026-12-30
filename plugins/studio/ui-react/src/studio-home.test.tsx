/** @jsxImportSource react */
import { QueryClientProvider } from "@tanstack/react-query";
import { expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { StudioHome } from "../../src/home-contract";
import { StudioApi } from "./api";
import { createStudioQueryClient } from "./query-client";
import { StudioApiProvider } from "./studio-api-context";
import { StudioHomeView } from "./studio-home";
import { NoteDraftContext, StudioNoteDrafts } from "./studio-note-drafts";

const history = { label: "History", href: "/studio/history" };

/** Home as it reads with this many things waiting, of which it lists some. */
function shown(needsYouCount: number, listed: number): string {
  const home: StudioHome = {
    now: "2026-07-11T10:00:00Z",
    needsYouCount,
    needsYou: Array.from({ length: listed }, (_, index) => ({
      id: `job:${index}`,
      title: `Build ${index} failed`,
      severity: "error",
      source: "Jobs",
    })),
    drafts: [],
    published: [],
    status: { tone: "good", text: "Ready", history },
  };
  const client = createStudioQueryClient();
  client.setQueryData(["studio", "home"], home);
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <StudioApiProvider api={new StudioApi({ basePath: "/studio" })}>
        <NoteDraftContext.Provider value={new StudioNoteDrafts()}>
          <StudioHomeView
            role="admin"
            onAsk={(): void => {}}
            onNavigate={(): void => {}}
          />
        </NoteDraftContext.Provider>
      </StudioApiProvider>
    </QueryClientProvider>,
  ).replace(/<[^>]+>/g, "|");
}

it("counts everything that needs the person, also what Home has no line for", () => {
  const home = shown(71, 50);

  expect(home).toContain("71 things need you.");
  expect(home).toMatch(/Needs you\|+71\|/);
});
