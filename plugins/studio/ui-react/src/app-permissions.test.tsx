/** @jsxImportSource react */
import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { readStudioStylesheet } from "../../test/ui-asset-fixture";
import type { EntityDetail, EntityTypeInfo, FieldDescriptor } from "./api";
import { renderCapabilityView, stringField } from "./app-view-fixture";

const compiledStyles = await readStudioStylesheet();

describe("capability-aware Studio controls", () => {
  const deniedCapabilities: EntityTypeInfo["capabilities"] = {
    canRead: true,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    canExtract: false,
    canPublish: false,
    canAssist: false,
  };
  it.each(["note", "post"])(
    "leaves the new %s writing area clear until Details opens",
    async (entityType) => {
      const browser = new Window({ width: 390 });
      try {
        const doc = browser.document;
        doc.head.innerHTML = `<style>${compiledStyles}</style>`;
        for (const mobilePane of ["write", "details"] as const) {
          doc.body.innerHTML = renderCapabilityView(
            allowedCapabilities,
            "create",
            {
              entityType,
              segment: "",
              mobilePane,
            },
          );
          const inspector = doc.querySelector(
            "[data-studio-creation-layout] [data-studio-properties]",
          );
          if (!inspector) throw new Error("Missing new-entry inspector");
          expect(browser.getComputedStyle(inspector).display === "none").toBe(
            mobilePane !== "details",
          );
        }
      } finally {
        await browser.happyDOM.close();
      }
    },
  );

  const allowedCapabilities: EntityTypeInfo["capabilities"] = {
    canRead: true,
    canCreate: true,
    canUpdate: true,
    canDelete: true,
    canExtract: true,
    canPublish: true,
    canAssist: true,
  };

  it("disables creation and suppresses denied edit capabilities", () => {
    const browse = renderCapabilityView(deniedCapabilities, "browse");
    const edit = renderCapabilityView(deniedCapabilities, "edit");

    expect(browse).toContain('data-studio-page-head="true"');
    expect(browse).toContain("1 entry");
    expect(edit).toContain('data-studio-page-head="true"');
    expect(edit).toContain("Post one");
    expect(browse).toMatch(
      /<button(?=[^>]*aria-label="New post")[^>]*disabled=""[^>]*>/,
    );
    expect(edit).toMatch(/<fieldset[^>]*disabled=""/);
    expect(edit).toMatch(
      /<button[^>]*(?:studio-editor-head-save[^>]*disabled|disabled[^>]*studio-editor-head-save)/,
    );
    expect(edit).not.toContain("studio-editor-phone-save");
    expect(edit).not.toContain(">Delete<");
    // Reading it is enough to talk about it.
    expect(edit).toContain('data-studio-ask-toggle="head"');
    expect(edit).not.toContain("Add to queue");
  });

  it("offers no New for a type its form cannot make, even to someone who may create it", () => {
    expect(renderCapabilityView(allowedCapabilities, "browse")).toContain(
      "data-studio-library-new",
    );
    const elsewhere = renderCapabilityView(allowedCapabilities, "browse", {
      createdElsewhere: true,
    });
    expect(elsewhere).not.toContain("data-studio-library-new");
    expect(elsewhere).toContain("1 entry");
  });

  it("keeps a raw note's audience visible and counts the writing, not YAML", () => {
    const window = new Window();
    try {
      const doc = window.document;
      const note = {
        entityType: "note",
        format: "raw" as const,
        fields: [],
        frontmatter: { visibility: "restricted" },
        entity: {
          displayTitle: "Harbor",
          body: "---\nvisibility: restricted\n---\n# Harbor\n\nMeet at noon.",
        },
      };
      doc.body.innerHTML = renderCapabilityView(
        allowedCapabilities,
        "edit",
        note,
      );
      expect(
        doc.querySelector("[data-studio-page-head]")?.textContent,
      ).toContain("Restricted · Admins only");
      expect(doc.querySelector("[data-body-mode]")?.textContent).toContain(
        "4 words",
      );
      doc.body.innerHTML = renderCapabilityView(
        { ...allowedCapabilities, canUpdate: false },
        "edit",
        note,
      );
      const preview = doc.querySelector("[data-studio-preview]");
      expect(preview?.textContent).toBe("Meet at noon.");
      expect(doc.querySelector("[data-studio-page-head] h1")?.textContent).toBe(
        "Harbor",
      );
    } finally {
      void window.happyDOM.close();
    }
  });

  it("edits a document's title as its heading, not as a Properties field", () => {
    const window = new Window();
    try {
      const doc = window.document;
      doc.body.innerHTML = renderCapabilityView(allowedCapabilities, "edit");
      const heading = doc.querySelector("[data-studio-page-head] h1");
      const title = heading?.querySelector('textarea[name="title"]');
      expect(title?.getAttribute("aria-label")).toBe("Title");
      expect(title?.textContent).toBe("Post one");
      expect(
        doc.querySelector('[data-studio-properties] [name="title"]'),
      ).toBeNull();
      // A record that cannot be edited keeps a plain heading.
      doc.body.innerHTML = renderCapabilityView(
        { ...allowedCapabilities, canUpdate: false },
        "edit",
      );
      expect(
        doc.querySelector("[data-studio-page-head] h1 textarea"),
      ).toBeNull();
      expect(doc.querySelector("[data-studio-page-head] h1")?.textContent).toBe(
        "Post one",
      );
    } finally {
      void window.happyDOM.close();
    }
  });

  it("calls an entry with an empty title what its text calls it", () => {
    const window = new Window();
    try {
      const doc = window.document;
      const head = (
        entity: Partial<EntityDetail>,
        page: { title?: string; canUpdate?: boolean; create?: boolean } = {},
      ): { heading: string | undefined; placeholder: string | undefined } => {
        doc.body.innerHTML = renderCapabilityView(
          { ...allowedCapabilities, canUpdate: page.canUpdate ?? true },
          page.create ? "create" : "edit",
          {
            entityType: "note",
            fields: [{ ...stringField, required: false }],
            frontmatter: page.title === undefined ? {} : { title: page.title },
            entity,
          },
        );
        const heading = doc.querySelector("[data-studio-page-head] h1");
        return {
          heading: heading?.textContent,
          placeholder:
            heading?.querySelector("textarea")?.getAttribute("placeholder") ??
            undefined,
        };
      };
      // The title is at the top of the text: no second one above it.
      const opening = {
        displayTitle: "This is a note",
        body: "# This is a *note*\n\nMeet at noon.",
      };
      expect(head(opening)).toEqual({
        heading: "This is a note",
        placeholder: undefined,
      });
      // It is further down, or the first line: the empty field shows it.
      for (const body of ["Intro\n\n# This is a note", "This is a note"])
        expect(head({ displayTitle: "This is a note", body }).placeholder).toBe(
          "This is a note",
        );
      // A title of its own stays, whatever the text opens with.
      expect(head(opening, { title: "This is a note" })).toEqual({
        heading: "This is a note",
        placeholder: "Untitled post",
      });
      // Nothing names it.
      for (const displayTitle of [undefined, "Untitled"])
        expect(head({ displayTitle, body: "" }).placeholder).toBe(
          "Untitled post",
        );
      expect(head(opening, { create: true }).placeholder).toBe("Untitled post");
      // Read-only, the text leaves its title to the heading above it.
      expect(head(opening, { canUpdate: false }).heading).toBe(
        "This is a note",
      );
      expect(doc.querySelector("[data-studio-preview]")?.textContent).toBe(
        "Meet at noon.",
      );
    } finally {
      void window.happyDOM.close();
    }
  });

  it("keeps B's single Save action in the document head at every width", () => {
    const edit = renderCapabilityView(allowedCapabilities, "edit");
    expect(edit).toContain("studio-editor-head-save");
    expect(edit).toContain("Save changes");
    expect(edit).not.toContain("studio-editor-phone-save");
    expect(compiledStyles).not.toMatch(
      /\.studio-editor-head-save \{[^}]*display: none/,
    );
    // A phone switches Source and Preview by the body's tabs, and pulls
    // Details up from the bar, rather than choosing panes from a menu.
    expect(edit).not.toContain('aria-label="Editor view"');
    expect(edit).toContain("studio-details-toggle");
    expect(edit).not.toContain('class="studio-mobile-mode"');
  });

  it("puts Details away while Ask is open beside the entry", () => {
    const closed = renderCapabilityView(allowedCapabilities, "edit");
    const asking = renderCapabilityView(allowedCapabilities, "edit", {
      askOpen: true,
    });

    expect(closed).toContain('data-inspector="shown"');
    expect(asking).toContain('data-inspector="hidden"');
    expect(asking).toMatch(/studio-inspector-toggle"[^>]*aria-pressed="false"/);
  });

  it("renders controls granted by the active type capabilities", () => {
    const browse = renderCapabilityView(allowedCapabilities, "browse");
    const edit = renderCapabilityView(allowedCapabilities, "edit");

    expect(browse).not.toMatch(
      /<button(?=[^>]*aria-label="New post")[^>]*disabled=""[^>]*>/,
    );
    expect(edit).not.toContain('class="capability-fields" disabled=""');
    expect(edit).not.toMatch(
      /<button[^>]*(?:studio-editor-head-save[^>]*disabled|disabled[^>]*studio-editor-head-save)/,
    );
    // Deletion is offered beside the save, not in the footer.
    expect(edit).toContain('aria-label="More document actions"');
    expect(edit).not.toMatch(/data-studio-save-bar[^]*>Delete</);
    expect(edit).toContain("data-studio-ask-toggle");
    expect(edit).not.toContain("AI selection rewrite");
    expect(edit).toContain("Add to queue");
  });

  it("lists a system type with the same row as any other", () => {
    const html = renderCapabilityView(allowedCapabilities, "browse", {
      entityType: "prompt",
      frontmatter: { title: "Research synthesis" },
    });
    const row = html.slice(html.indexOf("data-studio-record"));
    expect(row).toMatch(/>01<\/span>/);
    expect(row).toMatch(/>Edited [^<]+<\/time>/);
    expect(row).not.toContain("→");
    expect(row).not.toMatch(/Prompts? ·/);
  });

  it("dates a row by what it means and states its own status", () => {
    const fields: FieldDescriptor[] = [
      stringField,
      {
        name: "status",
        label: "Status",
        widget: "enum",
        options: ["draft", "queued", "published"],
      },
      {
        name: "publishedAt",
        label: "Published At",
        widget: "datetime",
        column: "date",
      },
    ];
    const published = renderCapabilityView(allowedCapabilities, "browse", {
      fields,
      frontmatter: {
        title: "Post one",
        status: "published",
        publishedAt: "2025-11-20T01:00:00.000Z",
      },
    });
    expect(published).toContain(">Published</span>");
    expect(published).toContain('dateTime="2025-11-20T01:00:00.000Z"');
    // The status already says it is published; the date is the day.
    expect(published).toContain(">Nov 20, 2025</time>");
    const queued = renderCapabilityView(allowedCapabilities, "browse", {
      fields,
      frontmatter: { title: "Post one", status: "queued" },
    });
    expect(queued).toContain(">Queued</span>");
    expect(queued).toContain('dateTime="2026-07-01T00:00:00.000Z"');
    expect(queued).toMatch(/Edited [^<]+/);
    const excerpted = renderCapabilityView(allowedCapabilities, "browse", {
      fields: [
        ...fields,
        {
          name: "excerpt",
          label: "Excerpt",
          widget: "text",
          column: "excerpt",
        },
      ],
      frontmatter: {
        title: "Post one",
        status: "draft",
        excerpt: "Every reading kept, every total traceable.",
      },
    });
    // A type with a cover shows each row's thumbnail; it is decorative.
    const covered = renderCapabilityView(allowedCapabilities, "browse", {
      fields: [
        ...fields,
        {
          name: "coverImageId",
          label: "Cover Image ID",
          widget: "image",
          column: "cover",
        },
      ],
      frontmatter: { title: "Post one", coverImageId: "sensor-wall" },
    });
    expect(covered).toMatch(/data-studio-row-cover=""[^>]*aria-hidden="true"/);
    expect(
      renderCapabilityView(allowedCapabilities, "browse", { fields }),
    ).not.toContain("data-studio-row-cover");
    // A page where no entry has a cover keeps no empty thumbnail column.
    expect(
      renderCapabilityView(allowedCapabilities, "browse", {
        fields: [
          ...fields,
          {
            name: "coverImageId",
            label: "Cover Image ID",
            widget: "image",
            column: "cover",
          },
        ],
        frontmatter: { title: "Post one" },
      }),
    ).not.toContain("data-studio-row-cover");
    expect(excerpted).toMatch(
      /data-studio-row-excerpt[^>]*>Every reading kept, every total traceable\.</,
    );
  });

  it("shows how many entries a collection holds on its row", () => {
    expect(
      renderCapabilityView(allowedCapabilities, "browse", {
        entity: { members: { count: 3, label: "3 posts" } },
      }),
    ).toMatch(/data-studio-row-members=""[^>]*>3 posts</);
    expect(renderCapabilityView(allowedCapabilities, "browse")).not.toContain(
      "data-studio-row-members",
    );
  });

  it("keeps the navigation while a collection or an entry opens", () => {
    for (const mode of ["browse", "edit"] as const) {
      const html = renderCapabilityView(allowedCapabilities, mode, {
        opening: true,
      });
      expect(html).toContain('aria-label="Studio navigation"');
      expect(html.match(/Loading Posts…/g)).toHaveLength(1);
      const failed = renderCapabilityView(allowedCapabilities, mode, {
        opening: true,
        readError: "Collection unavailable",
      });
      expect(failed).toContain('aria-label="Studio navigation"');
      expect(failed).not.toContain("Loading Posts…");
      expect(failed).toContain("Collection unavailable");
    }
  });

  it("announces a pending or failed read once, without reporting an empty collection", () => {
    const pending = renderCapabilityView(allowedCapabilities, "browse", {
      loading: true,
      total: 0,
    });
    expect(pending.match(/Loading entries…/g)).toHaveLength(1);
    expect(pending).toContain('data-studio-status="busy" role="status"');
    const failed = renderCapabilityView(allowedCapabilities, "browse", {
      readError: "Collection unavailable",
      total: 0,
    });
    expect(failed.match(/Collection unavailable/g)).toHaveLength(1);
    expect(failed).toContain('data-studio-status="error" role="alert"');
    for (const html of [pending, failed]) {
      expect(html).not.toContain("start the first entry");
      expect(html).not.toContain("0 entries");
      expect(html).not.toContain("0 posts");
    }
  });

  it("retains collection navigation and the open document when a read fails", () => {
    for (const mode of ["browse", "edit"] as const) {
      const html = renderCapabilityView(allowedCapabilities, mode, {
        readError: "Collection unavailable",
      });
      expect(html).toContain("Collection unavailable");
      expect(html).toContain(">Retry</button>");
      expect(html).toContain("Post one");
      expect(html).toContain("Library");
    }
  });

  it("distinguishes an empty filtered collection from an empty writable collection", () => {
    const filtered = renderCapabilityView(allowedCapabilities, "browse", {
      total: 0,
      query: { q: "missing", visibility: "restricted" },
    });
    expect(filtered).toContain("No entries match these filters");
    expect(filtered).toContain("Clear search and filters");
    expect(filtered).not.toContain("start the first entry");
    expect(
      renderCapabilityView(allowedCapabilities, "browse", { total: 0 }),
    ).toContain("start the first entry");
  });

  it("paginates entity collections with the shared previous/next grammar", () => {
    const first = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 1,
      total: 2,
    });
    const second = renderCapabilityView(allowedCapabilities, "browse", {
      offset: 1,
      limit: 1,
      total: 2,
    });

    expect(first).toContain('aria-label="Posts pagination"');
    expect(first.indexOf('aria-label="Posts pagination"')).toBeLessThan(
      first.indexOf('data-studio-record=""'),
    );
    expect(first.replace(/<[^>]+>/g, "")).toContain("1–1 of 2");
    expect(first).toContain(">Previous</button>");
    expect(first).toContain(">Next</button>");
    expect(second.replace(/<[^>]+>/g, "")).toContain("2–2 of 2");
    expect(second).toContain(">02</span>");
  });

  it("leaves a single-page collection without a pager and supports 25-item offsets", () => {
    const single = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 25,
      total: 1,
    });
    expect(single).not.toContain('aria-label="Posts pagination"');
    expect(single).toContain("1 entry");
    const last = renderCapabilityView(allowedCapabilities, "browse", {
      limit: 25,
      total: 26,
      offset: 25,
    });
    expect(last.replace(/<[^>]+>/g, "")).toContain("26–26 of 26");
    expect(last).toContain(">26</span>");
  });
});
