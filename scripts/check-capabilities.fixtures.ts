import type { CatalogFile } from "./capability-catalog";
import type { CatalogFacts } from "./check-capabilities";

/**
 * A small catalog that passes every check against {@link fixtureFacts}. Each
 * test breaks one fact in it and expects the check to name the entry.
 */
export function fixtureCatalog(): CatalogFile[] {
  return [
    {
      name: "README.md",
      content: "# Capability catalog\n\nLead with A1 and A1–A2.\n",
    },
    {
      name: "a01-edit-in-a-browser.md",
      content: `---
id: A1
theme: Capture and retain what people know
title: Edit content in a browser
canDo: Add and change notes in Studio
feature: "\`studio\` plugin (web bundle)"
packages:
  - "@brains/studio"
bundles: [web]
docs: [docs/studio]
maturity: Shipped
note: actively evolving
checkedAt: 0.2.0-alpha.843
---
`,
    },
    {
      name: "a02-search.md",
      content: `---
id: A2
theme: Find answers and ask questions
title: Natural-language search
canDo: Ask a question in plain words
feature: SQLite index and embeddings
packages:
  - "@brains/entity-service"
bundles: [built-in]
docs: [guides/team]
maturity: Production
checkedAt: 0.2.0-alpha.843
---
`,
    },
    {
      name: "a03-contact-form.md",
      content: `---
id: A3
theme: Publishing and external presence
title: Contact form
canDo: Put a contact form on the site
feature: "\`contact\` add-on"
packages:
  - "@brains/contact"
bundles: [add-on]
docs: []
maturity: Pilot
checkedAt: 0.2.0-alpha.843
---
`,
    },
    {
      name: "a04-shared-memory.md",
      content: `---
id: A4
theme: Shared team memory
title: Make that memory shared
canDo: Switch memory to shared across the team
feature: "\`team\` bundle policy over \`conversation-memory\`"
packages:
  - "@brains/conversation-memory"
bundles: [team]
docs: [guides/team]
maturity:
  - part: action items
    tag: Shipped
  - part: decisions
    tag: Pilot
    note: still being validated
checkedAt: 0.2.0-alpha.843
---
`,
    },
    {
      name: "a06-hosted-by-rizom.md",
      content: `---
id: A6
theme: Ownership and control
title: Hosted by Rizom, on request
canDo: Have Rizom host the brain for them
feature: Rizom's managed fleet
service: https://rizom.work
packages: []
bundles: []
docs: []
maturity: Production
checkedAt: 0.2.0-alpha.843
---
`,
    },
    {
      name: "s1-team-memory.md",
      content: `---
id: S1
title: Living team memory
pain: The team argues the same decision again
triggers: [T1]
capabilities: [A1, A2, A4]
optional:
  - capabilities: [A6]
    when: they would rather not host it
deliverable: "Yes"
---

**Yes.** Editing (A1) and search (A2) work now.
`,
    },
    {
      name: "c01-ask-the-team.md",
      content: `---
id: C1
title: Ask the team
unlocks: A polished answer experience. Search (A2) covers part of it
plan: docs/plans/ask-the-team.md
status: Partly there
covers: [A2]
---
`,
    },
    {
      name: "c02-live-web-search.md",
      content: `---
id: C2
title: Live web search
unlocks: The brain searches the live web
plan: docs/plans/ask-the-team.md
status: Planned
statusNote: after C1
---
`,
    },
    {
      name: "solutions.md",
      content: `---
triggers:
  - id: T1
    title: A key person is leaving
    detail: resignation, retirement
---

We target teams going through a people change. Every solution can run on
their own infrastructure or be hosted by Rizom (A6).
`,
    },
    {
      name: "retired.md",
      content: `---
retired:
  - id: A5
    reason: Moved to Part C as C2
---
`,
    },
  ];
}

/** The repository facts the fixture catalog is checked against. */
export function fixtureFacts(): CatalogFacts {
  return {
    workspacePackages: new Set([
      "@brains/contact",
      "@brains/conversation-memory",
      "@brains/entity-service",
      "@brains/studio",
      "@brains/webdav",
    ]),
    capabilityPackages: new Set([
      "@brains/contact",
      "@brains/conversation-memory",
      "@brains/studio",
      "@brains/webdav",
    ]),
    bundles: [
      {
        id: "web",
        members: new Set(["@brains/studio", "@brains/webdav"]),
        configures: new Set(),
      },
      {
        id: "chat",
        members: new Set(["@brains/conversation-memory"]),
        configures: new Set(),
      },
      {
        id: "team",
        members: new Set(),
        configures: new Set(["@brains/conversation-memory"]),
      },
    ],
    docs: new Set(["docs/studio", "guides/team"]),
    plans: new Set(["docs/plans/ask-the-team.md"]),
  };
}

/** The fixture catalog with one file's text replaced. */
export function withEdit(
  name: string,
  from: string,
  to: string,
): CatalogFile[] {
  return fixtureCatalog().map((file) => {
    if (file.name !== name) return file;
    if (!file.content.includes(from)) {
      throw new Error(`Fixture ${name} does not contain: ${from}`);
    }
    return { name, content: file.content.replace(from, to) };
  });
}

/** The fixture catalog with one file added. */
export function withFile(name: string, content: string): CatalogFile[] {
  return [...fixtureCatalog(), { name, content }];
}

/** The fixture catalog without one file. */
export function withoutFile(name: string): CatalogFile[] {
  return fixtureCatalog().filter((file) => file.name !== name);
}
