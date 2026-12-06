/** @jsxImportSource react */
import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { createMockAppInfo } from "@brains/plugins/test";
import { SystemPanel } from "../src/render/system-panel";
import type { DashboardRenderInput } from "../src/render/types";
import type { ComponentProps } from "react";

function input(): DashboardRenderInput {
  return {
    title: "Owner",
    baseUrl: "https://brain.test",
    dashboardPath: "/console",
    character: { role: "", purpose: "", values: [] },
    profile: { name: "Owner" },
    appInfo: createMockAppInfo({
      entities: 0,
      uptime: 90061,
      version: "1.2.3-exact",
      embeddings: 54321,
      daemons: [
        {
          name: "Private daemon",
          pluginId: "private-daemon",
          status: "running",
        },
      ],
    }),
    widgets: {},
    readiness: {
      status: "ready",
      operationalStatus: "operational",
      checkedAt: "2026-09-08T12:30:00.000Z",
    },
  };
}
function render(
  data: DashboardRenderInput,
  overrides: Partial<ComponentProps<typeof SystemPanel>> = {},
): string {
  return renderToStaticMarkup(
    <SystemPanel
      input={data}
      now={new Date("2026-09-08T12:34:56.789Z")}
      knowledgeMapPoints={0}
      knowledgeMapZones={0}
      hasKnowledgeMap={false}
      hasNetworkMap={false}
      networkCount={0}
      {...overrides}
    />,
  );
}

test("System reference facts preserve exact time, zero counts, uptime, waiting maps, and public-only metadata without enhancement", async () => {
  const window = new Window();
  try {
    const html = render(input());
    window.document.body.innerHTML = html;
    const doc = window.document;
    expect(doc.querySelector("#system")?.getAttribute("aria-labelledby")).toBe(
      "dashboard-tab-system",
    );
    expect(doc.querySelectorAll("article")).toHaveLength(7);
    expect(doc.querySelector('[data-status-summary="good"]')).not.toBeNull();
    expect(doc.querySelector('[role="img"]')?.getAttribute("aria-label")).toBe(
      "Public semantic projection is waiting for data",
    );
    expect(
      [...doc.querySelectorAll("ol li")].map((item) =>
        item.getAttribute("data-complete"),
      ),
    ).toEqual(["false", "false"]);
    expect(
      [...doc.querySelectorAll("tbody th strong")].map(
        (item) => item.textContent,
      ),
    ).toEqual([
      "runtime-readiness",
      "public-card-render",
      "knowledge-map-refresh",
      "agent-proximity-scan",
    ]);
    expect(
      [...doc.querySelectorAll("tbody tr")].map((item) =>
        item.getAttribute("data-tone"),
      ),
    ).toEqual(["good", "good", "warn", "warn"]);
    expect(
      [...doc.querySelectorAll("tbody td:first-of-type")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["2026-09-08 12:30", "now", "", ""]);
    expect(
      doc
        .querySelector("tbody td:first-of-type time")
        ?.getAttribute("datetime"),
    ).toBe("2026-09-08T12:30:00.000Z");
    expect(
      doc.querySelectorAll('[data-facts-presentation="reference"]'),
    ).toHaveLength(2);
    expect(doc.querySelectorAll("aside article")).toHaveLength(3);
    expect(
      [...doc.querySelectorAll(".system-content-card dd")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["Waiting", "Waiting", "0"]);
    expect(
      [...doc.querySelectorAll(".system-runtime-card dd")]
        .slice(0, 4)
        .map((item) => item.textContent),
    ).toEqual(["v1.2.3-exact", "1d 01h 01m", "0 public", "1/1 online"]);
    expect(
      doc.querySelector(".system-runtime-card time")?.getAttribute("datetime"),
    ).toBe("2026-09-08T12:34:56.789Z");
    expect(doc.querySelector(".system-surfaces-card li")?.textContent).toBe(
      "DashboardOnline",
    );
    expect(doc.querySelector(".system-surfaces-card a")).toBeNull();
    expect(html).toContain("All public systems operational");
    expect(html).not.toContain("Private daemon");
    expect(html).not.toContain("54321");
    expect(html).not.toContain("system-kv");
  } finally {
    await window.happyDOM.abort();
  }
});

test("public availability keeps priority order, cross-source deduplication, source labels, and distinct soon/offline tones", async () => {
  const data = input();
  data.appInfo.interactions = [
    {
      id: "dashboard",
      label: "Duplicate dashboard",
      href: "https://brain.test/console/#status",
      kind: "human",
      pluginId: "dashboard",
      priority: 1,
      visibility: "public",
      status: "available",
    },
    {
      id: "chat",
      label: "Chat <script>",
      href: "/ask",
      kind: "human",
      pluginId: "chat",
      priority: 2,
      visibility: "public",
      status: "disabled",
    },
    {
      id: "directory",
      label: "Directory",
      href: "/directory",
      kind: "human",
      pluginId: "directory",
      priority: 3,
      visibility: "public",
      status: "coming-soon",
    },
  ];
  data.appInfo.endpoints = [
    {
      label: "Duplicate chat",
      url: "https://brain.test/ask/#status",
      priority: 4,
      visibility: "public",
      pluginId: "chat",
    },
  ];
  const window = new Window();
  try {
    window.document.body.innerHTML = render(data, {
      hasKnowledgeMap: true,
      knowledgeMapPoints: 21,
      knowledgeMapZones: 4,
    });
    const doc = window.document;
    expect(
      [...doc.querySelectorAll(".system-surfaces-card li")].map((item) => ({
        text: item.textContent,
        tone: item.getAttribute("data-tone"),
      })),
    ).toEqual([
      { text: "DashboardOnline", tone: "good" },
      { text: "Chat <Script>Offline", tone: "error" },
      { text: "DirectorySoon", tone: "warn" },
    ]);
    expect(doc.body.textContent).toContain("A public surface needs attention");
    expect(doc.querySelector(".system-content-card dd")?.textContent).toBe(
      "Current",
    );
    expect(doc.querySelector('[data-status-summary="warn"]')).not.toBeNull();
    expect(doc.querySelector('[data-readiness-tone="good"]')).not.toBeNull();
    // Directory is coming soon: listed, but not counted against the online total.
    expect(doc.body.textContent).toContain("1/2 online");
    expect(doc.body.textContent).not.toContain("Duplicate");
    expect(doc.querySelector("script")).toBeNull();
  } finally {
    await window.happyDOM.abort();
  }
  data.appInfo.interactions = data.appInfo.interactions.filter(
    (item) => item.id !== "chat",
  );
  data.appInfo.endpoints = [];
  expect(render(data)).toContain("All public systems operational");
});

test("availability remains capped at five while totals and health include an unshown offline surface", async () => {
  const data = input();
  data.appInfo.interactions = Array.from({ length: 6 }, (_, index) => ({
    id: `surface-${index}`,
    label: `Surface ${index}`,
    href: `/surface-${index}`,
    kind: "human",
    pluginId: "test",
    priority: index + 1,
    visibility: "public",
    status: index === 5 ? "disabled" : "available",
  }));
  const window = new Window();
  try {
    window.document.body.innerHTML = render(data);
    const doc = window.document;
    expect(doc.querySelectorAll(".system-surfaces-card li")).toHaveLength(5);
    expect(
      doc.querySelector(".system-surfaces-card")?.textContent,
    ).not.toContain("Surface 5");
    expect(doc.body.textContent).toContain("6/7 online");
    expect(doc.body.textContent).toContain("A public surface needs attention");
  } finally {
    await window.happyDOM.abort();
  }
});

test("a plugin's interaction and its raw endpoint are one surface", async () => {
  const data = input();
  data.appInfo.interactions = [
    {
      id: "a2a",
      label: "A2A",
      href: "/.well-known/agent-card.json",
      kind: "agent",
      pluginId: "a2a",
      priority: 25,
      visibility: "public",
      status: "available",
    },
  ];
  data.appInfo.endpoints = [
    {
      label: "A2A",
      url: "/a2a",
      priority: 25,
      visibility: "public",
      pluginId: "a2a",
    },
  ];
  const window = new Window();
  try {
    window.document.body.innerHTML = render(data);
    const doc = window.document;
    expect(
      [...doc.querySelectorAll(".system-surfaces-card li")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["DashboardOnline", "A2AOnline"]);
    expect(doc.body.textContent).toContain("2/2 online");
  } finally {
    await window.happyDOM.abort();
  }
});

test("a coming-soon surface is listed but not counted, and the verdict agrees with the count", async () => {
  const data = input();
  data.appInfo.interactions = [
    {
      id: "directory",
      label: "Directory",
      href: "/directory",
      kind: "human",
      pluginId: "directory",
      priority: 3,
      visibility: "public",
      status: "coming-soon",
    },
  ];
  const window = new Window();
  try {
    window.document.body.innerHTML = render(data);
    const doc = window.document;
    expect(
      [...doc.querySelectorAll(".system-surfaces-card li")].map(
        (item) => item.textContent,
      ),
    ).toEqual(["DashboardOnline", "DirectorySoon"]);
    expect(
      doc.querySelector(".system-health-card [data-stats-presentation] dd")
        ?.textContent,
    ).toBe("1 / 1");
    expect(doc.body.textContent).toContain("1/1 online");
    expect(doc.querySelector('[data-status-summary="good"]')).not.toBeNull();
    expect(doc.body.textContent).toContain("All public systems operational");
  } finally {
    await window.happyDOM.abort();
  }
});

test("the health verdict and readiness check follow the readiness the brain reports", async () => {
  const window = new Window();
  try {
    const doc = window.document;
    const readinessRow = (): string[] => {
      const row = doc.querySelector("tbody tr");
      return [
        row?.getAttribute("data-tone") ?? "",
        row?.querySelector("td:last-of-type")?.textContent ?? "",
      ];
    };
    const data = input();

    data.readiness = {
      status: "ready",
      operationalStatus: "degraded",
      checkedAt: "2026-09-08T12:30:00.000Z",
    };
    doc.body.innerHTML = render(data);
    expect(doc.querySelector('[data-status-summary="warn"]')).not.toBeNull();
    expect(doc.body.textContent).toContain(
      "The brain reports degraded operation",
    );
    expect(doc.body.textContent).not.toContain(
      "All public systems operational",
    );
    expect(readinessRow()).toEqual(["warn", "degraded"]);

    data.readiness = { ...data.readiness, status: "not_ready" };
    doc.body.innerHTML = render(data);
    expect(doc.querySelector('[data-status-summary="error"]')).not.toBeNull();
    expect(doc.body.textContent).toContain("The brain is not ready");
    expect(readinessRow()).toEqual(["error", "not ready"]);

    delete data.readiness;
    doc.body.innerHTML = render(data);
    expect(doc.querySelector('[data-status-summary="neutral"]')).not.toBeNull();
    expect(doc.body.textContent).toContain(
      "The brain's health could not be read",
    );
    expect(readinessRow()).toEqual(["neutral", "unknown"]);
    expect(doc.querySelector("tbody td:first-of-type")?.textContent).toBe("");
  } finally {
    await window.happyDOM.abort();
  }
});

test("the content pipeline claims only what the dashboard can see", async () => {
  const window = new Window();
  try {
    const data = input();
    data.appInfo.entities = 3;
    window.document.body.innerHTML = render(data, { hasKnowledgeMap: true });
    const steps = [
      ...window.document.querySelectorAll(".system-content-card ol li"),
    ].map((item) => [item.textContent, item.getAttribute("data-complete")]);
    expect(steps).toEqual([
      ["entities", "true"],
      ["indexed", "true"],
    ]);
  } finally {
    await window.happyDOM.abort();
  }
});
