import { createRizomSite, type SitePackage } from "./rizom";
import { AiLayout, aiLayoutCopy } from "./layout";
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
import { foundationSections } from "./foundation/home";
import { foundationWritingTemplate } from "./foundation/writing-chapter";
import { foundationOrganism } from "./foundation/organism";
import { readingSections } from "./foundation/reading";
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
  routes: aiRoutes,
  // The docs plugins' pages bring a footer with a theme toggle for
  // docs.rizom.ai, whose layout has neither; here the bar has the toggle and
  // the site footer follows, so the docs' own footer stays hidden.
  themeOverride: ".docs-handbook footer {\n  display: none;\n}\n",
  organisms: [brainOrganism, foundationOrganism],
  // rizom.ai is the authority for the ATProto lexicons and serves them; the
  // Foundation's pages bring their own stylesheet (./foundation/styles).
  staticAssets: {
    ...rizomAtprotoLexiconStaticAssets,
    [FOUNDATION_STYLESHEET_PATH]: foundationStyles,
  },
  runtime: {
    contentNamespace: "rizom",
    templates: {
      opening: openingTemplate,
      writing: writingTemplate,
      "foundation-writing": foundationWritingTemplate,
      asked: askedTemplate,
      "ask-room": askRoomTemplate,
    },
    dataSources: [openingDataSource, writingDataSource, askedDataSource],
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
    foundationSections,
    readingSections,
  ],
  // The archive (/writing) reads the plugins' lists through its own
  // datasource (see ./writing-datasource); entityDisplay supplies the labels
  // and detail-page paths the site builder links each piece by. Navigation is hidden — the layout's bar owns the nav, so the
  // auto-generated per-type indexes stay unlinked.
  // What a visitor's answer may cite: the site's own pieces.
  entityDisplay: {
    post: { label: "Essay", citable: true, navigation: { show: false } },
    deck: { label: "Talk", citable: true, navigation: { show: false } },
    agent: { label: "Agent", citable: true, navigation: { show: false } },
    // The documentation: each doc at /docs/<slug>, each guide at
    // /guides/<slug>, the index at /docs (see ./routes).
    doc: {
      label: "Doc",
      pluralName: "docs",
      layout: "default",
      paginate: false,
      citable: true,
      navigation: { show: false },
    },
    guide: {
      label: "Guide",
      pluralName: "guides",
      layout: "default",
      paginate: false,
      citable: true,
      navigation: { show: false },
    },
  },
});

export default rizomAiSite;
