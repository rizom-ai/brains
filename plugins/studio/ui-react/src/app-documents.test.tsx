/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { styleGuideFrontmatterSchema } from "@brains/contracts";
import { zodFieldToStudioWidget } from "../../src/config";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import type { FieldDescriptor } from "./api";
import {
  renderCapabilityView,
  stringField,
  textField,
} from "./app-view-fixture";

const compiledStyles = await readStudioStylesheet();

describe("bodyless entity editor layout", () => {
  for (const width of [1440, 768, 390]) {
    for (const hasBody of [false, true]) {
      it(`uses the available form width at ${width}px with hasBody=${hasBody}`, async () => {
        const window = new Window({ width });
        try {
          const doc = window.document;
          doc.head.innerHTML = `<style>:root{--console-rule-strong:black}${compiledStyles}</style>`;
          doc.body.innerHTML = renderCapabilityView(
            {
              canRead: true,
              canCreate: false,
              canUpdate: false,
              canDelete: false,
              canExtract: false,
              canPublish: false,
              canAssist: false,
            },
            "edit",
            // Beside a body the title is the heading; Summary stays a field.
            { hasBody, fields: [stringField, textField] },
          );
          const properties = doc.querySelector(
            "[data-studio-editor] [data-studio-properties]",
          );
          if (!properties) throw new Error("Missing Properties form");
          // Beside a document Properties are its inspector, on the right; a
          // phone stacks them; a bodyless record uses the whole width.
          expect(window.getComputedStyle(properties).gridColumn).toBe(
            !hasBody ? "1 / -1" : width <= 640 ? "1" : "2",
          );
          expect(properties.querySelector("fieldset")?.disabled).toBe(true);
          expect(properties.querySelector("input, textarea")).not.toBeNull();
          expect(
            doc.querySelector("[data-studio-editor] section") !== null,
          ).toBe(hasBody);
          if (!hasBody) {
            expect(window.getComputedStyle(properties).borderLeftWidth).toBe(
              "0px",
            );
            expect(doc.body.textContent).not.toContain("This type has no body");
          }
          expect(doc.querySelector(".studio-editor-head-save") !== null).toBe(
            hasBody,
          );
        } finally {
          await window.happyDOM.close();
        }
      });
    }
  }
});

describe("System editor presentation", () => {
  const readonlyCapabilities = {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  for (const width of [1440, 768, 390]) {
    for (const [entityType, presentation] of [
      ["anchor-profile", "form"],
      ["brain-character", "form"],
      ["style-guide", "form"],
      ["site-info", "form"],
      ["agent", "form"],
      ["prompt", "document"],
      ["skill", "document"],
      ["playbook", "document"],
      ["swot", "document"],
      ["post", "split"],
    ] satisfies Array<[string, string]>) {
      it(`renders ${entityType} as ${presentation} at ${width}px without dropping body or permissions`, async () => {
        const window = new Window({ width });
        try {
          const doc = window.document;
          doc.head.innerHTML = `<style>${compiledStyles}</style>`;
          doc.body.innerHTML = renderCapabilityView(
            readonlyCapabilities,
            "edit",
            { entityType, hasBody: true },
          );
          const editor = doc.querySelector("[data-studio-editor]");
          expect(editor?.getAttribute("data-editor-presentation")).toBe(
            presentation,
          );
          expect(editor?.querySelector("fieldset")?.disabled).toBe(true);
          expect(editor?.textContent).toContain("Post body");
          if (presentation !== "split") {
            expect(doc.querySelector(".studio-mobile-tabs")).toBeNull();
            expect(doc.querySelector(".studio-editor-head-save")).toBeNull();
            const content = editor?.querySelector(
              "[data-studio-editor-content]",
            );
            if (!content) throw new Error("Missing scroll owner");
            expect(window.getComputedStyle(content).overflowY).toBe("auto");
            expect(window.getComputedStyle(content).gridRow).toBe("2");
            // The plain Markdown is one quiet step away at every width.
            const toggle = editor?.querySelector("[data-markdown-toggle]");
            if (!toggle) throw new Error("Missing Markdown toggle");
            expect(window.getComputedStyle(toggle).display).not.toBe("none");
          }
          const disclosure = editor?.querySelector(
            "details[data-studio-properties]",
          );
          expect(!!disclosure).toBe(presentation === "document");
          if (disclosure) expect(disclosure.hasAttribute("open")).toBe(false);
        } finally {
          await window.happyDOM.close();
        }
      });
    }
  }
});

it("keeps exact timestamps in semantic Library and System collection metadata", async () => {
  const window = new Window();
  try {
    for (const entityType of ["post", "prompt"]) {
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          canPublish: false,
          canExtract: false,
          canAssist: false,
        },
        "browse",
        { entityType },
      );
      const time = window.document.querySelector("[data-studio-record] time");
      expect(time?.getAttribute("datetime")).toBe("2026-07-01T00:00:00.000Z");
      expect(time?.getAttribute("title")).toBe("2026-07-01T00:00:00.000Z");
      expect(time?.textContent).toBeTruthy();
    }
  } finally {
    await window.happyDOM.close();
  }
});

describe("System mockup alignment", () => {
  const capabilities = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  for (const [entityType, heading] of [
    ["anchor-profile", "Story"],
    ["style-guide", "Guidance"],
    ["prompt", "Instructions"],
    ["skill", "Capability notes"],
    ["playbook", "Procedure"],
    ["swot", "Analysis"],
    ["agent", "Profile and capabilities"],
  ] satisfies Array<[string, string]>) {
    it(`names the supported ${entityType} body and explains its purpose`, () => {
      const html = renderCapabilityView(capabilities, "edit", { entityType });
      expect(html).toContain(`>${heading}</h2>`);
      expect(html).toContain("data-studio-system-intro");
      expect(html).toContain('data-editor="codemirror6"');
    });
  }
  for (const width of [1440, 768, 390]) {
    it(`renders real Style guide schema groups and usable fields at ${width}px`, async () => {
      const window = new Window({ width });
      try {
        const fields = Object.entries(styleGuideFrontmatterSchema.shape).map(
          ([name, schema]) => zodFieldToStudioWidget(name, schema),
        );
        window.document.head.innerHTML = `<style>${compiledStyles}</style>`;
        window.document.body.innerHTML = renderCapabilityView(
          capabilities,
          "edit",
          {
            entityType: "style-guide",
            fields,
            frontmatter: {
              name: "Editorial style",
              messaging: { positioning: "Evidence first" },
              voice: { summary: "Clear and candid", traits: ["Precise"] },
              visual: { artDirection: "Editorial" },
            },
          },
        );
        const form = window.document.querySelector(
          "[data-studio-system-fields]",
        );
        expect(form).not.toBeNull();
        for (const name of ["Messaging", "Voice", "Visual"])
          expect(form?.textContent).toContain(name);
        expect(
          form?.querySelector('[data-studio-field="structured"]'),
        ).toBeNull();
        expect(
          [...window.document.querySelectorAll("textarea")].some(
            (input) => input.value === "Clear and candid" && !input.disabled,
          ),
        ).toBe(true);
        const grid = form?.querySelector("[data-studio-system-grid]");
        if (!grid) throw new Error("Missing field grid");
        expect(window.getComputedStyle(grid).gridTemplateColumns).toBe(
          width > 1000 ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)",
        );
      } finally {
        await window.happyDOM.close();
      }
    });
  }
  it("keeps System collections contextual and does not advertise denied creation", () => {
    const html = renderCapabilityView(
      { ...capabilities, canCreate: false },
      "browse",
      { entityType: "agent" },
    );
    expect(html).toContain("data-studio-system-intro");
    expect(html).toContain("Post one");
    expect(html).not.toContain("New agent");
    // One page of agents: the heading counts them, so there is no pager.
    expect(html).not.toContain("pagination");
  });
  it("presents a list of groups as items to open and edit, not disabled JSON", () => {
    const html = renderCapabilityView(capabilities, "edit", {
      entityType: "anchor-profile",
      fields: [
        {
          name: "socialLinks",
          label: "Social links",
          widget: "list",
          required: false,
          fields: [{ name: "url", label: "URL", widget: "string" }],
        },
      ],
      frontmatter: { socialLinks: [{ url: "https://example.org" }] },
    });
    // Each item titled by what it holds, closed until opened; never raw
    // JSON and no longer read-only.
    expect(html).toContain("https://example.org");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Add a social link");
    expect(html).not.toContain("Read-only structured field");
    expect(html).not.toContain("&quot;url&quot;");
  });
  it("omits unset optional profile fields without hiding required values or zero counts", () => {
    const html = renderCapabilityView(
      { ...capabilities, canUpdate: false },
      "edit",
      {
        entityType: "agent",
        fields: [
          { name: "name", label: "Name", widget: "text", required: true },
          {
            name: "cardUri",
            label: "Card URI",
            widget: "text",
            required: false,
          },
          {
            name: "cardFailureCount",
            label: "Failures",
            widget: "number",
            required: false,
          },
        ],
        frontmatter: { name: "Network peer", cardFailureCount: 0 },
      },
    );
    expect(html).not.toContain("Card URI");
    expect(html).toContain("Network peer");
    expect(html).toContain("Failures");
  });
  it("renders a read-only Agent as a readable profile rather than disabled inputs", () => {
    const html = renderCapabilityView(
      { ...capabilities, canUpdate: false },
      "edit",
      { entityType: "agent" },
    );
    const window = new Window();
    window.document.body.innerHTML = html;
    const properties = window.document.querySelector(
      "[data-studio-properties]",
    );
    expect(properties?.querySelector("dl")).not.toBeNull();
    expect(properties?.querySelector("input, textarea, select")).toBeNull();
    expect(properties?.textContent).toContain("Post one");
    expect(html).not.toContain("Save changes");
    window.close();
  });
});

describe("document action emphasis", () => {
  it.each([false, true])(
    "keeps clean saves available and emphasizes dirty=%s",
    (dirty) => {
      const html = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
          canExtract: true,
          canPublish: true,
          canAssist: true,
        },
        "edit",
        { dirty },
      );
      const save = html.match(/<button[^>]*studio-editor-head-save[^>]*>/)?.[0];
      expect(save).toContain(`data-variant="${dirty ? "default" : "outline"}"`);
      expect(save).not.toContain("disabled");
    },
  );
});

describe("saving drafts and published entries", () => {
  const all = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: true,
    canPublish: true,
    canAssist: true,
  };
  const status: FieldDescriptor = {
    name: "status",
    label: "Status",
    widget: "select",
    options: ["draft", "published"],
  };
  const render = (
    state: "draft" | "published",
    dirty: boolean,
    site = false,
  ): string =>
    renderCapabilityView(all, "edit", {
      dirty,
      site,
      fields: [stringField, status],
      frontmatter: { title: "Post one", status: state },
    });

  it("shows a draft's save state where other entries have Save changes", () => {
    const clean = render("draft", false);
    expect(clean).toContain("studio-editor-head-save-status");
    expect(clean).toContain(">Saved<");
    expect(clean).not.toMatch(/<button[^>]*studio-editor-head-save[ "]/);
    expect(render("draft", true)).toContain(">Unsaved changes<");
  });

  it("offers a separate website step only for a saved published post with Site access", () => {
    const published = render("published", false, true);
    expect(published).toContain("The website updates separately.");
    expect(published).toContain(">Open Site</button>");
    expect(render("draft", false, true)).not.toContain(">Open Site</button>");
    expect(render("published", true, true)).not.toContain(
      ">Open Site</button>",
    );
    expect(render("published", false)).not.toContain(">Open Site</button>");
  });

  it("names a published entry's save for what it does", () => {
    const html = render("published", true);
    expect(html.replace(/<[^>]+>/g, "")).toContain("Publish changes");
    expect(html).not.toContain("studio-editor-head-save-status");
  });
});
