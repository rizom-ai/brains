/** @jsxImportSource react */
import { expect, it } from "bun:test";
import { Window } from "happy-dom";
import * as stylex from "@stylexjs/stylex";
import { StudioCreationLayout, StudioFolderTrail } from "./studio-hierarchy";
import { hierarchyStyles } from "./studio-hierarchy.styles";
import { renderToStaticMarkup } from "react-dom/server";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import { studioCollectionQuerySchema } from "../../src/collection-query";
import type { EntityDetail, FieldDescriptor } from "./api";
import { renderCapabilityView } from "./app-view-fixture";

const compiledStyles = await readStudioStylesheet();

it("blocks pristine singleton creation, not existing document no-op saves", () => {
  for (const mode of ["create", "edit"] as const) {
    for (const singleton of [true, false]) {
      for (const dirty of [true, false]) {
        const browser = new Window();
        browser.document.body.innerHTML = renderCapabilityView(
          {
            canRead: true,
            canCreate: true,
            canUpdate: true,
            canDelete: true,
            canExtract: false,
            canPublish: false,
            canAssist: false,
          },
          mode,
          { singleton, dirty, hasBody: false },
        );
        const save = browser.document.querySelector(".studio-editor-head-save");
        expect(save).not.toBeNull();
        expect(save?.hasAttribute("disabled")).toBe(
          mode === "create" && singleton && !dirty,
        );
        browser.close();
      }
    }
  }
});

it("offers AI suggestions only for groups editors may type into", () => {
  const list = (name: string, label: string): FieldDescriptor => ({
    name,
    label,
    widget: "list",
    required: false,
    field: { name: "value", label: "Value", widget: "string" },
  });
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: true,
    },
    "edit",
    {
      fields: [list("clients", "Clients"), list("areas", "Areas")],
      frontmatter: { clients: ["Acme"], areas: ["Field notes"] },
      groupings: {
        items: [
          {
            key: "clients",
            label: "Clients",
            field: "clients",
            types: ["post"],
            rules: { multiple: false, values: ["Acme", "Beta"] },
          },
          { key: "areas", label: "Areas", field: "areas", types: ["post"] },
        ],
        active: null,
        onSelect: () => {},
      },
    },
  );
  // A model never sees the closed list, so it could only propose values
  // the save would refuse.
  expect(html).not.toContain("Suggest clients");
  expect(html).toContain("Suggest areas");
});

it("withholds assist from closed lists on system-designed documents too", () => {
  const list = (name: string, label: string): FieldDescriptor => ({
    name,
    label,
    widget: "list",
    required: false,
    field: { name: "value", label: "Value", widget: "string" },
  });
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canExtract: false,
      canPublish: false,
      canAssist: true,
    },
    "edit",
    {
      entityType: "playbook",
      fields: [list("clients", "Clients"), list("areas", "Areas")],
      frontmatter: { clients: ["Acme"], areas: ["Field notes"] },
      groupings: {
        items: [
          {
            key: "clients",
            label: "Clients",
            field: "clients",
            types: ["playbook"],
            rules: { multiple: false, values: ["Acme", "Beta"] },
          },
          { key: "areas", label: "Areas", field: "areas", types: ["playbook"] },
        ],
        active: null,
        onSelect: () => {},
      },
    },
  );
  // A model never sees the closed list, so it could only propose values
  // the save would refuse.
  expect(html).not.toContain("Suggest clients");
  expect(html).toContain("Suggest areas");
});

it("uses page terminology throughout site-content collection navigation", () => {
  const window = new Window();
  try {
    window.document.body.innerHTML = renderCapabilityView(
      {
        canRead: true,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        canExtract: false,
        canPublish: false,
        canAssist: false,
      },
      "browse",
      {
        entityType: "site-content",
        query: { prefix: ["about"] },
        folders: [
          { name: "team", path: ["about", "team"], descendantCount: 3 },
        ],
      },
    );
    expect(
      window.document.querySelector('[aria-label="Pages"]'),
    ).not.toBeNull();
    expect(
      window.document.querySelector('[aria-label="Page trail"]'),
    ).not.toBeNull();
    expect(window.document.body.textContent).toContain("1 page");
    expect(window.document.body.textContent).toContain("This page");
    expect(window.document.body.textContent.toLowerCase()).not.toContain(
      "folder",
    );
  } finally {
    window.close();
  }
});

it("offers an explicit editor-header return control, including read-only records, but not singletons", () => {
  const window = new Window();
  try {
    for (const singleton of [false, true]) {
      window.document.body.innerHTML = renderCapabilityView(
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
        { entityType: "site-content", singleton },
      );
      const back = window.document.querySelector(
        '[data-studio-page-head] button[aria-label="Back to Site content"]',
      );
      expect(back !== null).toBe(!singleton);
      if (back) {
        expect(back.textContent).toContain("Back to Site content");
        expect(back.getAttribute("type")).toBe("button");
      }
    }
  } finally {
    window.close();
  }
});

it("uses the structured leaf as a folder row fallback without changing titles or identity", () => {
  const cases: Array<{ entity: Partial<EntityDetail>; label: string }> = [
    { entity: {}, label: "highlights" },
    {
      entity: { displayTitle: "Projected highlights" },
      label: "Projected highlights",
    },
    {
      entity: { frontmatter: { title: "Authored highlights" } },
      label: "Authored highlights",
    },
    {
      entity: { id: "about:high%3Alights", path: ["about", "high:lights"] },
      label: "high:lights",
    },
    { entity: { id: "about:", path: ["about", ""] }, label: "about:" },
  ];
  const window = new Window();
  try {
    for (const { entity: overrides, label } of cases) {
      const entity: Partial<EntityDetail> = {
        id: "about:highlights",
        path: ["about", "highlights"],
        frontmatter: {},
        ...overrides,
      };
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: false,
          canUpdate: false,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
        { entityType: "site-content", query: { prefix: ["about"] }, entity },
      );
      const title = window.document.querySelector(
        "[data-studio-record] [title]",
      );
      expect(title?.textContent).toBe(label);
      expect(title?.getAttribute("title")).toBe(entity.id);
    }
  } finally {
    window.close();
  }
});

it("offers note creation only at the collection root, not in historical folders", () => {
  const window = new Window();
  try {
    for (const nested of [false, true]) {
      window.document.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
        { entityType: "note", query: { prefix: nested ? ["book"] : null } },
      );
      const action = window.document.querySelector("[data-studio-library-new]");
      expect(action).not.toBeNull();
      expect(action?.hasAttribute("disabled")).toBe(nested);
    }
  } finally {
    window.close();
  }
});

it("labels a folder's direct count as entries here, not a collection total", () => {
  const html = renderCapabilityView(
    {
      canRead: true,
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      canExtract: false,
      canPublish: false,
      canAssist: false,
    },
    "browse",
    { query: { prefix: ["book"] } },
  );
  expect(html).toContain("1 entry here");
});

it("keeps the collection row's bottom rule after StyleX composition", async () => {
  const window = new Window();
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
      "browse",
    );
    const row = doc.querySelector("[data-studio-record]");
    if (!row) throw new Error("Missing collection entry");
    expect(window.getComputedStyle(row).borderBottomWidth).toBe("1px");
    expect(window.getComputedStyle(row).borderBottomStyle).toBe("solid");
  } finally {
    await window.happyDOM.close();
  }
});

it.each([1440, 390])(
  "puts creation destination before editor panes at %spx",
  async (width) => {
    const window = new Window({ width });
    try {
      const doc = window.document;
      doc.head.innerHTML = `<style>${compiledStyles}</style>`;
      doc.body.innerHTML = renderToStaticMarkup(
        <StudioCreationLayout active>
          <div {...stylex.props(hierarchyStyles.destinationFrame)}>
            <StudioFolderTrail
              collectionLabel="Notes"
              collectionPath="/studio/entities/note"
              query={studioCollectionQuerySchema.parse({ prefix: ["book"] })}
              onNavigate={() => {}}
            />
          </div>
        </StudioCreationLayout>,
      );
      const layout = doc.querySelector("[data-studio-creation-layout]");
      const destination = layout?.firstElementChild;
      if (!layout || !destination) throw new Error("Missing creation layout");
      expect(window.getComputedStyle(layout).gridRow).toBe("2");
      expect(window.getComputedStyle(destination).gridRow).toBe("1");
      const crumb = destination.querySelector('[aria-current="page"]');
      if (!crumb) throw new Error("Missing folder chip");
      if (width === 390)
        expect(window.getComputedStyle(crumb).borderTopWidth).toBe("1px");
      expect(
        renderToStaticMarkup(
          <StudioCreationLayout active={false}>
            <span>Body</span>
          </StudioCreationLayout>,
        ),
      ).not.toContain("data-studio-creation-layout");
      doc.body.innerHTML = renderCapabilityView(
        {
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: false,
          canExtract: false,
          canPublish: false,
          canAssist: false,
        },
        "browse",
      );
      // On a phone the action moves to the top bar; the head drops its own.
      const headAction = doc
        .querySelector("[data-studio-library-new]")
        ?.closest("[data-studio-primary-action]");
      if (!headAction) throw new Error("Missing collection head action");
      expect(window.getComputedStyle(headAction).display === "none").toBe(
        width === 390,
      );
    } finally {
      await window.happyDOM.close();
    }
  },
);
