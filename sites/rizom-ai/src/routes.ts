import type { RouteDefinitionInput } from "@rizom/site";
import { calendarCopy, homeCopy } from "./foundation/home-copy";
import { commonSenseParts, supportParts } from "./foundation/reading-copy";

type Sections = NonNullable<RouteDefinitionInput["sections"]>;

// The Foundation's home: its chapters in order. The ids are content identity
// (site-content/foundation/<chapter>.md) and follow the drawing's stages, the
// board and the follow chapters keeping its last.
const FOUNDATION_CHAPTERS = [
  "hero",
  "writing",
  "mission",
  "events",
  "support",
  "why",
  "board",
  "follow",
];

/**
 * rizom.ai's routes: the platform's site. The homepage tells the Brain story;
 * the layout owns navigation (the one bar), so routes stay out of the entity nav.
 */
// Every page with hand-written sections keeps its words in the brain
// (`copy: "brain"`): each section's copy below is written there once, then
// only the brain's is shown (docs/plans/site-copy-in-the-brain.md).
export const aiRoutes: RouteDefinitionInput[] = [
  {
    // The homepage is the Brain's story, told beside its drawing, which opens
    // on the network at rest: why a brain, answers, capabilities, you, team
    // and network, the collective, where this goes, ownership and the quick
    // start. The
    // route keeps the id `brain`, so its copy stays at site-content
    // brain:<section> in the content repo; where this goes is the
    // living-memory arc's template, its copy at brain:arc.
    id: "brain",
    path: "/",
    title: "Rizom",
    description:
      "Intelligence of your own, connected to everyone else's: an open-source Brain that keeps what you know in files you own and shares only what you decide.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: [
      { id: "hero", template: "brain:hero" },
      { id: "why", template: "brain:why" },
      { id: "capture", template: "brain:capture" },
      { id: "ask", template: "brain:ask" },
      { id: "run", template: "brain:run" },
      { id: "connect", template: "brain:connect" },
      { id: "arc", template: "living-memory:arc" },
      { id: "your-data", template: "brain:your-data" },
      { id: "quickstart", template: "brain:quickstart" },
    ],
  },
  {
    // The Ask room: the guest box beside the live network, and what
    // visitors asked before, answered and kept by the owner, read live from
    // the published FAQs (see ./ask-room, ./asked-datasource).
    id: "public-ask",
    path: "/ask",
    title: "Ask the network",
    description: "Ask a question of Rizom's public Brain knowledge",
    layout: "default",
    navigation: { show: false },
    sections: [
      { id: "ask", template: "rizom:ask-room", dataQuery: {} },
      { id: "asked", template: "rizom:asked", dataQuery: {} },
    ],
  },
  {
    // The Foundation's writing, in one index: its own essays (post) and
    // presentations (deck) and its members' writing (reference), read through
    // the plugins' own datasources (see ./writing-datasource). This custom
    // path stands alongside the auto-generated /essays and /talks indexes.
    id: "writing",
    path: "/writing",
    title: "Writing — Rizom Foundation",
    description:
      "The Rizom Foundation's essays and presentations, and its members' writing",
    layout: "default",
    navigation: { show: false },
    // The archive: everything on one thread, newest first.
    sections: [{ id: "archive", template: "rizom:writing", dataQuery: {} }],
  },
  {
    // The documentation, moved from docs.rizom.ai: the docs plugin's opening,
    // the guides band, then every section's docs. Each doc and guide has its
    // own page at /docs/<slug> and /guides/<slug> (see entityDisplay in
    // ./site). Without the docs and guides plugins the sections render
    // nothing.
    id: "docs",
    path: "/docs",
    title: "Documentation — Rizom",
    description: "How to run, use and extend a Rizom Brain",
    layout: "default",
    navigation: { show: false },
    sections: [
      {
        id: "docs-hero",
        template: "docs:doc-home-hero",
        dataQuery: { entityType: "doc", query: { limit: 100 } },
      },
      {
        id: "guides",
        template: "guides:guide-band",
        dataQuery: { entityType: "guide", query: { limit: 100 } },
      },
      {
        id: "docs",
        template: "docs:doc-home-sections",
        dataQuery: { entityType: "doc", query: { limit: 100 } },
      },
    ],
  },
  {
    // The Foundation's home, told beside its drawing in its own light. Every
    // chapter starts from the copy the package carries (./foundation); the
    // writing chapter shows the newest of /writing (./foundation/writing-chapter).
    id: "foundation",
    path: "/foundation",
    title: "Rizom Foundation",
    description:
      "The case for collective intelligence: memory that people and organizations own, connections no one in the middle owns, held as a commons that cannot be sold.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: FOUNDATION_CHAPTERS.flatMap((id): Sections => {
      if (id === "writing") {
        return [{ id, template: "rizom:foundation-writing", dataQuery: {} }];
      }
      const content = homeCopy[id];
      return content ? [{ id, template: `foundation:${id}`, content }] : [];
    }),
  },
  {
    id: "common-sense",
    path: "/common-sense",
    title: "Common Sense — Rizom Foundation",
    description:
      "Common Sense: the case for collective intelligence, by the Rizom Foundation.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: commonSenseParts,
  },
  {
    id: "support",
    path: "/support",
    title: "Become a founding supporter — Rizom Foundation",
    description:
      "The Rizom Foundation takes no investors. Its first year is started by founding supporters.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: supportParts,
  },
  // Where the newsletter signup lands when its form's script did not run:
  // the newsletter plugin redirects here once it has the address, or not.
  {
    id: "subscribe-thanks",
    path: "/subscribe/thanks",
    title: "You're on the list — Rizom",
    description: "The Rizom newsletter will arrive once a month.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: [
      {
        id: "head",
        template: "reading:head",
        content: {
          title: "You're on the list",
          subtitle:
            "The Rizom newsletter will arrive in your inbox once a month.",
        },
      },
      {
        id: "close",
        template: "reading:close",
        content: {
          text: "Until the first one arrives, the writing so far is in one place.",
          doors: [{ label: "Read the writing →", href: "/writing" }],
        },
      },
    ],
  },
  {
    id: "subscribe-error",
    path: "/subscribe/error",
    title: "That didn't go through — Rizom",
    description: "The newsletter signup did not go through.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: [
      {
        id: "head",
        template: "reading:head",
        content: {
          title: "That didn't go through",
          subtitle: "Your address wasn't added to the newsletter.",
        },
      },
      {
        id: "close",
        template: "reading:close",
        content: {
          text: "Try again from the form at the foot of any page, or write to yeehaa@rizom.ai.",
          doors: [{ label: "Back to the writing →", href: "/writing" }],
        },
      },
    ],
  },
  {
    // The one calendar: the kinds of gathering, and their dates once set.
    id: "events",
    path: "/events",
    title: "Events — Rizom Foundation",
    description:
      "Roundtables, sessions and public programs: where the people around the Rizom Foundation's work meet.",
    layout: "default",
    navigation: { show: false },
    copy: "brain",
    sections: [
      {
        id: "calendar",
        template: "foundation:calendar",
        content: calendarCopy,
      },
    ],
  },
];
