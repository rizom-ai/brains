import {
  chromeSections,
  createRizomSite,
  type SitePackage,
} from "@rizom/site-rizom-ai";
import { workSections } from "./home";
import { WorkLayout, workLayoutCopy } from "./layout";
import { workOrganism } from "./organism";
import { workRoutes } from "./routes";

export const rizomWorkSite: SitePackage = createRizomSite({
  packageName: "@rizom/site-rizom-work",
  layout: WorkLayout,
  routes: workRoutes,
  // The bar's and footer's words live in the brain.
  layoutCopy: workLayoutCopy,
  sections: [chromeSections, workSections],
  organisms: [workOrganism],
});

export default rizomWorkSite;
