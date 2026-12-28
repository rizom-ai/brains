/** @jsxImportSource react */
import type {
  RuntimeOperatorActionControl,
  RuntimeStudioWorkspaceData,
} from "@brains/sdk/internal/service-runtime";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { operatorViewStylexCSS } from "@brains/operator-view-react";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { Window } from "happy-dom";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { OperatorViewRenderer } from "./operator-view-renderer";
import {
  actionFailureMessage,
  presentedActionResult,
} from "./operator-action-result";
import { OperatorActionButton } from "./operator-view-actions";
import {
  CSS_COMPONENTS,
  type OperatorViewComponents,
} from "./operator-view-host";

const data: RuntimeStudioWorkspaceData = {
  view: {
    title: "Reading library",
    blocks: [
      {
        type: "stats",
        items: [{ label: "Saved", value: 1, tone: "good" }],
      },
      {
        type: "notice",
        tone: "warn",
        text: "Review <script>alert('unsafe')</script>",
      },
      {
        type: "text",
        id: "original-content",
        label: "Original content",
        text: "First line\n<script>alert('still unsafe')</script>",
        truncated: true,
      },
      {
        type: "group",
        id: "automation",
        label: "Automation",
        items: [{ id: "watcher", label: "Watcher", value: true }],
      },
      {
        type: "flow",
        id: "pipeline",
        label: "Content flow",
        direction: "bidirectional",
        steps: [
          { id: "files", label: "Files", status: "complete" },
          { id: "store", label: "Store", status: "active" },
        ],
      },
      {
        type: "meters",
        id: "health",
        items: [{ id: "routes", label: "Routes", value: 4, max: 10 }],
      },
      {
        type: "progress",
        id: "build",
        label: "Preview build",
        state: "building",
        progress: 0.5,
      },
      {
        type: "query",
        id: "library-query",
        controls: [
          {
            key: "source",
            label: "Source",
            value: "mail",
            allLabel: "All sources",
            options: [{ value: "mail", label: "Mail", count: 1 }],
          },
        ],
        pagination: { offset: 0, limit: 1, total: 2 },
      },
      {
        type: "links",
        items: [
          {
            label: "Open publishing",
            target: {
              kind: "launch",
              launch: { target: "publishing" },
            },
          },
        ],
      },
      {
        type: "table",
        id: "saved",
        empty: "Nothing saved.",
        columns: [
          { key: "title", label: "Title" },
          { key: "tags", label: "Tags" },
        ],
        rows: [
          {
            id: "saved-1",
            cells: { title: "Saved item", tags: ["one", "two"] },
            actions: [
              {
                actionId: "refresh",
                label: "Refresh",
                input: { id: "saved-1" },
              },
            ],
          },
        ],
      },
    ],
  },
};

describe("actionFailureMessage", () => {
  it("carries the reason the action gave", () => {
    expect(actionFailureMessage(new Error("upstream refused"))).toBe(
      "Action failed: upstream refused",
    );
  });

  it("falls back when there is no reason to show", () => {
    expect(actionFailureMessage(new Error("   "))).toBe("Action failed.");
    expect(actionFailureMessage("a bare string")).toBe("Action failed.");
    expect(actionFailureMessage(undefined)).toBe("Action failed.");
  });
});

describe("OperatorViewRenderer", () => {
  for (const width of [1440, 390])
    it(`presents grouped workspace destinations as launch controls at ${width}px`, async () => {
      const window = new Window({ width });
      try {
        const doc = window.document;
        doc.head.innerHTML = `<style>:root{--console-touch:44px}${operatorViewStylexCSS}</style>`;
        doc.body.innerHTML = renderToStaticMarkup(
          <OperatorViewRenderer
            data={{
              view: {
                blocks: [
                  {
                    type: "links",
                    items: [
                      {
                        label: "Open preview",
                        target: {
                          kind: "external",
                          href: "https://preview.example.test",
                        },
                      },
                      {
                        label: "Open live site",
                        target: {
                          kind: "external",
                          href: "https://example.test",
                        },
                      },
                      {
                        label: "Open publishing",
                        target: {
                          kind: "launch",
                          launch: { target: "publishing" },
                        },
                      },
                    ],
                  },
                ],
              },
            }}
            onAction={async () => ({})}
            onOpenEntity={() => {}}
          />,
        );
        const links = [
          ...doc.querySelectorAll(
            '[aria-label="Workspace links"] a, [aria-label="Workspace links"] button',
          ),
        ];
        expect(links).toHaveLength(3);
        for (const link of links) {
          const css = window.getComputedStyle(link);
          expect(css.minHeight).toBe(width <= 640 ? "44px" : "36px");
          expect(css.borderTopWidth).toBe("1px");
          expect(css.fontSize).toBe("13px");
        }
        expect(links[0]?.getAttribute("href")).toBe(
          "https://preview.example.test",
        );
        expect(links[0]?.getAttribute("target")).toBe("_blank");
        expect(links[0]?.getAttribute("rel")).toContain("noreferrer");
      } finally {
        await window.happyDOM.close();
      }
    });
  it("renders one notice heading and preserves every supporting diagnostic", () => {
    const html = renderToStaticMarkup(
      <OperatorViewRenderer
        data={{
          view: {
            blocks: [
              {
                type: "notice",
                title: "Repository sync needs attention",
                text: "2 recorded issues",
                tone: "warn",
                details: [
                  "First failure\nPath: notes/one.md",
                  "Second failure\nOccurred: 2026-09-05T09:15:00.000Z",
                ],
              },
            ],
          },
        }}
        onAction={async () => ({})}
        onOpenEntity={() => {}}
      />,
    );
    expect(html.match(/Repository sync needs attention/g)).toHaveLength(1);
    expect(html).toContain("View diagnostics");
    expect(html).toContain("First failure\nPath: notes/one.md");
    expect(html).toContain(
      "Second failure\nOccurred: 2026-09-05T09:15:00.000Z",
    );
    expect(html).toContain('data-source=""');
    expect(html).not.toContain('open=""');
  });
  it("keeps readable warning excerpts and full diagnostics on demand in both hosts", () => {
    const description = "Detailed operation diagnostics. ".repeat(12);
    const issueData: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "list",
            id: "issues",
            empty: "No issues",
            items: [
              {
                id: "failed",
                title: "Repository sync needs attention",
                description,
                tone: "warn",
              },
              {
                id: "short",
                title: "Import needs attention",
                description: "A required title is missing.",
                tone: "warn",
              },
            ],
          },
        ],
      },
    };
    const components: OperatorViewComponents = {
      engine: "app",
      density: "comfortable",
      Button: (props) =>
        createElement("button", { onClick: props.onClick }, props.children),
      Input: (props) => createElement("input", props),
      Select: (props) => createElement("select", props),
      Textarea: (props) => createElement("textarea", props),
      ConfirmDialog: () => createElement("div"),
      Tabs: (props) =>
        createElement(
          "div",
          null,
          props.tabs.find((tab) => tab.value === props.value)?.content,
        ),
      Disclosure: (props) =>
        createElement(
          "details",
          { className: props.className },
          createElement("summary", null, props.triggerLabel),
          props.children,
        ),
    };
    const render = (host?: OperatorViewComponents): string =>
      renderToStaticMarkup(
        createElement(OperatorViewRenderer, {
          data: issueData,
          components: host,
          onAction: async () => ({}),
          onOpenEntity: () => {},
        }),
      );
    const app = render(components);
    expect(app).toContain('class="operator-issue-details"');
    expect(app).toContain(description);
    expect(app).toContain('data-source=""');
    expect(app).toContain("<pre");
    expect(app).toMatch(/<p\b[^>]*>A required title is missing\.<\/p>/);
    const css = render();
    expect(css).toContain("operator-issue-details");
    expect(css).toContain("<summary>Details</summary>");
    expect(css).toContain(description);
    expect(css).toContain("<pre");
  });
  it("renders normalized base blocks and typed action controls", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data,
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { source: "mail", offset: 0, limit: 1 },
        onQueryChange: () => {},
      }),
    );

    expect(html).not.toMatch(
      /class="[^"]*\b(?:operator-stats|operator-stat|operator-filter-summary|operator-align--(?:start|center|end)|operator-group|operator-notice--(?:good|warn|error))(?:\s|")/,
    );
    expect(html).toContain("Reading library");
    expect(html).toContain("Saved item");
    expect(html).toContain("one, two");
    expect(html).toContain("Refresh");
    expect(html).toContain("Review &lt;script&gt;");
    expect(html).toContain("Original content");
    expect(html).toContain("First line\n&lt;script&gt;");
    expect(html).toContain("Source content was truncated by its provider.");
    expect(html).toContain("Automation");
    expect(html).toContain('data-direction="bidirectional"');
    expect(html).toContain('data-status="active"');
    expect(html).toMatch(
      /<progress\b[^>]*aria-label="[^"]+"[^>]*value="4" max="10">/,
    );
    expect(html).toContain("Preview build");
    expect(html).toContain("All sources");
    expect(html).toContain("Mail (1)");
    expect(html).toContain("1–1 of 2");
    expect(html).toContain("Next");
    expect(html).toMatch(
      /<button\b(?=[^>]*type="button")[^>]*>Open publishing<\/button>/,
    );
    expect(html).not.toContain("<script>");
  });

  it("gives a key-value its tone, so a late date reads as late", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            blocks: [
              {
                type: "key-values",
                items: [
                  { label: "Deadline", value: "8 Dec 2026", tone: "error" },
                  { label: "Kind", value: "Call" },
                ],
              },
            ],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );
    expect(html).toMatch(/data-tone="error"[^>]*><dt[^>]*>Deadline<\/dt>/);
    expect(html).toMatch(/data-tone="neutral"[^>]*><dt[^>]*>Kind<\/dt>/);
  });

  it("promotes leading totals into the workspace head instead of a body card", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data,
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );

    const head = html.slice(
      html.indexOf("<header"),
      html.indexOf('data-operator-blocks=""'),
    );
    expect(head).toContain("Reading library");
    expect(head).toContain('data-stats-placement="head"');
    expect(head).toContain("Saved");
    // The hoisted stats must not also render as a body block.
    expect(html.slice(html.indexOf("</header>") + 9)).not.toContain(
      'data-stats-placement="head"',
    );
  });

  it("keeps server-backed query controls with their table collection", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "Audit",
            blocks: [
              {
                type: "table",
                id: "events",
                empty: "No events.",
                query: {
                  controls: [
                    {
                      key: "actor",
                      label: "Actor",
                      allLabel: "All actors",
                      options: [{ value: "mira", label: "Mira" }],
                    },
                  ],
                  pagination: { offset: 0, limit: 25, total: 1 },
                },
                columns: [{ key: "event", label: "Event" }],
                rows: [{ id: "event-1", cells: { event: "Signed in" } }],
              },
            ],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: {},
        onQueryChange: () => {},
      }),
    );

    expect(html).toContain('data-table-collection=""');
    expect(html).toContain("All actors");
    expect(html).toContain("1–1 of 1");
    expect(html.indexOf("All actors")).toBeLessThan(html.indexOf("Signed in"));
  });

  it("reflows only source-annotated table rows into the compact list grammar", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "People",
            blocks: [
              {
                type: "table",
                id: "people",
                empty: "No people.",
                columns: [
                  { key: "person", label: "Person" },
                  { key: "role", label: "Role" },
                ],
                rows: [
                  {
                    id: "mira",
                    cells: { person: "Mira Reyes", role: "Admin" },
                    compact: {
                      title: "Mira Reyes",
                      description: "Owns this brain",
                      metadata: ["Admin", "This brain"],
                      badges: [{ label: "Active", tone: "good" }],
                      count: 3,
                      tone: "neutral",
                    },
                    link: { kind: "detail", itemId: "mira" },
                    actions: [
                      {
                        actionId: "review-person",
                        label: "Review",
                        input: { userId: "mira" },
                      },
                    ],
                  },
                  {
                    id: "legacy",
                    cells: { person: "Legacy row", role: "Trusted" },
                  },
                ],
              },
            ],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: {},
        onQueryChange: () => {},
      }),
    );

    expect(html).toContain('data-compact-rows=""');
    expect(html).toContain('data-compact-row="true"');
    expect(html).toContain('data-has-unannotated="true"');
    expect(html).toContain("Owns this brain");
    expect(html).toContain("Admin · This brain");
    expect(html).toContain('data-tone="good" data-record-badge="true"');
    expect(html).toContain("Legacy row");
    expect(html.match(/Review/g)).toHaveLength(2);
    expect(operatorViewStylexCSS).not.toContain("[data-compact-rows]");
    expect(html).toContain('data-record-trailing="true"');
  });

  it("delegates the heading while retaining totals in the provider's body", () => {
    const delegated = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "Reading library",
            primaryAction: {
              actionId: "refresh",
              label: "Refresh library",
              input: {},
            },
            blocks: [
              { type: "stats", items: [{ label: "Saved", value: 1 }] },
              { type: "notice", tone: "neutral", text: "Ready." },
            ],
          },
        },
        renderHead: false,
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );
    const selfRendered = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "Reading library",
            primaryAction: {
              actionId: "refresh",
              label: "Refresh library",
              input: {},
            },
            blocks: [],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );

    expect(delegated).not.toContain("<main");
    expect(delegated).not.toContain("<header");
    expect(delegated).toContain("Saved");
    expect(delegated).toContain(">1</");
    expect(delegated).toContain("Ready.");
    expect(selfRendered).toContain("Refresh library");
    expect(selfRendered).toContain('data-variant="primary"');
  });

  it("declares a layout span per block so the host grid can differentiate width", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data,
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );

    expect(html).toContain('data-block="table" data-span="wide"');
    expect(html).toContain('data-block="group" data-span="compact"');
    expect(html).toContain('data-block="meters" data-span="compact"');
    expect(html).toContain('data-block="progress" data-span="compact"');
    expect(html).toContain('data-block="notice" data-span="wide"');
  });

  it("draws a destructive action as danger, and a confirmed one as what it is", () => {
    const render = (action: {
      confirmation?: { kind: "prepared" };
      destructive?: true;
    }): string =>
      renderToStaticMarkup(
        createElement(OperatorActionButton, {
          primary: true,
          action: { actionId: "act", label: "Act", input: {}, ...action },
          onAction: async () => ({}),
        }),
      );
    // Asking for confirmation is not destroying: Publish site is a primary.
    const confirmed = render({ confirmation: { kind: "prepared" } });
    expect(confirmed).toContain('data-variant="primary"');
    expect(confirmed).not.toContain('data-variant="danger"');
    // A destructive action is danger, asked about or not.
    expect(
      render({ confirmation: { kind: "prepared" }, destructive: true }),
    ).toContain('data-variant="danger"');
    expect(render({ destructive: true })).toContain('data-variant="danger"');
  });

  it("ranks action buttons by consequence rather than styling them all alike", async () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "Directory sync",
            blocks: [
              {
                type: "actions",
                id: "sync-actions",
                items: [
                  { actionId: "sync", label: "Run sync now", input: {} },
                  {
                    actionId: "purge",
                    label: "Purge exports",
                    input: {},
                    confirmation: { kind: "prepared" },
                    destructive: true,
                  },
                ],
              },
              {
                type: "list",
                id: "runs",
                empty: "No runs.",
                items: [
                  {
                    id: "run-1",
                    title: "Morning run",
                    actions: [
                      { actionId: "open", label: "Open", input: { id: "1" } },
                    ],
                  },
                ],
              },
            ],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );

    expect(html).not.toMatch(/class="btn(?:\s|")/);
    // A routine row verb uses the compiled text-action vocabulary, not a box.
    const window = new Window();
    try {
      window.document.head.innerHTML = `<style>:root{--console-card-soft:rgb(30,30,30);--console-text:rgb(230,230,230);--console-err:rgb(200,30,30)}${operatorViewStylexCSS}</style>`;
      window.document.body.innerHTML = html;
      const buttons = Array.from(window.document.querySelectorAll("button"));
      const routine = buttons.find(
          (button) => button.textContent === "Run sync now",
        ),
        danger = buttons.find(
          (button) => button.textContent === "Purge exports",
        );
      if (!routine || !danger) throw Error("Missing action buttons");
      expect(window.getComputedStyle(routine).backgroundColor).toBe(
        "rgb(30, 30, 30)",
      );
      expect(window.getComputedStyle(danger).color).toBe("rgb(200, 30, 30)");
      expect(window.getComputedStyle(routine).minHeight).toBe("36px");
      const open = Array.from(window.document.querySelectorAll("button")).find(
        (button) => button.textContent === "Open",
      );
      if (!open) throw new Error("Missing row action");
      expect(open.classList.contains("btn")).toBe(false);
      expect(window.getComputedStyle(open).fontSize).toBe("12px");
      expect(window.getComputedStyle(open).borderWidth).toBe("0px");
    } finally {
      await window.happyDOM.abort();
    }
  });
});

function confirmingWorkspace(
  confirmation: RuntimeOperatorActionControl["confirmation"],
): RuntimeStudioWorkspaceData {
  return {
    view: {
      title: "Directory sync",
      blocks: [
        {
          type: "actions",
          id: "sync-actions",
          items: [
            {
              actionId: "purge",
              label: "Purge exports",
              input: { scope: "all" },
              ...(confirmation ? { confirmation } : {}),
            },
          ],
        },
      ],
    },
  };
}

describe("OperatorViewRenderer conformance", () => {
  it("groups only adjacent trailing card controls without changing their order or targets", async () => {
    const window = new Window();
    try {
      window.document.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
      window.document.body.innerHTML = renderToStaticMarkup(
        <OperatorViewRenderer
          data={{
            view: {
              blocks: [
                {
                  type: "card",
                  id: "publication",
                  label: "Publication",
                  blocks: [
                    {
                      type: "links",
                      items: [
                        {
                          label: "Earlier link",
                          target: {
                            kind: "external",
                            href: "https://example.com/earlier",
                          },
                        },
                      ],
                    },
                    {
                      type: "key-values",
                      items: [{ label: "Generation", value: "published-1" }],
                    },
                    {
                      type: "links",
                      items: [
                        {
                          label: "Open preview",
                          target: {
                            kind: "external",
                            href: "https://preview.example.com",
                          },
                        },
                      ],
                    },
                    {
                      type: "actions",
                      items: [
                        {
                          actionId: "build-preview",
                          label: "Build preview",
                          input: {},
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }}
          onAction={async () => undefined}
          onOpenEntity={() => {}}
        />,
      );
      const footer = window.document.querySelector("[data-card-controls]");
      if (!footer) throw new Error("Missing card control group");
      expect(window.getComputedStyle(footer).display).toBe("flex");
      expect(
        [...footer.children].map((element) =>
          element.getAttribute("data-block"),
        ),
      ).toEqual(["links", "actions"]);
      expect(footer.querySelector("a")?.getAttribute("href")).toBe(
        "https://preview.example.com",
      );
      expect(footer.querySelector("button")?.textContent).toBe("Build preview");
      expect(footer.textContent).not.toContain("Earlier link");
      expect(footer.textContent).not.toContain("published-1");
      expect(
        window.document.querySelectorAll("[data-card] [data-block]").length,
      ).toBe(4);
    } finally {
      await window.happyDOM.abort();
    }
  });
  it("renders every container and remaining panel shape through the shared host", () => {
    const conformance: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "key-values",
            items: [{ label: "Mode", value: "shared" }],
          },
          {
            type: "matrix",
            id: "matrix",
            columns: 2,
            cells: [
              {
                id: "cell",
                label: "Cell",
                items: [],
                empty: "Empty cell",
              },
            ],
          },
          {
            type: "spatial",
            layout: "cartesian",
            id: "space",
            label: "Semantic space",
            description: "One point",
            points: [
              {
                id: "point",
                label: "Point",
                category: "topic",
                x: 0.5,
                y: 0.5,
              },
            ],
            zones: [],
            relationships: [],
            legend: [{ label: "Topic" }],
          },
          {
            type: "tabs",
            id: "tabs",
            label: "Views",
            defaultTab: "first",
            tabs: [
              {
                id: "first",
                label: "First",
                blocks: [{ type: "notice", text: "First panel" }],
              },
            ],
          },
          {
            type: "columns",
            id: "columns",
            primary: [
              {
                type: "card",
                id: "primary-card",
                label: "Primary",
                blocks: [{ type: "notice", text: "Primary fact" }],
              },
            ],
            aside: [
              {
                type: "card",
                id: "aside-card",
                label: "Aside",
                blocks: [
                  {
                    type: "key-values",
                    items: [{ label: "State", value: "ready" }],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: conformance,
        onAction: async () => undefined,
        onOpenEntity: () => {},
      }),
    );

    for (const marker of [
      "data-facts",
      'data-block="matrix"',
      "data-ui-spatial",
      "data-tabs",
      "data-columns",
      "data-card",
    ]) {
      expect(html).toContain(marker);
    }
  });

  it("selects a full workspace tab from query state", () => {
    const tabbed: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "tabs",
            id: "administration-tabs",
            label: "Administration sections",
            defaultTab: "people",
            queryKey: "tab",
            tabs: [
              {
                id: "people",
                label: "People",
                blocks: [{ type: "text", text: "People roster" }],
              },
              {
                id: "audit",
                label: "Audit",
                blocks: [
                  {
                    type: "detail",
                    id: "audit-detail",
                    queryKey: "selected",
                    empty: "Select an event.",
                    master: {
                      type: "table",
                      id: "audit-events",
                      empty: "No events.",
                      columns: [{ key: "event", label: "Event" }],
                      rows: [],
                    },
                  },
                ],
              },
            ],
          },
        ],
      },
    };
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: tabbed,
        onAction: async () => undefined,
        onOpenEntity: () => {},
        query: { tab: "audit" },
        onQueryChange: () => {},
      }),
    );

    expect(html).toContain("Audit");
    expect(html).toContain("No events.");
    expect(html).not.toContain("People roster");
  });
});

describe("OperatorViewRenderer confirmations", () => {
  let restoreGlobals: RestoreGlobals;
  let windowInstance: Window;
  let root: Root;
  let container: HTMLElement;

  beforeEach(() => {
    windowInstance = new Window({
      url: "https://brain.test/studio/workspaces/directory-sync",
    });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
      FormData: windowInstance.FormData,
      MutationObserver: windowInstance.MutationObserver,
      NodeFilter: windowInstance.NodeFilter,
      CustomEvent: windowInstance.CustomEvent,
      HTMLInputElement: windowInstance.HTMLInputElement,
      getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
      requestAnimationFrame:
        windowInstance.requestAnimationFrame.bind(windowInstance),
      cancelAnimationFrame:
        windowInstance.cancelAnimationFrame.bind(windowInstance),
    });
    // globalThis.document is the happy-dom document assigned above, but typed
    // as lib.dom's — so the element it makes is the one createRoot declares,
    // and the object at runtime is still happy-dom's.
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    // Radix's focus scope dispatches on its way out. Drain that before the
    // globals go back, or it runs against a native Event and throws.
    await windowInstance.happyDOM.abort();
    windowInstance.close();
    restoreGlobals();
  });

  const clickButton = async (label: string): Promise<void> => {
    const button = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button"),
    ).find((candidate) => String(candidate.textContent).trim() === label);
    if (!button) throw new Error(`Expected a "${label}" button`);
    await act(async () => button.click());
  };

  it("keeps authored headings visible while separate triggers expose exact row actions", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    await act(async () =>
      root.render(
        <OperatorViewRenderer
          data={{
            view: {
              blocks: [
                {
                  type: "card",
                  id: "warning",
                  label: "One delivery needs attention",
                  metadata: ["Retries: 0"],
                  tone: "warn",
                  presentation: "disclosure",
                  disclosureLabel: "Review failure α",
                  blocks: [
                    {
                      type: "list",
                      id: "failures",
                      empty: "Empty",
                      items: [
                        {
                          id: "failure",
                          title: "Full source title",
                          description: "Exact diagnostics\nrequest:123",
                          actionsLabel: "Queue options α",
                          actions: [
                            {
                              actionId: "retry",
                              label: "Retry publication",
                              input: { id: "exact:123" },
                            },
                            {
                              actionId: "remove",
                              label: "Remove",
                              input: { id: "exact:123" },
                              disabled: true,
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }}
          onAction={async (action) => {
            invocations.push(action);
            return { accepted: true };
          }}
          onOpenEntity={() => {}}
        />,
      ),
    );
    const heading = container.querySelector("section > header h2");
    expect(heading?.textContent).toBe("One delivery needs attention");
    expect(heading?.closest("details")).toBeNull();
    const summaries = Array.from(container.querySelectorAll("summary")),
      review = summaries.find((s) => s.textContent === "Review failure α"),
      options = summaries.find((s) => s.textContent === "Queue options α");
    if (!review || !options) throw Error("Missing authored triggers");
    expect(review.closest("details")?.open).toBe(false);
    expect(invocations).toHaveLength(0);
    await act(async () => review.click());
    await act(async () => options.click());
    expect(review.closest("details")?.open).toBe(true);
    expect(options.closest("details")?.open).toBe(true);
    expect(container.textContent).toContain("Exact diagnostics\nrequest:123");
    const disabled = Array.from(container.querySelectorAll("button")).find(
      (b) => b.textContent === "Remove",
    );
    expect(disabled?.disabled).toBe(true);
    await clickButton("Retry publication");
    expect(container.textContent).toContain("Request accepted.");
    expect(container.textContent).not.toContain("Completed.");
    expect(invocations).toMatchObject([
      { actionId: "retry", input: { id: "exact:123" } },
    ]);
  });

  it("confirms static actions in the Studio dialog rather than a browser prompt", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: confirmingWorkspace({
            kind: "static",
            message: "Purge every exported file?",
          }),
          onAction: async (action) => {
            invocations.push(action);
            return {};
          },
          onOpenEntity: () => {},
        }),
      );
    });

    await clickButton("Purge exports");

    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toContain("Purge every exported file?");
    expect(invocations).toHaveLength(0);

    await clickButton("Cancel");
    expect(document.querySelector('[role="alertdialog"]')).toBeNull();
    expect(invocations).toHaveLength(0);

    await clickButton("Purge exports");
    await clickButton("Confirm action");
    expect(invocations).toHaveLength(1);
    expect(invocations[0]?.actionId).toBe("purge");
  });

  it("sends the browser where a launch action answers, and only to https", async () => {
    const launched: string[] = [];
    let destination = "https://consent.example/authorize?state=one";
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: {
            view: {
              blocks: [
                {
                  type: "action",
                  actionId: "connect",
                  label: "Connect provider",
                  input: {},
                  launch: true,
                },
              ],
            },
          },
          onAction: async () => ({ kind: "launch", url: destination }),
          onExternalLaunch: (url: string) => launched.push(url),
          onOpenEntity: () => {},
        }),
      );
    });

    await clickButton("Connect provider");
    expect(launched).toEqual(["https://consent.example/authorize?state=one"]);

    destination = "javascript:alert(document.cookie)";
    await clickButton("Connect provider");
    expect(launched).toHaveLength(1);
    expect(container.textContent).toContain(
      "This action did not answer with a safe address to open",
    );
  });

  it("keeps disclosure forms collapsed until summoned and follows the selected field label", async () => {
    const action: RuntimeOperatorActionControl = {
      actionId: "invite",
      label: "Add a person",
      input: { idempotencyKey: "request-1" },
      form: {
        presentation: "disclosure",
        submitLabel: "Create invitation",
        fields: [
          {
            name: "deliveryType",
            label: "Delivery channel",
            control: "select",
            required: true,
            options: [
              { value: "email", label: "Email" },
              { value: "discord", label: "Discord" },
            ],
          },
          {
            name: "deliverySubject",
            label: "Delivery destination",
            labelBy: {
              field: "deliveryType",
              values: [
                { value: "email", label: "Email address" },
                { value: "discord", label: "Discord user ID" },
              ],
            },
            control: "text",
            required: true,
          },
        ],
      },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: { view: { blocks: [{ type: "action", ...action }] } },
          onAction: async () => undefined,
          onOpenEntity: () => {},
        }),
      );
    });

    const disclosure = container.querySelector<HTMLDetailsElement>(
      ".declarative-action-disclosure",
    );
    if (!disclosure) throw new Error("Expected action disclosure");
    expect(disclosure.open).toBe(false);
    expect(disclosure.textContent).toContain("Email address");

    const channel = disclosure.querySelector<HTMLSelectElement>(
      'select[name="deliveryType"]',
    );
    if (!channel) throw new Error("Expected delivery channel control");
    await act(async () => {
      disclosure.open = true;
      channel.value = "discord";
      channel.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(disclosure.open).toBe(true);
    expect(disclosure.textContent).toContain("Discord user ID");
  });

  it("keeps disclosure action failures visible inside the open disclosure", async () => {
    const action: RuntimeOperatorActionControl = {
      actionId: "invite",
      label: "Add a person",
      input: { idempotencyKey: "request-1" },
      form: {
        presentation: "disclosure",
        submitLabel: "Create invitation",
        fields: [],
      },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: { view: { blocks: [{ type: "action", ...action }] } },
          onAction: async () => {
            throw new Error("Delivery identity is already connected");
          },
          onOpenEntity: () => {},
        }),
      );
    });

    await clickButton("Create invitation");

    const disclosure = container.querySelector(
      ".declarative-action-disclosure",
    );
    const error = disclosure?.querySelector(".status-error");
    expect(error?.textContent).toContain(
      "Action failed: Delivery identity is already connected",
    );
    // Drawn as a failure, in the error tone, not as a passing note.
    expect(error?.getAttribute("data-tone")).toBe("error");
  });

  it("opens a row action's form in place inside its menu, every move a row alike", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    await act(async () =>
      root.render(
        <OperatorViewRenderer
          data={{
            view: {
              blocks: [
                {
                  type: "list",
                  id: "records",
                  empty: "Empty",
                  items: [
                    {
                      id: "aster",
                      title: "Aster Research Grant",
                      actionsLabel: "Move",
                      actions: [
                        {
                          actionId: "back",
                          label: "Back to in",
                          input: { id: "aster" },
                        },
                        {
                          actionId: "pass",
                          label: "Pass…",
                          input: { id: "aster" },
                          destructive: true,
                          form: {
                            presentation: "disclosure",
                            submitLabel: "Pass",
                            fields: [
                              {
                                name: "reason",
                                label: "Why pass?",
                                control: "textarea",
                                required: true,
                              },
                            ],
                          },
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          }}
          onAction={async (action) => {
            invocations.push(action);
            return {};
          }}
          onOpenEntity={() => {}}
        />,
      ),
    );
    const menu = container.querySelector<HTMLDetailsElement>(
      ".operator-actions-options",
    );
    if (!menu) throw new Error("Expected the Move menu");
    // One menu, titled by its record: no second dialog for the form.
    expect(menu.querySelectorAll("details")).toHaveLength(0);
    const pass = Array.from(menu.querySelectorAll("button")).find(
      (button) => button.textContent === "Pass…",
    );
    if (!pass) throw new Error("Expected Pass… as a button like the others");
    expect(pass.getAttribute("aria-expanded")).toBe("false");
    expect(menu.querySelector("textarea")).toBeNull();

    await act(async () => pass.click());

    expect(pass.getAttribute("aria-expanded")).toBe("true");
    const reason = menu.querySelector<HTMLTextAreaElement>(
      'textarea[name="reason"]',
    );
    expect(reason?.required).toBe(true);
    if (!reason) throw new Error("Expected the reason field");
    reason.value = "Not before 2027";
    await clickButton("Pass");
    expect(invocations).toMatchObject([
      { actionId: "pass", input: { id: "aster", reason: "Not before 2027" } },
    ]);
    // Done, the form folds away again.
    expect(menu.querySelector("textarea")).toBeNull();
  });

  it("closes a row's menu once a move is made, and keeps it open when it fails", async () => {
    let refuse = true;
    const render = (moves: string[]): void =>
      root.render(
        <OperatorViewRenderer
          data={{
            view: {
              blocks: [
                {
                  type: "list",
                  id: "records",
                  empty: "Empty",
                  items: [
                    {
                      id: "aster",
                      title: "Aster Research Grant",
                      actionsLabel: "Move",
                      actions: moves.map((label) => ({
                        actionId: label.toLowerCase(),
                        label,
                        input: { id: "aster" },
                      })),
                    },
                  ],
                },
              ],
            },
          }}
          onAction={async () => {
            if (refuse) throw new Error("Someone moved it first.");
            // The view refreshes first: the button that was used is gone.
            await act(async () => render(["Block", "Mark done"]));
            return {};
          }}
          onOpenEntity={() => {}}
        />,
      );
    await act(async () => render(["Start", "Block"]));
    const menu = container.querySelector<HTMLDetailsElement>(
      ".operator-actions-options",
    );
    if (!menu) throw new Error("Expected the Move menu");
    await act(async () => menu.querySelector("summary")?.click());
    expect(menu.open).toBe(true);

    await clickButton("Start");
    expect(menu.open).toBe(true);
    expect(menu.textContent).toContain("Someone moved it first.");

    refuse = false;
    await clickButton("Start");
    expect(menu.open).toBe(false);
  });

  it("keeps a single opted-in refusal after a refreshed view removes its button", async () => {
    const action: RuntimeOperatorActionControl = {
      actionId: "advance",
      label: "Advance",
      input: {},
      result: {
        title: "Outcome",
        fields: [{ name: "status", label: "Status" }],
      },
    };
    const render = async (available: boolean): Promise<void> => {
      await act(async () => {
        root.render(
          createElement(OperatorViewRenderer, {
            data: {
              view: {
                blocks: available ? [{ type: "action", ...action }] : [],
              },
            },
            components: { ...CSS_COMPONENTS, persistButtonResults: true },
            onAction: async () => ({ status: "Changed elsewhere" }),
            onOpenEntity: () => {},
          }),
        );
      });
    };
    await render(true);
    await clickButton("Advance");
    expect(container.querySelectorAll("[data-action-result]")).toHaveLength(1);
    await render(false);
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "Changed elsewhere",
    );
    await clickButton("Dismiss");
    expect(container.querySelectorAll("[data-action-result]")).toHaveLength(0);
  });

  it("keeps a sensitive action receipt when refreshed data removes its control", async () => {
    let finishAction: (value: unknown) => void = () => {};
    const actionResult = new Promise<unknown>((resolve) => {
      finishAction = resolve;
    });
    let copied = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string): Promise<void> => {
          copied = value;
        },
      },
    });
    const action: RuntimeOperatorActionControl = {
      actionId: "resend-invitation",
      label: "Resend",
      input: { invitationId: "inv-natalie" },
      confirmation: {
        kind: "static",
        message: "Create a new single-use setup link?",
      },
      result: {
        title: "Invitation setup",
        fields: [
          { name: "status", label: "Status" },
          {
            name: "setupUrl",
            label: "Single-use setup URL",
            copyable: true,
            sensitive: true,
          },
        ],
      },
    };
    const workspace = (
      rows: RuntimeStudioWorkspaceData["view"]["blocks"],
    ): RuntimeStudioWorkspaceData => ({ view: { blocks: rows } });
    const withInvitation = workspace([
      {
        type: "table",
        id: "invitations",
        empty: "No invitation history yet.",
        columns: [{ key: "person", label: "Person" }],
        rows: [
          {
            id: "inv-natalie",
            cells: { person: "Natalie" },
            actions: [action],
          },
        ],
      },
    ]);
    const withoutInvitation = workspace([
      {
        type: "table",
        id: "invitations",
        empty: "No invitation history yet.",
        columns: [{ key: "person", label: "Person" }],
        rows: [],
      },
    ]);
    const onAction = async (): Promise<unknown> => actionResult;

    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: withInvitation,
          onAction,
          onOpenEntity: () => {},
        }),
      );
    });
    await clickButton("Resend");
    await clickButton("Confirm action");

    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: withoutInvitation,
          onAction,
          onOpenEntity: () => {},
        }),
      );
    });
    await act(async () => {
      finishAction({
        status: "Delivery provider accepted the invitation.",
        setupUrl: "https://brain.test/setup?token=setup_latest",
      });
      await actionResult;
    });

    const receipt = container.querySelector('[data-block="action"]');
    expect(receipt?.textContent).toContain(
      "Delivery provider accepted the invitation.",
    );
    expect(receipt?.innerHTML).not.toContain("setup_latest");
    expect(receipt?.querySelector("[data-sensitive]")).not.toBeNull();
    await clickButton("Copy");
    expect(copied).toBe("https://brain.test/setup?token=setup_latest");
    await clickButton("Dismiss");
    expect(container.querySelector('[data-block="action"]')).toBeNull();
  });

  it("keeps a disclosure receipt through request key rotation, not after dismissal", async () => {
    const sent: unknown[] = [];
    const render = async (idempotencyKey: string): Promise<void> => {
      await act(async () => {
        root.render(
          <OperatorActionButton
            action={{
              actionId: "invite",
              label: "Invite",
              input: { idempotencyKey },
              form: {
                presentation: "disclosure",
                submitLabel: "Create invitation",
                fields: [],
              },
              result: {
                title: "Setup",
                fields: [
                  {
                    name: "url",
                    label: "Link",
                    sensitive: true,
                    copyable: true,
                  },
                ],
              },
            }}
            onAction={async (action) => {
              sent.push(action.input);
              return { url: "https://example.test/private" };
            }}
          />,
        );
      });
    };
    await render("first");
    const sheet = container.querySelector("details");
    if (!sheet) throw new Error("Missing invitation sheet");
    sheet.open = true;
    await clickButton("Create invitation");
    await render("next");
    expect(container.querySelector("details")?.open).toBe(true);
    expect(container.textContent).toContain("Copy");
    expect(container.innerHTML).not.toContain("example.test/private");
    await clickButton("Dismiss");
    expect(container.querySelector("[data-action-result]")).toBeNull();
    await clickButton("Create invitation");
    expect(sent).toEqual([
      { idempotencyKey: "first" },
      { idempotencyKey: "next" },
    ]);
  });

  it("submits typed form input and presents bounded action results", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    let copied = "";
    let permitted = false;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (value: string): Promise<void> => {
          if (!permitted) throw new Error("Clipboard unavailable");
          copied = value;
        },
      },
    });
    const action: RuntimeOperatorActionControl = {
      actionId: "invite",
      label: "Invite person",
      input: { idempotencyKey: "request-1" },
      form: {
        submitLabel: "Create invitation",
        fields: [
          {
            name: "displayName",
            label: "Display name",
            control: "text",
            required: true,
          },
          {
            name: "deliveryToken",
            label: "Delivery token",
            control: "text",
            required: true,
            secret: true,
          },
          {
            name: "role",
            label: "Role",
            control: "select",
            required: true,
            options: [
              { value: "trusted", label: "Trusted" },
              { value: "admin", label: "Admin" },
            ],
          },
        ],
      },
      result: {
        title: "Invitation setup",
        fields: [
          { name: "status", label: "Status" },
          {
            name: "setupUrl",
            label: "Single-use setup URL",
            copyable: true,
            sensitive: true,
          },
        ],
      },
    };
    const workspaceData: RuntimeStudioWorkspaceData = {
      view: { blocks: [{ type: "action", ...action }] },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: workspaceData,
          onAction: async (invocation) => {
            invocations.push(invocation);
            return {
              status: "Manual delivery pending",
              setupUrl: "https://brain.test/auth/setup/token-1",
              ignored: "not declared",
            };
          },
          onOpenEntity: () => {},
        }),
      );
    });

    const displayName = container.querySelector<HTMLInputElement>(
      'input[name="displayName"]',
    );
    const deliveryToken = container.querySelector<HTMLInputElement>(
      'input[name="deliveryToken"]',
    );
    const role = container.querySelector<HTMLSelectElement>(
      'select[name="role"]',
    );
    if (!displayName || !deliveryToken || !role) {
      throw new Error("Expected invitation form");
    }
    expect(deliveryToken.type).toBe("password");
    expect(deliveryToken.value).toBe("");
    displayName.value = "Ada Lovelace";
    deliveryToken.value = "private-token";
    role.value = "admin";
    await clickButton("Create invitation");

    expect(deliveryToken.value).toBe("");
    expect(invocations).toHaveLength(1);
    expect(invocations[0]?.input).toEqual({
      idempotencyKey: "request-1",
      displayName: "Ada Lovelace",
      deliveryToken: "private-token",
      role: "admin",
    });
    const result = container.querySelector("[data-action-result]");
    expect(result?.textContent).toContain("Manual delivery pending");
    expect(result?.innerHTML).not.toContain("token-1");
    expect(result?.textContent).not.toContain("not declared");
    expect(result?.querySelector("[data-sensitive]")).not.toBeNull();
    await clickButton("Copy");
    expect(result?.textContent).toContain("Copy failed");
    expect(result?.innerHTML).not.toContain("token-1");
    expect(copied).toBe("");
    permitted = true;
    await clickButton("Copy failed · Retry");
    expect(result?.textContent).toContain("Copied");
    expect(copied).toBe("https://brain.test/auth/setup/token-1");

    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: {
            view: {
              blocks: [
                {
                  type: "action",
                  ...action,
                  input: { idempotencyKey: "request-2" },
                },
              ],
            },
          },
          onAction: async () => ({}),
          onOpenEntity: () => {},
        }),
      );
    });
    expect(container.querySelector("[data-action-result]")).toBeNull();
  });

  it("presents nothing for a reply that carries none of the declared fields", () => {
    expect(
      presentedActionResult(
        {
          actionId: "move",
          label: "Move",
          input: {},
          result: {
            title: "Move",
            fields: [{ name: "status", label: "Outcome" }],
          },
        },
        {},
      ),
    ).toBeNull();
  });

  const newCard = async (reply: Record<string, string>): Promise<void> => {
    const data: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "action",
            actionId: "create",
            label: "New card",
            input: {},
            form: {
              presentation: "disclosure",
              submitLabel: "Add to To do",
              fields: [
                {
                  name: "title",
                  label: "Title",
                  control: "text",
                  required: true,
                },
              ],
            },
            result: {
              title: "New card",
              fields: [{ name: "status", label: "Outcome" }],
            },
          },
        ],
      },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data,
          onAction: async () => reply,
          onOpenEntity: () => {},
        }),
      );
    });
  };

  const fillAndSubmit = async (): Promise<void> => {
    const details = container.querySelector("details");
    const title = container.querySelector<HTMLInputElement>(
      'input[name="title"]',
    );
    if (!details || !title) throw new Error("Expected the New card form");
    details.open = true;
    title.value = "Order name badges";
    await clickButton("Add to To do");
  };

  it("closes and clears a form whose action reports nothing, without a result box", async () => {
    await newCard({});
    await fillAndSubmit();

    expect(container.querySelector("[data-action-result]")).toBeNull();
    expect(container.textContent).not.toContain("Completed.");
    expect(container.querySelector("details")?.open).toBe(false);
    expect(
      container.querySelector<HTMLInputElement>('input[name="title"]')?.value,
    ).toBe("");
  });

  it("keeps a form open with its result when the action reports one", async () => {
    await newCard({ status: "This card changed; add it again." });
    await fillAndSubmit();

    expect(container.querySelector("details")?.open).toBe(true);
    expect(container.textContent).not.toContain("Completed.");
    expect(
      container.querySelector("[data-action-result]")?.textContent,
    ).toContain("This card changed; add it again.");
  });

  it("lets an optional select be left empty, sending nothing for it", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    const data: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "action",
            actionId: "create",
            label: "New card",
            input: {},
            form: {
              submitLabel: "Add to To do",
              fields: [
                {
                  name: "title",
                  label: "Title",
                  control: "text",
                  required: true,
                },
                {
                  name: "assigneeId",
                  label: "Assign to",
                  control: "select",
                  required: false,
                  options: [
                    { value: "u-alex", label: "Alex Morgan" },
                    { value: "u-sam", label: "Sam Rivera" },
                  ],
                },
              ],
            },
          },
        ],
      },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data,
          onAction: async (invocation) => {
            invocations.push(invocation);
            return {};
          },
          onOpenEntity: () => {},
        }),
      );
    });

    const select = container.querySelector<HTMLSelectElement>(
      'select[name="assigneeId"]',
    );
    const title = container.querySelector<HTMLInputElement>(
      'input[name="title"]',
    );
    if (!select || !title) throw new Error("Expected the form");
    expect(
      Array.from(select.options).map((option) => option.textContent),
    ).toEqual(["None", "Alex Morgan", "Sam Rivera"]);
    expect(select.value).toBe("");
    title.value = "Order name badges";
    await clickButton("Add to To do");

    expect(invocations[0]?.input).toEqual({ title: "Order name badges" });
  });

  it("shows a prepared summary in the dialog and executes with its token", async () => {
    const invocations: RuntimeOperatorActionControl[] = [];
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: confirmingWorkspace({ kind: "prepared" }),
          onAction: async (action) => {
            invocations.push(action);
            return action.invocation?.mode === "prepare"
              ? {
                  kind: "prepared-confirmation",
                  token: "proof-1",
                  summary: "Removes 12 exported files.",
                  expiresAt: "2026-08-18T10:00:00.000Z",
                }
              : {};
          },
          onOpenEntity: () => {},
        }),
      );
    });

    await clickButton("Purge exports");

    expect(invocations).toHaveLength(1);
    expect(invocations[0]?.invocation?.mode).toBe("prepare");
    const dialog = document.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain("Removes 12 exported files.");

    await clickButton("Confirm action");
    expect(invocations).toHaveLength(2);
    expect(invocations[1]?.invocation).toEqual({
      mode: "execute",
      token: "proof-1",
    });
  });
});

const detailData = (open?: {
  forId: string;
  title: string;
}): RuntimeStudioWorkspaceData => ({
  view: {
    title: "Inbox",
    blocks: [
      {
        type: "detail",
        id: "inbox",
        queryKey: "selected",
        empty: "Select an item to read it.",
        master: {
          type: "list",
          id: "inbox-items",
          empty: "Nothing needs attention.",
          items: [
            {
              id: "mail-1",
              title: "Collaboration request",
              link: { kind: "detail", itemId: "mail-1" },
            },
            { id: "mail-2", title: "Invoice awaiting approval" },
          ],
        },
        ...(open
          ? {
              open: {
                ...open,
                blocks: [
                  {
                    type: "text",
                    id: "original",
                    text: "The original message body.",
                  },
                ],
              },
            }
          : {}),
      },
    ],
  },
});

describe("OperatorViewRenderer master/detail", () => {
  let restoreGlobals: RestoreGlobals;
  let windowInstance: Window;
  let root: Root;
  let container: HTMLElement;

  beforeEach(() => {
    windowInstance = new Window({ url: "https://brain.test/studio" });
    restoreGlobals = installDomGlobals(windowInstance, {
      Event: windowInstance.Event,
    });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    await windowInstance.happyDOM.abort();
    windowInstance.close();
    restoreGlobals();
  });

  it("renders the collection beside the open item and marks the open row", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: detailData({ forId: "mail-1", title: "Collaboration request" }),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { selected: "mail-1" },
      }),
    );

    expect(html).toContain("data-detail-master");
    expect(html).toContain("data-operator-detail-pane");
    expect(html).toContain('data-open="true"');
    expect(html).toContain("The original message body.");
    // The open row is marked from the detail's forId, not a per-item flag.
    expect(html).toContain('aria-current="true"');
    expect(html).not.toContain("Select an item to read it.");
  });

  it("opens a card of a matrix master beside its columns", async () => {
    const board = (open?: string): RuntimeStudioWorkspaceData => ({
      view: {
        title: "Board",
        blocks: [
          {
            type: "detail",
            id: "board-detail",
            queryKey: "card",
            empty: "Select a card.",
            master: {
              type: "matrix",
              id: "board",
              columns: 2,
              cells: [
                {
                  id: "open",
                  label: "To do",
                  empty: "Nothing waiting.",
                  items: [
                    {
                      id: "card-1",
                      title: "Book the venue",
                      link: { kind: "detail", itemId: "card-1" },
                    },
                  ],
                },
                {
                  id: "done",
                  label: "Done",
                  empty: "Nothing done.",
                  items: [],
                },
              ],
            },
            ...(open
              ? {
                  open: {
                    forId: open,
                    title: "Book the venue",
                    blocks: [
                      { type: "text", id: "card-text", text: "Venue for May." },
                    ],
                  },
                }
              : {}),
          },
        ],
      },
    });
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: board("card-1"),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { card: "card-1" },
      }),
    );
    expect(html).toContain("data-operator-detail-pane");
    expect(html).toContain("Venue for May.");
    expect(html).toContain("To do");
    expect(html).toContain('aria-current="true"');
    // Beside an open card the columns stack, so cards stay readable.
    expect(html).toContain('data-columns="1"');
    expect(
      renderToStaticMarkup(
        createElement(OperatorViewRenderer, {
          data: board(),
          onAction: async () => ({}),
          onOpenEntity: () => {},
          query: {},
        }),
      ),
    ).toContain('data-columns="2"');

    const queries: unknown[] = [];
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: board(),
          onAction: async () => ({}),
          onOpenEntity: () => {},
          query: {},
          onQueryChange: (query) => queries.push(query),
        }),
      );
    });
    const card = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).find(
      (candidate) => String(candidate.textContent).trim() === "Book the venue",
    );
    if (!card) throw new Error("Expected an openable card");
    await act(async () => card.click());
    expect(queries).toEqual([{ card: "card-1" }]);
  });

  it("opens a row through canonical query state rather than a navigation", async () => {
    const queries: unknown[] = [];
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: detailData(),
          onAction: async () => ({}),
          onOpenEntity: () => {},
          query: { urgency: "high", offset: 20 },
          onQueryChange: (query) => queries.push(query),
        }),
      );
    });

    const open = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).find(
      (candidate) =>
        String(candidate.textContent).trim() === "Collaboration request",
    );
    if (!open) throw new Error("Expected an openable master row");
    await act(async () => open.click());

    expect(queries).toEqual([
      { urgency: "high", offset: 20, selected: "mail-1" },
    ]);
  });

  it("opens a record from its trailing link without stretching the title or navigating away", async () => {
    const queries: unknown[] = [];
    const launches: unknown[] = [];
    const block = detailData().view.blocks[0];
    if (block?.type !== "detail" || block.master.type !== "list")
      throw new Error("Expected list-backed detail fixture");
    const master = block.master;
    const item = master.items[0];
    if (!item) throw new Error("Expected fixture record");
    windowInstance.document.head.innerHTML = `<style>${operatorViewStylexCSS}</style>`;
    await act(async () =>
      root.render(
        createElement(OperatorViewRenderer, {
          data: {
            view: {
              blocks: [
                {
                  ...block,
                  master: {
                    ...master,
                    items: [
                      {
                        ...item,
                        link: undefined,
                        links: [
                          {
                            label: "Review",
                            target: { kind: "detail", itemId: item.id },
                          },
                        ],
                      },
                    ],
                  },
                },
              ],
            },
          },
          onAction: async () => ({}),
          onOpenEntity: () => {},
          onLaunch: (launch) => launches.push(launch),
          query: { tab: "invitations", state: "pending", offset: 20 },
          onQueryChange: (query) => queries.push(query),
        }),
      ),
    );
    const row = container.querySelector("li");
    const review = container.querySelector<HTMLButtonElement>(
      '[data-record-trailing="true"] button',
    );
    if (!row || !review) throw new Error("Missing trailing record link");
    expect(review.textContent).toBe("Review");
    expect(row.querySelector("strong button")).toBeNull();
    // The default compact host keeps its own density alignment.
    expect(window.getComputedStyle(row).alignItems).toBe("start");
    await act(async () => review.click());
    expect(queries).toEqual([
      { tab: "invitations", state: "pending", offset: 20, selected: item.id },
    ]);
    expect(launches).toEqual([]);
  });

  it("writes query-backed tab selection through host state", async () => {
    const queries: unknown[] = [];
    const tabbed: RuntimeStudioWorkspaceData = {
      view: {
        blocks: [
          {
            type: "tabs",
            id: "administration-tabs",
            label: "Administration sections",
            defaultTab: "people",
            queryKey: "tab",
            tabs: [
              {
                id: "people",
                label: "People",
                blocks: [{ type: "text", text: "People roster" }],
              },
              {
                id: "audit",
                label: "Audit",
                blocks: [{ type: "text", text: "Audit history" }],
              },
            ],
          },
        ],
      },
    };
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: tabbed,
          onAction: async () => undefined,
          onOpenEntity: () => {},
          query: {
            selected: "audit-event-1",
            offset: 25,
            action: "auth.user.updated",
          },
          onQueryChange: (query) => queries.push(query),
        }),
      );
    });

    const auditTab = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
    ).find((candidate) => String(candidate.textContent).trim() === "Audit");
    if (!auditTab) throw new Error("Expected Audit tab");
    await act(async () => auditTab.click());

    expect(queries).toEqual([{ tab: "audit" }]);
  });

  it("clears the open item from query state through the back control", async () => {
    const queries: unknown[] = [];
    await act(async () => {
      root.render(
        createElement(OperatorViewRenderer, {
          data: detailData({ forId: "mail-1", title: "Collaboration request" }),
          onAction: async () => ({}),
          onOpenEntity: () => {},
          query: { urgency: "high", selected: "mail-1" },
          onQueryChange: (query) => queries.push(query),
        }),
      );
    });

    const back =
      container.querySelector<HTMLButtonElement>("[data-detail-back]");
    if (!back) throw new Error("Expected a back control");
    await act(async () => back.click());

    expect(queries).toEqual([{ urgency: "high" }]);
  });
});

describe("OperatorViewRenderer detail pending state", () => {
  it("marks the requested row and shows the pane before its content arrives", () => {
    // Query asks for a row the view has not returned yet: the load is in
    // flight, which must read differently from nothing being open.
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: detailData(),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { selected: "mail-1" },
        onQueryChange: () => {},
      }),
    );

    expect(html).toContain('data-open="true"');
    expect(html).toContain('aria-current="true"');
    // A slow source must read as loading, never as nothing having happened.
    expect(html).toContain("Loading…");
  });

  it("gives the collection the full measure when nothing is requested", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: detailData(),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: {},
        onQueryChange: () => {},
      }),
    );

    expect(html).toContain('data-open="false"');
    expect(html).not.toContain("data-operator-detail-pane");
    expect(html).not.toContain('aria-current="true"');
  });
});

describe("OperatorViewRenderer head", () => {
  it("renders the eyebrow, description and status beside the title", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            kicker: "Durability operations",
            title: "Content sync",
            description: "Keep the entity database and Git remote converged.",
            status: {
              label: "Healthy",
              detail: "last settled 4m ago",
              tone: "good",
            },
            blocks: [],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );

    expect(html).toContain("Durability operations");
    expect(html).toContain("Content sync");
    expect(html).toContain(
      "Keep the entity database and Git remote converged.",
    );
    expect(html).toContain("Healthy");
    expect(html).toContain("last settled 4m ago");
    expect(html).toContain('data-tone="good"');
  });
});

describe("OperatorViewRenderer pagination", () => {
  const paged = (offset: number, total = 24): RuntimeStudioWorkspaceData => ({
    view: {
      title: "Inbox",
      blocks: [
        {
          type: "query",
          id: "q",
          controls: [],
          pagination: { offset, limit: 10, total },
        },
      ],
    },
  });

  it("states the window and offers both directions", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: paged(10),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { offset: 10, limit: 10 },
        onQueryChange: () => {},
      }),
    );

    // The control replaces the page, so it must say where it is and let the
    // operator go back — "Load more" promised an append it never did.
    expect(html).toContain("11–20 of 24");
    expect(html).toContain("Previous");
    expect(html).toContain("Next");
  });

  it("keeps a single page quiet and leaves an escape from an emptied later page", () => {
    const render = (offset: number): string =>
      renderToStaticMarkup(
        createElement(OperatorViewRenderer, {
          data: paged(offset, 3),
          onAction: async () => ({}),
          onOpenEntity: () => {},
        }),
      );
    const single = render(0);
    expect(single).toContain("Showing 1–3 of 3");
    expect(single).not.toContain("Previous");
    expect(single).not.toContain("Next");
    const stale = render(20);
    expect(stale).toContain("No items on this page · 3 total");
    expect(stale).toContain("Previous");
    expect(stale).not.toContain("21–3");
    expect(operatorViewStylexCSS).not.toContain(".declarative-query");
  });

  it("disables the direction it cannot go", () => {
    const first = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: paged(0),
        onAction: async () => ({}),
        onOpenEntity: () => {},
        query: { offset: 0, limit: 10 },
        onQueryChange: () => {},
      }),
    );
    expect(first).toContain("1–10 of 24");
    expect(first).toMatch(/Previous<\/button>/);
    expect(first).toContain('disabled=""');
  });
});

describe("sidebar card readouts", () => {
  // A card in the aside column is roughly 220px of content box. Every block a
  // widget may put there has to survive that measure, because a source like
  // site-builder's Site health emits free-form build detail, not the one-word
  // states the rest of the fixture uses.

  it("lets a long grouped readout wrap instead of holding it on one line", () => {
    // white-space: nowrap here pushed a 90-character build detail straight out
    // of the card and off the document.
    // The shared fact component tests apply these compiled styles to both densities.
    expect(operatorViewStylexCSS).toContain("overflow-wrap:anywhere");
    expect(operatorViewStylexCSS).toContain("flex-wrap:wrap");
    expect(operatorViewStylexCSS).not.toContain(".declarative-group");
  });

  it("sizes stats to the card rather than breaking a state mid-word", () => {
    // The body grid's 128px minimum track needs 257px for two stats, which a
    // 220px card cannot give without opening up.
    expect(operatorViewStylexCSS).toContain("minmax(min(128px,100%),1fr)");
    expect(operatorViewStylexCSS).toContain("overflow-wrap:anywhere");
  });

  it("keeps the line breaks a notice authored", () => {
    expect(operatorViewStylexCSS).toContain("white-space:pre-line");
  });

  it("renders one failure per line in a joined notice", () => {
    const html = renderToStaticMarkup(
      createElement(OperatorViewRenderer, {
        data: {
          view: {
            title: "Site health",
            blocks: [
              {
                type: "notice",
                id: "build-failures",
                title: "Previous build failures",
                tone: "error",
                text: "production · job-7f21c: Route failed.\npreview · job-7f20a: Timed out.",
              },
            ],
          },
        },
        onAction: async () => ({}),
        onOpenEntity: () => {},
      }),
    );
    // The separator has to reach the DOM for pre-line to have anything to keep.
    expect(html).toContain("job-7f21c");
    expect(html).toContain("job-7f20a");
    expect(html).toMatch(/Route failed\.\s*\n\s*preview/);
  });
});

describe("author-supplied text cannot break the page", () => {
  // The protocol lets a source spend 500 characters on a list title, 4,000 on a
  // description, and 160 on each tag or badge. This renderer decides width from
  // the block's meaning, so none of those may reach past their column.

  it("breaks unbroken tokens in list text", () => {
    expect(operatorViewStylexCSS).toContain("overflow-wrap:anywhere");
  });

  // Badge measure and wrapping are covered against compiled CSS in operator-list.test.tsx.
});

it("does not depend on legacy renderer selectors", () => {
  for (const selector of [
    ".declarative-spatial",
    ".declarative-links",
    ".declarative-inline-link",
    ".declarative-head",
    ".declarative-matrix",
  ])
    expect(operatorViewStylexCSS).not.toContain(selector);
});
