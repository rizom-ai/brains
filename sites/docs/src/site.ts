import {
  defineSite,
  type RouteDefinitionInput,
  type SiteDefinition,
} from "@rizom/site";
import {
  DOCS_HOME_SCRIPT_SRC,
  docsHomeContent,
  docsHomeCss,
  docsHomeScript,
  docsHomeSections,
} from "./home";
import { guidesContent, runContent } from "./home/content";
import { ASK_PATH, startingAsk } from "./ask";
import { DocsSiteLayout } from "./layout";
import askCss from "./ask.css" with { type: "text" };
import { readerSections, startingContents, startingDirectory } from "./reader";
import layoutCss from "./layout.css" with { type: "text" };
import handbookCss from "./handbook.css" with { type: "text" };
import favicon from "./favicon.svg" with { type: "text" };

const docsQuery = { entityType: "doc", query: { limit: 100 } };

// Choose a path without having to learn the diagram or browse the catalog.
const homeSections = [
  { id: "doors", template: "docs-home:doors" },
  { id: "hero", template: "docs-home:hero" },
];

// References first. The optional guide band remains searchable on this page.
const docsSections = [
  { id: "header", template: "docs:doc-home-header", dataQuery: docsQuery },
  { id: "directory", template: "reader:directory" },
  { id: "docs", template: "docs:doc-home-sections", dataQuery: docsQuery },
  {
    id: "guides",
    template: "guides:guide-band",
    dataQuery: { entityType: "guide", query: { limit: 100 } },
  },
];

const docsRoutes: RouteDefinitionInput[] = [
  {
    id: "docs-home",
    path: "/",
    title: "Documentation",
    description: "Brains documentation",
    layout: "default",
    navigation: { show: false },
    sections: homeSections,
  },
  {
    id: "guides",
    path: "/guides",
    title: "Guides",
    description: "Use a Brain for writing, research, teamwork and publishing.",
    layout: "default",
    navigation: { show: true, label: "Guides", slot: "primary", priority: 10 },
    sections: [
      { id: "tasks", template: "docs-home:doors", content: guidesContent },
    ],
  },
  {
    id: "run",
    path: "/run",
    title: "Setup and development",
    description: "Install, maintain and extend a Brain for yourself or a team.",
    layout: "default",
    navigation: { show: false },
    sections: [
      { id: "tasks", template: "docs-home:doors", content: runContent },
    ],
  },
  {
    id: "docs",
    path: "/docs",
    title: "Reference",
    description: "Find a task, document, guide or section in the handbook.",
    layout: "default",
    navigation: {
      show: true,
      label: "Reference",
      slot: "primary",
      priority: 20,
    },
    sections: docsSections,
  },
  {
    id: "ask-docs",
    path: ASK_PATH,
    title: "Ask the Docs",
    description:
      "Ask a question about Rizom and find the relevant steps in the handbook.",
    layout: "default",
    navigation: { show: true, label: "Ask", slot: "primary", priority: 30 },
    sections: [
      { id: "desk", template: "reader:ask", content: startingAsk },
      { id: "answers", template: "faq:faq-section", dataQuery: {} },
    ],
  },
];

// defineSite validates the site and makes the starting copy in `content` the
// fallback of each section placed as docs-home:hero or docs-home:doors.
export const docsSite: SiteDefinition = defineSite({
  layouts: {
    default: DocsSiteLayout,
  },
  routes: docsRoutes,
  sections: [docsHomeSections, readerSections],
  layoutCopy: { template: "reader:contents", content: startingContents },
  content: {
    reader: { directory: startingDirectory },
    "docs-home": {
      hero: docsHomeContent.hero,
      doors: docsHomeContent.doors,
    },
  },
  themeOverride: layoutCss + docsHomeCss + handbookCss + askCss,
  headScripts: [`<script src="${DOCS_HOME_SCRIPT_SRC}" defer></script>`],
  staticAssets: {
    [DOCS_HOME_SCRIPT_SRC]: docsHomeScript,
    "/favicon.svg": favicon,
  },
  entityDisplay: {
    doc: {
      label: "Doc",
      citable: true,
      pluralName: "docs",
      layout: "default",
      paginate: false,
      navigation: { show: false },
    },
    guide: {
      label: "Guide",
      citable: true,
      pluralName: "guides",
      layout: "default",
      paginate: false,
      navigation: { show: false },
    },
  },
});

export default docsSite;
