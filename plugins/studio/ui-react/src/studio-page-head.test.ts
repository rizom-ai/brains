import { describe, expect, it } from "bun:test";
import type { RuntimeStudioOperatorView } from "@brains/plugins";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StudioWorkspaceInfo } from "./api";
import { Window } from "happy-dom";
import {
  declarativeStudioPageHead,
  StudioPageHead,
  studioAccessRequirement,
} from "./studio-page-head";

const workspace: StudioWorkspaceInfo = {
  id: "admin:administration",
  section: "brain",
  pluginId: "admin",
  label: "Administration",
  rendererName: "DeclarativeOperatorWorkspace",
  priority: 10,
  permission: "admin",
  entityTypes: [],
};

const view: RuntimeStudioOperatorView = {
  kicker: "Access administration",
  description: "Manage people and security history.",
  status: { label: "Healthy", detail: "No open incidents", tone: "good" },
  primaryAction: {
    actionId: "add-person",
    label: "Add person",
    input: {},
  },
  blocks: [
    {
      type: "stats",
      items: [
        { label: "People", value: 3 },
        { label: "Attention", value: 1, tone: "warn" },
      ],
    },
    {
      type: "notice",
      tone: "neutral",
      text: "Review access regularly.",
    },
  ],
};

describe("Studio page-head normalization", () => {
  it("derives access wording only from the host-enforced floor", () => {
    expect(studioAccessRequirement("public")).toEqual({
      kind: "session",
      label: "Signed in",
    });
    expect(studioAccessRequirement("trusted")).toEqual({
      kind: "permission",
      label: "Trusted",
    });
    expect(studioAccessRequirement("admin")).toEqual({
      kind: "permission",
      label: "Admin only",
    });
  });

  it("maps current declarative semantics without consuming their blocks", () => {
    const head = declarativeStudioPageHead(workspace, view);

    expect(head).toEqual({
      kicker: "Access administration",
      access: { kind: "permission", label: "Admin only" },
      title: "Administration",
      description: "Manage people and security history.",
      status: { label: "Healthy", detail: "No open incidents", tone: "good" },
      totals: [],
      primaryAction: {
        actionId: "add-person",
        label: "Add person",
        input: {},
      },
    });
    expect(view.blocks).toHaveLength(2);
  });

  it("renders one bounded head grammar with host and source semantics", () => {
    const html = renderToStaticMarkup(
      createElement(StudioPageHead, {
        model: {
          kicker: "Access administration",
          access: { kind: "permission", label: "Admin only" },
          title: "Administration",
          metadata: ["3 people", "1 needs attention"],
          description: "Manage people and security history.",
          status: { label: "Healthy", tone: "good" },
          totals: [{ label: "Invitations", value: 1, tone: "warn" }],
        },
        action: createElement("button", { type: "button" }, "Add person"),
      }),
    );

    expect(html).toContain('data-studio-page-head="true"');
    expect(html).toContain('data-has-totals="true"');
    expect(html).not.toContain("Access administration");
    expect(html).not.toContain("Admin only");
    expect(html).not.toContain("studio-head-chip");
    expect(html).toContain("Administration");
    expect(html).toContain("3 people");
    expect(html).toContain("Healthy");
    expect(html).toContain("Invitations");
    expect(html).toContain('data-studio-primary-action="true"');
    expect(html.match(/Add person/g)).toHaveLength(1);
  });

  it("keeps actionable warning details without turning them into pills", () => {
    const html = renderToStaticMarkup(
      createElement(StudioPageHead, {
        model: {
          title: "Publishing",
          access: studioAccessRequirement("trusted"),
          totals: [],
          status: {
            label: "Blocked",
            detail: "Connect a publishing destination",
            tone: "warn",
          },
        },
      }),
    );
    expect(html).toContain("Blocked");
    expect(html).toContain("Connect a publishing destination");
    expect(html).toContain('data-tone="warn"');
    expect(html).not.toContain("studio-head-chip");
  });

  it("compiles the approved heading hierarchy and keeps primary actions in the head at both widths", async () => {
    const { readStudioStylesheet } =
      await import("../../test/ui-asset-fixture");
    const css = await readStudioStylesheet();
    expect(css).toContain("-webkit-line-clamp:2");
    expect(css).toContain("-webkit-line-clamp:3");
    for (const [width, size] of [
      [1440, "36px"],
      [390, "26px"],
    ] as const) {
      const window = new Window({ width });
      try {
        window.document.head.innerHTML = `<style>:root{--console-display:Georgia;--console-text:#222}${css}</style>`;
        window.document.body.innerHTML = renderToStaticMarkup(
          createElement(StudioPageHead, {
            model: {
              title: "Content sync",
              access: studioAccessRequirement("admin"),
              totals: [],
            },
            action: createElement("button", { type: "button" }, "Sync now"),
          }),
        );
        const title = window.document.querySelector("h1");
        const action = window.document.querySelector(
          ".studio-page-head-action",
        );
        if (!title || !action)
          throw new Error("Missing page heading or primary action");
        expect(window.getComputedStyle(title).fontSize).toBe(size);
        expect(window.getComputedStyle(title).fontWeight).toBe("600");
        expect(window.getComputedStyle(action).position).toBe("relative");
      } finally {
        await window.happyDOM.abort();
      }
    }
  });

  it("lists a view's status facts under the title, each with its tone", () => {
    const head = declarativeStudioPageHead(workspace, {
      facts: [
        { label: "Brain running", tone: "good" },
        { label: "1 failed job", tone: "warn" },
      ],
      blocks: [],
    });
    const html = renderToStaticMarkup(
      createElement(StudioPageHead, { model: head }),
    );

    expect(head.facts).toHaveLength(2);
    expect(html).toMatch(
      /<ul[^>]*aria-label="Status"[^>]*>.*Brain running.*1 failed job.*<\/ul>/,
    );
    expect(html).toContain('data-tone="good"');
    expect(html).toContain('data-tone="warn"');
  });

  it("says under the title what the page is for, kept as the head's only content on a phone", () => {
    const model = {
      access: studioAccessRequirement("public"),
      title: "Your account",
      totals: [],
    };
    const plain = renderToStaticMarkup(
      createElement(StudioPageHead, { model }),
    );
    const html = renderToStaticMarkup(
      createElement(StudioPageHead, {
        model,
        intro: "Only you see this page.",
      }),
    );

    expect(html).toMatch(
      /<\/h1>.*<p class="studio-page-head-intro [^"]*">Only you see this page\.<\/p>/,
    );
    expect(plain).not.toContain("studio-page-head-intro");
    // Without an intro a bare head is hidden on a phone; with one it shows.
    const headClass = (markup: string): string =>
      /<header class="([^"]*)"/.exec(markup)?.[1] ?? "";
    expect(headClass(html)).not.toBe(headClass(plain));
  });

  it("prefers a source title and otherwise falls back to the admitted workspace", () => {
    expect(
      declarativeStudioPageHead(workspace, { title: "People", blocks: [] })
        .title,
    ).toBe("People");
    expect(declarativeStudioPageHead(workspace, { blocks: [] }).title).toBe(
      "Administration",
    );
  });
});

describe("a page head with an item open", () => {
  const model = {
    title: "Inbox",
    access: { kind: "permission" as const, label: "Trusted" as const },
    status: { label: "3 open", tone: "neutral" as const },
    totals: [{ label: "High priority", value: 1, tone: "warn" as const }],
  };
  it("steps aside on a phone, where the top bar names the item's page and leads back", () => {
    const open = renderToStaticMarkup(
      createElement(StudioPageHead, {
        model,
        back: { label: "Inbox", onBack: () => {} },
        itemOpen: true,
      }),
    );
    expect(open).toContain('data-studio-item-open="true"');
    const closed = renderToStaticMarkup(
      createElement(StudioPageHead, { model }),
    );
    expect(closed).toContain('data-studio-item-open="false"');
  });
});
