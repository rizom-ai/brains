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
function shown(
  needsYouCount: number,
  listed: number,
  options: {
    role?: "trusted" | "admin";
    drafts?: StudioNoteDrafts;
    noPublic?: boolean;
    chatApiPath?: string;
  } = {},
): string {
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
        <NoteDraftContext.Provider
          value={options.drafts ?? new StudioNoteDrafts()}
        >
          <StudioHomeView
            role={options.role ?? "admin"}
            noPublicNotes={options.noPublic}
            chatApiPath={options.chatApiPath}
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
  expect(home).not.toContain("Try a note");
});

it("offers practice on empty Home without offering a question when Chat is absent", () => {
  const home = shown(0, 0);
  expect(home).toContain("Try a note");
  expect(home).toContain("Dismiss");
  expect(home).not.toContain("Try a question");
  expect(home).not.toContain("Ask in Chat");
});

it("waits for conversation history before offering practice", () => {
  const home = shown(0, 0, { chatApiPath: "/api/chat" });
  expect(home).toContain("Ask in Chat");
  expect(home).not.toContain("Try a note");
});

it("explains draft sync before a question leaves Home for Chat", () => {
  const drafts = new StudioNoteDrafts();
  drafts.updateHome({ text: "When is the next meeting?" });
  const notice =
    "Ask in Chat can sync a copy to your account before you send it.";
  expect(shown(0, 0, { drafts, chatApiPath: "/api/chat" })).toContain(notice);
  expect(shown(0, 0, { drafts })).not.toContain(notice);
  expect(shown(0, 0, { chatApiPath: "/api/chat" })).not.toContain(notice);
});

it("explains public reach before Save and suggests Restricted only to admins", () => {
  const drafts = new StudioNoteDrafts();
  drafts.updateHome({ text: "A thought" });
  const admin = shown(0, 0, { drafts });
  expect(admin).toContain("Everyone can read this note once you save it.");
  expect(admin).toContain("Choose Restricted for admins only.");
  expect(admin.indexOf("Choose Restricted for admins only.")).toBeLessThan(
    admin.indexOf("Save public note"),
  );
  expect(admin).toContain("until you reload or close it");
  expect(admin).not.toContain("Try a note");
  const trusted = shown(0, 0, { drafts, role: "trusted" });
  expect(trusted).toContain("Everyone can read");
  expect(trusted).not.toContain("Restricted");
});

it("keeps a shared default and excludes Public where the instance disallows it", () => {
  const drafts = new StudioNoteDrafts("shared");
  drafts.updateHome({ text: "Private meeting" });
  const shared = shown(0, 0, { drafts, noPublic: true });
  expect(shared).toContain("Save shared note");
  expect(shared).not.toContain("Everyone");
  expect(shared).not.toContain("Save public note");
  expect(shared).toContain("Restricted · Admins only");
  expect(drafts.readHome().visibility).toBe("shared");
  drafts.updateHome({ visibility: "public" });
  const stale = shown(0, 0, { drafts, noPublic: true });
  expect(stale).toContain("Choose who can read");
  expect(stale).not.toContain("Save public note");
});
