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
import { DocsSiteLayout } from "./layout";
import { readerSections, startingContents, startingDirectory } from "./reader";
import layoutCss from "./layout.css" with { type: "text" };
import handbookCss from "./handbook.css" with { type: "text" };
import favicon from "./favicon.svg" with { type: "text" };

const docsQuery = { entityType: "doc", query: { limit: 100 } };

// The home: the docs header, then the site's own opening (what a brain is)
// and door introductions, then each docs section's guides and reference
// under its door. The opening and the doors start from the copy in
// `content` below; once edited in Studio, saved site content takes over.
const homeSections = [
  { id: "header", template: "docs:doc-home-header", dataQuery: docsQuery },
  { id: "hero", template: "docs-home:hero" },
  { id: "doors", template: "docs-home:doors" },
  { id: "sections", template: "guides:guide-sections", dataQuery: {} },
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
    id: "docs",
    path: "/docs",
    title: "Documentation",
    description: "Brains documentation",
    layout: "default",
    navigation: {
      show: true,
      label: "Docs",
      slot: "primary",
      priority: 10,
    },
    sections: docsSections,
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
  themeOverride: layoutCss + docsHomeCss + handbookCss,
  headScripts: [`<script src="${DOCS_HOME_SCRIPT_SRC}" defer></script>`],
  staticAssets: {
    [DOCS_HOME_SCRIPT_SRC]: docsHomeScript,
    "/favicon.svg": favicon,
  },
  entityDisplay: {
    doc: {
      label: "Doc",
      pluralName: "docs",
      layout: "default",
      paginate: false,
      navigation: { show: false },
    },
    guide: {
      label: "Guide",
      pluralName: "guides",
      layout: "default",
      paginate: false,
      navigation: { show: true, slot: "primary", priority: 20 },
    },
  },
});

export default docsSite;
