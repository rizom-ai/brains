/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { createMockAppInfo } from "@brains/plugins/test";
import { Holdings, OverviewPanel } from "../src/render/overview-panel";
import type { DashboardRenderInput } from "../src/render/types";

function input(): DashboardRenderInput {
  return {
    title: "Owner",
    baseUrl: "https://brain.test",
    character: { role: "", purpose: "", values: [] },
    profile: { name: "Owner" },
    appInfo: createMockAppInfo(),
    widgets: {},
  };
}

function wishesWidget(
  items: { id: string; title: string; count: number }[],
): DashboardRenderInput["widgets"] {
  return {
    "wishlist:top-wishes": {
      widget: {
        id: "top-wishes",
        pluginId: "wishlist",
        title: "Top Wishes",
        group: "knowledge",
        section: "secondary",
        priority: 30,
        rendererName: "DeclarativeOperatorWidget",
        visibility: "public",
      },
      data: {
        view: {
          blocks: [
            {
              type: "list",
              id: "wishes",
              empty: "No wishes yet.",
              items: items.map((item) => ({
                ...item,
                badges: [{ label: "critical", tone: "error" }],
              })),
            },
          ],
        },
      },
    },
  };
}

test("overview lists the top wishes by title and count, and nothing else of them", () => {
  const window = new Window();
  window.document.body.innerHTML = renderToStaticMarkup(
    <OverviewPanel
      input={{
        ...input(),
        widgets: wishesWidget([
          { id: "send-texts", title: "Send text messages", count: 3 },
          { id: "book-trains", title: "Book trains", count: 1 },
        ]),
      }}
    />,
  );
  const card = window.document.querySelector(".public-wishes-card");
  expect(card?.querySelector("h3")?.textContent).toBe("Top Wishes");
  expect(
    [...(card?.querySelectorAll("li") ?? [])].map((row) => row.textContent),
  ).toEqual(["Send text messages3 requests", "Book trains1 request"]);
});

test("overview leaves the wishes out while there are none", () => {
  expect(
    renderToStaticMarkup(
      <OverviewPanel input={{ ...input(), widgets: wishesWidget([]) }} />,
    ),
  ).not.toContain("Top Wishes");
});

test("overview preserves native public destinations, cross-source deduplication, URL safety, and the five-door limit", async () => {
  const data = input();
  data.appInfo = createMockAppInfo({
    interactions: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        kind: "human",
        pluginId: "dashboard",
        priority: 0,
        visibility: "public",
        status: "available",
      },
      {
        id: "chat",
        label: "Chat",
        href: "/ask",
        kind: "human",
        pluginId: "web-chat",
        priority: 1,
        visibility: "public",
        status: "available",
      },
      {
        id: "mcp",
        label: "Agent API",
        href: "/mcp",
        kind: "protocol",
        pluginId: "mcp",
        priority: 2,
        visibility: "public",
        status: "available",
      },
    ],
    endpoints: [
      {
        label: "Duplicate chat",
        url: "/ask",
        pluginId: "web-chat",
        priority: 1,
        visibility: "public",
      },
      {
        label: "Public site",
        url: "/site",
        pluginId: "site",
        priority: 2,
        visibility: "public",
      },
    ],
  });
  data.profile = {
    name: "Owner",
    website: "https://brain.test/site",
    email: "public@example.test",
    socialLinks: [
      { platform: "unsafe", url: "javascript:alert(1)" },
      { platform: "repeat", url: "https://brain.test/ask" },
      {
        platform: "network",
        url: "https://network.example/profile",
        label: "Network",
      },
      { platform: "overflow", url: "https://other.example/profile" },
    ],
  };
  const window = new Window();
  try {
    window.document.body.innerHTML = renderToStaticMarkup(
      <OverviewPanel input={data} />,
    );
    const panel = window.document.querySelector(".public-contact-card");
    if (!panel) throw new Error("Missing public contact panel");
    expect(
      [...panel.querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ).toEqual([
      "https://brain.test/ask",
      "https://brain.test/mcp",
      "https://brain.test/site",
      "mailto:public@example.test",
      "https://network.example/profile",
    ]);
    expect(
      panel
        .querySelector('li[data-kind="protocol"]')
        ?.getAttribute("data-tone"),
    ).toBe("secondary");
    expect(panel.textContent).not.toContain("Duplicate chat");
    expect(panel.innerHTML).not.toContain("javascript:");
    expect(panel.innerHTML).not.toContain("other.example");
  } finally {
    await window.happyDOM.abort();
  }
});

test("overview retains sorted positive counts, singular labels, and adds up the rest past four types", async () => {
  const data = input();
  data.appInfo = createMockAppInfo({
    entityCounts: [
      { entityType: "zero", count: 0 },
      { entityType: "note", count: 1 },
      { entityType: "post", count: 5 },
      { entityType: "link", count: 5 },
      { entityType: "topic", count: 2 },
      { entityType: "archive", count: 1 },
    ],
  });
  const window = new Window();
  try {
    window.document.body.innerHTML = renderToStaticMarkup(
      <Holdings input={data} />,
    );
    const ledger = window.document.querySelector(
      '.brain-holdings [data-stats-presentation="ledger"]',
    );
    if (!ledger) throw new Error("Missing public holdings ledger");
    expect(
      [...ledger.querySelectorAll("dt")].map((item) => item.textContent),
    ).toEqual(["Links", "Posts", "Topics", "2 more types"]);
    expect(
      [...ledger.querySelectorAll("dd")].map((item) => item.textContent),
    ).toEqual(["5", "5", "2", "2"]);
    expect(ledger.textContent).not.toContain("Zero");
    expect(renderToStaticMarkup(<OverviewPanel input={data} />)).not.toContain(
      "public-skills-card",
    );
  } finally {
    await window.happyDOM.abort();
  }
});

test("overview empty states and authored identity remain readable without scripts or invented links", () => {
  const data = input();
  data.title = "Owner <script>";
  data.profile = {
    name: "Owner",
    website: "javascript:alert(1)",
    email: "public@example.test\r\nBcc:other@example.test",
  };
  const html = renderToStaticMarkup(<OverviewPanel input={data} />);
  expect(html).toContain("No ways to connect yet.");
  expect(renderToStaticMarkup(<Holdings input={data} />)).toContain(
    "Nothing public yet.",
  );
  expect(html).toContain("Owner &lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).not.toMatch(/href="(?!#system)/);
  expect(html).not.toContain(" hidden");
});

test("the identity card's status follows the readiness the brain reports", async () => {
  const window = new Window();
  const status = (data: DashboardRenderInput): string | null => {
    window.document.body.innerHTML = renderToStaticMarkup(
      <OverviewPanel input={data} />,
    );
    const element = window.document.querySelector(".brain-about [data-tone]");
    return element
      ? `${element.getAttribute("data-tone")}: ${element.textContent}`
      : null;
  };
  const checkedAt = "2026-12-06T08:00:00.000Z";
  const data = input();

  data.readiness = {
    status: "ready",
    operationalStatus: "operational",
    checkedAt,
  };
  expect(status(data)).toBe("good: alive · public only");

  data.readiness = {
    status: "ready",
    operationalStatus: "degraded",
    checkedAt,
  };
  expect(status(data)).toBe("warn: degraded · public only");

  data.readiness = {
    status: "not_ready",
    operationalStatus: "degraded",
    checkedAt,
  };
  expect(status(data)).toBe("error: not ready · public only");

  delete data.readiness;
  expect(status(data)).toBe("neutral: status unknown · public only");
  await window.happyDOM.abort();
});

test("ways to connect lists only doors that are open now", async () => {
  const data = input();
  data.appInfo = createMockAppInfo({
    interactions: (["available", "disabled", "coming-soon"] as const).map(
      (status, priority) => ({
        id: `door-${status}`,
        label: `Door ${status}`,
        href: `/${status}`,
        kind: "human",
        pluginId: "test",
        priority,
        visibility: "public",
        status,
      }),
    ),
  });
  const window = new Window();
  try {
    window.document.body.innerHTML = renderToStaticMarkup(
      <OverviewPanel input={data} />,
    );
    const panel = window.document.querySelector(".public-contact-card");
    if (!panel) throw new Error("Missing public contact panel");
    expect(
      [...panel.querySelectorAll("a")].map((link) => link.getAttribute("href")),
    ).toEqual(["https://brain.test/available"]);
  } finally {
    await window.happyDOM.abort();
  }
});
