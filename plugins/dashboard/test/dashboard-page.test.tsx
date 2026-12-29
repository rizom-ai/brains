import { createMockAppInfo } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import { normalizeRendererHtml } from "@brains/test-utils";
import {
  renderDashboardPageHtml,
  type DashboardRenderInput,
} from "../src/dashboard-page";

describe("renderDashboardPageHtml", () => {
  it("renders kept answers as text and preserves only safe citation destinations without starting chat", () => {
    const html = renderDashboardPageHtml({
      title: "Test Brain",
      baseUrl: "https://brain.test",
      widgets: {},
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Brain" },
      appInfo: createMockAppInfo(),
      questions: [
        {
          id: "who-shared",
          question: "Who shared this?",
          answer: "**The team.**\n\n<script>bad()</script>",
          sources: [
            {
              title: "Team notes",
              url: "https://team.test/notes",
              brain: { name: "Moss" },
            },
            { title: "Unsafe link", url: "javascript:bad()", brain: null },
            { title: "Unlinked <source>", url: null, brain: null },
          ],
        },
      ],
    });
    expect(html).toContain('href="#questions-0"');
    expect(html).toContain('data-source="Moss"');
    expect(html).toContain('href="https://team.test/notes"');
    expect(html).toContain("Unlinked &lt;source&gt;");
    expect(html).toContain("<p>The team.</p>");
    expect(html).not.toContain("javascript:bad()");
    expect(html).not.toContain("<script>bad()");
    expect(html).not.toContain("data-guest-dashboard");
  });

  it("keeps a full public topic list navigable before a map exists", () => {
    const html = renderDashboardPageHtml({
      title: "Test Brain",
      baseUrl: undefined,
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Brain" },
      appInfo: createMockAppInfo(),
      widgets: {
        "topics:topics": {
          widget: {
            id: "topics",
            pluginId: "topics",
            title: "Topics",
            group: "knowledge",
            section: "secondary",
            priority: 20,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                {
                  type: "list",
                  id: "topics",
                  empty: "No topics",
                  items: Array.from({ length: 200 }, (_, i) => ({
                    id: `topic-${i}`,
                    title: `Topic ${i}`,
                    description: `Overview ${i}`,
                  })),
                },
              ],
            },
          },
        },
      },
    });
    expect(html).toContain('href="#topics-199"');
    expect(html).toContain('aria-label="Find topics"');
    expect(html).toContain("<p>Overview 199</p>");
    expect(html).not.toContain('data-topic-link="');
    expect(html).not.toContain('href="#peers"');
  });

  it("renders the anonymous card without restricted-access affordances", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      readiness: {
        status: "ready",
        operationalStatus: "operational",
        checkedAt: "2026-09-08T12:30:00.000Z",
      },
      authAccess: {
        loginUrl: "/login?return_to=%2Fdashboard",
        logoutUrl: "/logout?return_to=%2Fdashboard",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).not.toContain("Restricted access");
    expect(html).not.toContain("private console widget");
    expect(html).toContain('href="/login?return_to=%2Fdashboard"');
    expect(html).toContain("<h1>Test Owner</h1>");
    expect(html).toContain('href="#knowledge"');
    expect(html).toContain('href="#network"');
    const stableHtml = html
      .replace(
        /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/g,
        "<rendered-at-iso>",
      )
      .replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g, "<rendered-at>")
      .replace(
        /(<style[^>]*data-dashboard-theme[^>]*>)[\s\S]*?(<\/style>)/,
        "$1<theme-css>$2",
      );
    expect(
      normalizeRendererHtml(stableHtml, { ignoreImagePreloads: true }),
    ).toMatchSnapshot();
  });

  it("links the brain's icon, which the webserver answers with the lantern when the brain has no other", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        loginUrl: "/login?return_to=%2Fdashboard",
        logoutUrl: "/logout?return_to=%2Fdashboard",
      },
    };
    const html = renderDashboardPageHtml(input);
    expect(html).toContain(
      '<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=lantern"/>',
    );
  });

  it("keeps the public page independent of any supplied session identity", () => {
    const input: DashboardRenderInput = {
      title: "Test Brain",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Brain" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        principal: {
          displayName: "Mira",
          role: "trusted",
          permissionLevel: "trusted",
        },
        loginUrl: "/login",
        logoutUrl: "/logout",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).not.toContain("Restricted access");
    expect(html).not.toContain("private console widget");
    expect(html).not.toContain("Mira");
    expect(html).toContain("<h1>Test Brain</h1>");
  });

  it("keeps People administration out of the monitoring dashboard", () => {
    const adminInput: DashboardRenderInput = {
      title: "Test Brain",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Brain" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        principal: {
          displayName: "Yeehaa",
          role: "admin",
          permissionLevel: "admin",
        },
        loginUrl: "/login",
        logoutUrl: "/logout",
      },
    };

    const html = renderDashboardPageHtml(adminInput);

    expect(html).not.toContain('href="#people"');
    expect(html).not.toContain('href="#my-agents"');
    expect(html).not.toContain('data-people-panel="true"');
    expect(html).not.toContain('data-representations-panel="true"');
    expect(html).not.toContain("/auth/admin/users");
    expect(html).not.toContain("/auth/representations");
  });

  it("should inject theme CSS before dashboard component styles", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      artwork: {
        introduction: "Hello <script>!",
        logo: "/logo.png",
        cover: "/cover.png",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    expect(html).not.toContain("data-profile-accent");
    expect(html).toContain('aria-label="Test Owner · Public brain home"');
    expect(html).toContain('src="/logo.png"');
    expect(html).toContain('src="/cover.png"');
    expect(html).toContain("Hello &lt;script&gt;!");
    expect(html).toContain("Bricolage Grotesque");
    expect(html.indexOf("Bricolage Grotesque")).toBeLessThan(
      html.indexOf("data-dashboard-styles"),
    );
  });

  it("should reference host-owned client assets in deterministic cascade order", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      assetUrls: {
        themeStyles: "/dashboard/assets/theme.hash.css",
        dashboardStyles: "/dashboard/assets/dashboard.hash.css",
        dashboardScript: "/dashboard/assets/dashboard.hash.js",
      },
    };

    const html = renderDashboardPageHtml(input);
    const themeIndex = html.indexOf("/dashboard/assets/theme.hash.css");
    const dashboardIndex = html.indexOf("/dashboard/assets/dashboard.hash.css");

    expect(themeIndex).toBeGreaterThan(-1);
    expect(themeIndex).toBeLessThan(dashboardIndex);
    expect(html).toContain("/dashboard/assets/dashboard.hash.js");
    expect(html).not.toContain("data:font/woff2");
    expect(html).not.toContain("data-dashboard-widget-styles");
    expect(html).not.toContain("data-dashboard-widget-script");
  });

  it("offers public section links regardless of widget groups", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {
        "content-pipeline:pipeline": {
          widget: {
            id: "pipeline",
            pluginId: "content-pipeline",
            title: "Publication Pipeline",
            group: "publishing",
            section: "primary",
            priority: 10,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
            needsAttention: 2,
          },
          data: { summary: {}, items: [] },
        },
        "agent-discovery:agents": {
          widget: {
            id: "agents",
            pluginId: "agent-discovery",
            title: "Agents",
            group: "network",
            section: "secondary",
            priority: 20,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: { items: [] },
        },
      },
    };

    const html = renderDashboardPageHtml(input);

    const index = html.match(/<nav class="brain-index".*?<\/nav>/s)?.[0] ?? "";
    expect(
      [...index.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]),
    ).toEqual(["overview", "knowledge", "network", "connect"]);
    expect(html).not.toContain('role="tabpanel"');
    expect(html).not.toContain('href="#publishing"');
    expect(html).toContain('href="#system"');
    expect(html).not.toContain('data-dashboard-group="publishing"');
    expect(html).toContain('data-dashboard-group="system"');
  });

  it("renders the public identity, contacts, holdings, and skills card", () => {
    const input: DashboardRenderInput = {
      title: "Rizom",
      baseUrl: "https://brain.test",
      character: {
        role: "A shared memory keeper",
        purpose: "Connect what this network learns.",
        values: ["reciprocity", "agency"],
      },
      profile: {
        name: "Rizom",
        organization: "Rizom Cooperative",
        description: "The shared brain of the rizom network.",
        website: "https://rizom.example",
        email: "hello@rizom.example",
      },
      appInfo: createMockAppInfo({
        uptime: 100,
        entities: 7,
        entityCounts: [
          { entityType: "post", count: 3 },
          { entityType: "note", count: 4 },
        ],
        interactions: [
          {
            id: "chat",
            label: "Chat",
            description: "Ask about anything held in public scope.",
            href: "/chat",
            kind: "human",
            pluginId: "web-chat",
            priority: 10,
            visibility: "public",
            status: "available",
          },
        ],
      }),
      widgets: {
        "agent-discovery:skills": {
          widget: {
            id: "skills",
            pluginId: "agent-discovery",
            title: "Skills",
            group: "network",
            section: "sidebar",
            priority: 20,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                {
                  type: "list",
                  id: "skills",
                  empty: "No skills advertised yet.",
                  items: [{ id: "shared-context", title: "Shared context" }],
                },
              ],
            },
          },
        },
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain("The shared brain of the rizom network.");
    expect(html).toContain("A shared memory keeper");
    expect(html).toContain("Only what the owner shares publicly");
    expect(html).toContain("public scope");
    expect(html).toContain("Ways to connect");
    expect(html).toContain('href="https://brain.test/chat"');
    expect(html).toContain('href="https://rizom.example/"');
    expect(html).toContain('href="mailto:hello@rizom.example"');
    expect(html).toContain("What I hold");
    expect(html).toContain("Posts");
    expect(html).toContain("Notes");
    expect(html).toContain("Skills");
    expect(html).toContain("Shared context");
  });

  it("renders source-fed knowledge and proximity maps in their fixed panels", () => {
    const input: DashboardRenderInput = {
      title: "Rizom",
      baseUrl: "https://brain.test",
      character: { role: "Brain", purpose: "Connect knowledge", values: [] },
      profile: { name: "Rizom" },
      appInfo: createMockAppInfo({
        uptime: 100,
        entities: 2,
        entityCounts: [{ entityType: "post", count: 2 }],
      }),
      widgets: {
        "knowledge-map:knowledge-map": {
          widget: {
            id: "knowledge-map",
            pluginId: "knowledge-map",
            title: "Knowledge Map",
            group: "knowledge",
            section: "primary",
            priority: 30,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                {
                  type: "spatial",
                  layout: "cartesian",
                  id: "knowledge-map",
                  label: "Knowledge map",
                  description: "Public knowledge arranged by topic.",
                  points: [
                    {
                      id: "post:field-notes",
                      label: "Field notes",
                      category: "published",
                      x: 0.25,
                      y: 0.4,
                      zoneId: "topic:trust",
                      tone: "good",
                    },
                  ],
                  zones: [
                    {
                      id: "topic:trust",
                      label: "Trust networks",
                      x: 0.3,
                      y: 0.42,
                      memberIds: ["post:field-notes"],
                    },
                  ],
                  legend: [{ label: "Published", tone: "good" }],
                },
              ],
            },
            source: { points: [{ id: "field-notes" }] },
          },
        },
        "agent-discovery:agent-proximity": {
          widget: {
            id: "agent-proximity",
            pluginId: "agent-discovery",
            title: "Agent Proximity",
            group: "network",
            section: "primary",
            priority: 35,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                {
                  type: "spatial",
                  layout: "radial",
                  id: "agent-proximity",
                  label: "Agent proximity map",
                  description: "Public agents by semantic distance.",
                  centerLabel: "Brain identity",
                  centerKind: "identity",
                  points: [
                    {
                      id: "agent-one",
                      label: "Agent One",
                      kind: "person",
                      status: "approved",
                      distance: 0.35,
                      bearing: 55,
                      tone: "good",
                    },
                  ],
                  strata: [
                    { id: "near", label: "Near", maxDistance: 0.5 },
                    { id: "far", label: "Far", maxDistance: 1 },
                  ],
                  legend: [{ label: "Approved", tone: "good" }],
                },
              ],
            },
            source: { nodes: [{ id: "agent-one" }] },
          },
        },
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('data-card-map="knowledge"');
    expect(html).toContain('class="knowledge-map-field map-field ');
    expect(html).toContain('class="knowledge-atlas-summary ');
    expect(html).toContain("public entries mapped");
    expect(html).toContain('class="atlas-terrain"');
    expect(html).toContain("Trust networks");
    expect(html).toContain('href="#knowledge" data-topic-link="topic:trust"');
    expect(html).toContain('data-knowledge-zone="topic:trust"');
    expect(html).toContain('data-knowledge-zone-ref="topic:trust"');
    expect(html).not.toContain("knowledge-point-glow");
    expect(html).toContain('data-card-map="network"');
    expect(html).toContain('class="proximity-map-field map-field ');
    expect(html).toContain("Agent One");
  });

  it("leads with identity, then maps, contact and a collapsed health disclosure", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
    };

    const html = renderDashboardPageHtml(input);

    const landmarks = [
      'class="public-header ',
      "<main ",
      "<h1>",
      'id="knowledge"',
      'id="network"',
      'id="connect"',
      '<details class="brain-health">',
      'id="system"',
      "<footer ",
    ];
    let previous = -1;
    for (const landmark of landmarks) {
      const position = html.indexOf(landmark);
      expect(position).toBeGreaterThan(previous);
      previous = position;
    }
  });

  it("does not append arbitrary widgets to the public page", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {
        "publisher:release": {
          widget: {
            id: "release",
            pluginId: "publisher",
            title: "Public releases",
            group: "publishing",
            section: "primary",
            priority: 10,
            rendererName: "DeclarativeOperatorWidget",
            visibility: "public",
          },
          data: {
            view: {
              blocks: [
                {
                  type: "stats",
                  items: [{ label: "Published", value: 9, tone: "good" }],
                },
              ],
            },
          },
        },
      },
    };

    const html = renderDashboardPageHtml(input);
    expect(html).not.toContain("Public releases");
    expect(html).not.toContain("Published");
    expect(html).not.toContain('class="public-card-grid');
    expect(html).not.toContain('href="#publishing"');
    expect(html).not.toContain("Runtime vitals");
    expect(html).not.toContain("Activity");
  });

  it("renders the full native document without requiring JavaScript navigation", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('id="overview"');
    expect(html).toContain('id="knowledge"');
    expect(html).toContain('id="network"');
    expect(html).toContain('id="system"');
    expect(html).toContain('id="connect"');
    expect(html).not.toMatch(/<nav[^>]+role="tablist"/);
    expect(html).not.toContain('data-ui-tabs-default="overview"');
    expect(html.split("<footer ")[0]).not.toContain('hidden=""');
    const footer = html.match(/<footer [\s\S]*?<\/footer>/)?.[0];
    expect(footer).toContain('href="#connect"');
    expect(footer).toContain('href="#overview"');
    expect(footer).toContain('aria-label="Back to top" hidden=""');
    expect(footer).not.toContain('href="https://brain.test');
  });

  it("links the available public site and keeps the runtime version in System only", () => {
    const render = (href: string, status: "available" | "disabled"): string =>
      renderDashboardPageHtml({
        title: "Test Owner",
        baseUrl: "https://brain.test",
        character: { role: "", purpose: "", values: [] },
        profile: { name: "Test Owner" },
        runtime: { version: "1.2.3-test", uptime: 100 },
        appInfo: createMockAppInfo({
          interactions: [
            {
              id: "site",
              pluginId: "webserver",
              href,
              status,
              label: "Public site",
              kind: "human",
              priority: 10,
              visibility: "public",
            },
          ],
        }),
        widgets: {},
      });
    const html = render("https://site.example/reading/", "available");
    const footer = html.match(/<footer [\s\S]*?<\/footer>/)?.[0];
    expect(footer).toContain('href="https://site.example/reading/"');
    expect(footer).toContain('rel="noopener noreferrer"');
    expect(footer).toContain(">site.example</span>");
    expect(footer).not.toContain("Test Owner");
    expect(html.match(/1\.2\.3-test/g)).toHaveLength(1);
    expect(html).toMatch(
      /<details class="brain-health">[\s\S]*v1\.2\.3-test[\s\S]*<\/details>/,
    );
    expect(render("https://site.example/", "disabled")).not.toContain(
      'class="brain-site"',
    );
    expect(render("https://private@site.example/", "available")).not.toContain(
      'class="brain-site"',
    );
  });

  it("shows public system metadata without private runtime diagnostics", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({
        uptime: 100,
        embeddings: 41,
        daemons: [
          {
            name: "Private daemon",
            pluginId: "private-daemon",
            status: "running",
          },
        ],
      }),
      widgets: {},
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('href="#system"');
    expect(html).toContain("System health");
    expect(html).toContain("Runtime");
    expect(html).toContain("public metadata");
    expect(html).not.toContain("Private daemon");
    expect(html).not.toContain("41 embeddings");
  });

  it("renders public identity and entry actions without product tabs", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      dashboardPath: "/console",
      askHref: "/ask",
      askEnabled: true,
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        loginUrl: "/login?return_to=%2Fstudio",
        logoutUrl: "/logout?return_to=%2Fconsole",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('class="public-header ');
    expect(html).toContain('href="/console"');
    expect(html).toContain('href="#ask"');
    expect(html).toContain('href="/login?return_to=%2Fstudio"');
    expect(html).not.toContain('class="console-strip"');
    expect(html).not.toContain('class="surface-nav"');
    expect(html).not.toContain("<kbd>⌘K</kbd>");
  });

  it("renders one explicit public sign-in action", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        loginUrl: "/login?return_to=%2F",
        logoutUrl: "/logout?return_to=%2F",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('class="public-header-sign-in ');
    expect(html).toContain('href="/login?return_to=%2F"');
    expect(html).not.toContain('class="session-chip');
  });

  it("omits Ask when no public conversation door is registered", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
    };

    const html = renderDashboardPageHtml(input);

    expect(html).not.toContain('class="public-header-ask ');
    expect(html).not.toContain('href="/ask"');
  });

  it("offers Ask only while chat is on for the public", () => {
    const chat = (
      status: "available" | "disabled",
    ): DashboardRenderInput["appInfo"]["interactions"][number] => ({
      id: "chat",
      label: "Chat",
      href: "/ask",
      kind: "human",
      pluginId: "web-chat",
      priority: 10,
      visibility: "public",
      status,
    });
    const page = (
      overrides: Partial<DashboardRenderInput>,
      interactions: DashboardRenderInput["appInfo"]["interactions"] = [],
    ): string =>
      renderDashboardPageHtml({
        title: "Test Owner",
        baseUrl: "https://brain.test",
        askHref: "/ask",
        character: { role: "", purpose: "", values: [] },
        profile: { name: "Test Owner" },
        appInfo: createMockAppInfo({ uptime: 100, interactions }),
        widgets: {},
        ...overrides,
      });
    const offersAsk = (html: string): boolean =>
      html.includes('class="public-header-ask ');

    // The route exists, but neither the Dashboard nor a public door offers it.
    expect(offersAsk(page({}))).toBe(false);
    // Chat is switched off: its door and Ask both go.
    const off = page({}, [chat("disabled")]);
    expect(offersAsk(off)).toBe(false);
    expect(off).not.toContain('href="https://brain.test/ask"');
    // Chat is on, as a public door or as the Dashboard's own Ask.
    expect(offersAsk(page({}, [chat("available")]))).toBe(true);
    expect(offersAsk(page({ askEnabled: true }))).toBe(true);
  });

  it("should align the initial theme mode and apply stored climate before styles", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('data-climate="instrument"');
    expect(html).toContain('data-theme="dark"');
    // The toggle persists a console-wide preference all surfaces read and
    // maps paper onto the injected theme's light semantic tokens.
    const climateScriptIndex = html.indexOf(
      'localStorage.getItem("console.climate")',
    );
    expect(climateScriptIndex).toBeGreaterThan(-1);
    expect(climateScriptIndex).toBeLessThan(
      html.indexOf("data-dashboard-theme"),
    );
    expect(html).toContain(
      'root.setAttribute("data-theme", climate === "paper" ? "light" : "dark")',
    );
    expect(html).toContain('localStorage.setItem("console.climate"');
  });

  it("renders the climate toggle in the public masthead", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "", purpose: "", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({ uptime: 100 }),
      widgets: {},
      authAccess: {
        principal: {
          displayName: "Yeehaa",
          role: "admin",
          permissionLevel: "admin",
        },
        loginUrl: "/login?return_to=%2Fdashboard",
        logoutUrl: "/logout?return_to=%2Fdashboard",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).not.toContain('class="scoreboard"');
    expect(html).not.toContain('class="masthead-action"');
    const publicHeader = html.slice(
      html.indexOf('class="public-header '),
      html.indexOf("</header>"),
    );
    expect(publicHeader).toContain('aria-label="Menu"');
    expect(publicHeader).not.toContain('href="#threads"');
    expect(publicHeader).not.toContain("Canopy");
    expect(publicHeader).toContain('id="climateToggle"');
    expect(publicHeader).toContain('class="public-header-climate ');
    const masthead = html.slice(
      html.indexOf('id="overview"'),
      html.indexOf('id="knowledge"'),
    );
    expect(masthead).not.toContain('id="climateToggle"');
    expect(html).toContain('href="/login?return_to=%2Fdashboard"');
  });

  it("lists a plugin's door once: its interaction, not also its raw endpoint", () => {
    const html = renderDashboardPageHtml({
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: { role: "Research brain", purpose: "Help", values: [] },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({
        uptime: 100,
        interactions: [
          {
            id: "a2a",
            label: "A2A",
            description: "This brain's agent card.",
            href: "/.well-known/agent-card.json",
            kind: "agent",
            pluginId: "a2a",
            priority: 25,
            visibility: "public",
            status: "available",
          },
        ],
        endpoints: [
          {
            label: "A2A",
            url: "/a2a",
            priority: 25,
            pluginId: "a2a",
            visibility: "public",
          },
        ],
      }),
      widgets: {},
      authAccess: {
        loginUrl: "/login?return_to=%2Fdashboard",
        logoutUrl: "/logout?return_to=%2Fdashboard",
      },
    });
    expect(html).toContain(
      'href="https://brain.test/.well-known/agent-card.json"',
    );
    // /a2a answers only agents: a browser sent there gets an error.
    expect(html).not.toContain('href="https://brain.test/a2a"');
  });

  it("renders identity and interaction entry points on Overview", () => {
    const input: DashboardRenderInput = {
      title: "Test Owner",
      baseUrl: "https://brain.test",
      character: {
        role: "Research brain",
        purpose: "Help collaborators navigate a network",
        values: ["clarity"],
      },
      profile: { name: "Test Owner" },
      appInfo: createMockAppInfo({
        uptime: 100,
        interactions: [
          {
            id: "a2a",
            label: "A2A",
            description: "Let other agents talk to this brain.",
            href: "/a2a",
            kind: "agent",
            pluginId: "a2a",
            priority: 25,
            visibility: "public",
            status: "available",
          },
        ],
      }),
      widgets: {},
      authAccess: {
        loginUrl: "/login?return_to=%2Fdashboard",
        logoutUrl: "/logout?return_to=%2Fdashboard",
      },
    };

    const html = renderDashboardPageHtml(input);

    expect(html).toContain('class="brain-about"');
    expect(html).toContain("Research brain");
    expect(html).not.toContain('class="public-values"');
    expect(html).not.toContain(">clarity</span>");
    expect(html).not.toContain("Restricted access");
    expect(html).toContain("Ways to connect");
    expect(html).toContain("Let other agents talk to this brain.");
    expect(html).toContain('href="https://brain.test/a2a"');
    expect(html.indexOf("Ways to connect")).toBeGreaterThan(
      html.indexOf('id="connect"'),
    );
  });
});
