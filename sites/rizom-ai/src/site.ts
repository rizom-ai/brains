import { createRizomSite, type SitePackage } from "./rizom";
import { AiLayout, aiLayoutCopy } from "./layout";
import navigationStyles from "./navigation.css" with { type: "text" };
import { chromeSections } from "./chrome-words";
import { livingMemorySections } from "./living-memory";
import { brainSections } from "./brain";
import { openingTemplate } from "./opening";
import { openingDataSource } from "./opening-datasource";
import { askedTemplate } from "./asked";
import { askRoomTemplate } from "./ask-room";
import { askedDataSource } from "./asked-datasource";
import { writingTemplate } from "./writing";
import { writingDataSource } from "./writing-datasource";
import { workSections } from "./work";
import { methodSections } from "./method/sections";
import { checkSection } from "./method/check";
import methodStyles from "./method/method.css" with { type: "text" };
import methodScript from "./method/method.boot.js" with { type: "text" };
import { hubsSections } from "./hubs/sections";
import { activitiesSections, labSections } from "./activities/sections";
import { activitiesEventsTemplate } from "./activities/events";
import { activitiesWritingTemplate } from "./activities/writing";
import { eventsDataSource } from "./events-datasource";
import { movedPages } from "./moved";
import { foundationSections } from "./foundation/home";
import { foundationWritingTemplate } from "./foundation/writing-chapter";
import { foundationOrganism } from "./foundation/organism";
import { readingSections } from "./foundation/reading";
import { supportSections } from "./foundation/support";
import {
  FOUNDATION_STYLESHEET_PATH,
  foundationStyles,
} from "./foundation/styles";
import { aiRoutes } from "./routes";
import { rizomAtprotoLexiconStaticAssets } from "./rizom/runtime/plugin";
import { brainOrganism } from "./story/brain-organism";

export const rizomAiSite: SitePackage = createRizomSite({
  packageName: "@rizom/site-rizom-ai",
  // The story pages draw their own organisms (see ./story). The theme's
  // room accents key off data-room, set by the layout.
  layout: AiLayout,
  themeOverride: navigationStyles,
  routes: aiRoutes,
  organisms: [brainOrganism, foundationOrganism],
  // rizom.ai is the authority for the ATProto lexicons and serves them; the
  // Foundation's pages bring their own stylesheet (./foundation/styles).
  staticAssets: {
    ...rizomAtprotoLexiconStaticAssets,
    [FOUNDATION_STYLESHEET_PATH]: foundationStyles,
    "/styles/method.css": methodStyles,
    "/method.js": methodScript,
    ...movedPages,
  },
  runtime: {
    contentNamespace: "rizom",
    templates: {
      opening: openingTemplate,
      writing: writingTemplate,
      "foundation-writing": foundationWritingTemplate,
      "activities-writing": activitiesWritingTemplate,
      "activities-events": activitiesEventsTemplate,
      asked: askedTemplate,
      "ask-room": askRoomTemplate,
    },
    dataSources: [
      openingDataSource,
      writingDataSource,
      askedDataSource,
      eventsDataSource,
    ],
  },
  // Every page is authored schema-first (see ./living-memory, ./brain,
  // ./work, ./foundation): the Foundation's home and its reading pages.
  // The bar's and footer's words live in the brain (./chrome-words).
  layoutCopy: aiLayoutCopy,
  sections: [
    chromeSections,
    livingMemorySections,
    brainSections,
    workSections,
    methodSections,
    hubsSections,
    activitiesSections,
    labSections,
    foundationSections,
    readingSections,
    supportSections,
  ],
  // Older pages and peer replies still point to these retired destinations.
  guestLinkReplacements: {
    "https://rizom.ai/#quickstart":
      "https://docs.rizom.ai/docs/getting-started#prerequisites",
    "https://rizom.ai/workshop": "https://rizom.ai/method#method",
    "https://rizom.work/teams": "https://rizom.work/#teams",
  },
  // The archive (/writing) reads the plugins' lists through its own
  // datasource (see ./writing-datasource); entityDisplay supplies the labels
  // and detail-page paths the site builder links each piece by. Navigation is hidden — the layout's bar owns the nav, so the
  // auto-generated per-type indexes stay unlinked.
  // What a visitor's answer may cite: the site's own pieces.
  entityDisplay: {
    post: { label: "Essay", citable: true, navigation: { show: false } },
    deck: { label: "Talk", citable: true, navigation: { show: false } },
    agent: { label: "Agent", citable: true, navigation: { show: false } },
    // Section ids are storage keys, not necessarily the anchors on the page.
    "site-content": {
      label: "Section",
      pages: false,
      citable: true,
      citationPages: {
        "foundation:mission": { title: "Mission", path: "/#mission" },
        "foundation:why": { title: "Why a foundation", path: "/#why" },
        "foundation:board": { title: "Foundation board", path: "/#board" },
        "method:research": {
          title: "Research behind the method",
          path: "/method#science",
        },
        "method:check": { title: checkSection.title, path: "/method#exercise" },
        "method:audit": { title: "Knowledge audit", path: "/method#method" },
        "method:memory": {
          title: "Living memory",
          path: "/method#living-memory",
        },
      },
    },
  },
});

export default rizomAiSite;
