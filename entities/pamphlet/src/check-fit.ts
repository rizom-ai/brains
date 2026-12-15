import { renderPrintablePdf } from "@brains/media-page-composer";
import { MediaRenderError } from "@brains/media-renderer";
import type { ViewTemplate } from "@brains/sdk/internal/presentation";
import {
  PAMPHLET_PRINTABLE_TEMPLATE_NAME,
  PamphletPrintable,
  pamphletPrintableSchema,
  type PamphletPrintableInput,
} from "./attachments/pamphlet-template";
import {
  fitRefusalDetailsSchema,
  type FitCheck,
  type PamphletPage,
} from "./fit";

/** The pamphlet's printable page, as the renderer serves it. */
const pamphletView: ViewTemplate = {
  name: PAMPHLET_PRINTABLE_TEMPLATE_NAME,
  schema: pamphletPrintableSchema,
  pluginId: "pamphlet",
  renderers: {
    pdf: (props) => PamphletPrintable(pamphletPrintableSchema.parse(props)),
  },
};

/**
 * Lay a pamphlet out in the browser exactly as it prints. Its page refuses
 * text that does not fill its pages, saying what to cut or add; any other
 * failure is the renderer's, and is thrown.
 */
export async function checkPamphletFit(
  pamphlet: PamphletPrintableInput,
  page: PamphletPage,
): Promise<FitCheck> {
  try {
    await renderPrintablePdf({
      mediaPath: "/_media/fit/pamphlet",
      template: pamphletView,
      content: pamphlet,
      title: pamphlet.title,
      themeMode: "light",
      themeCSS: page.themeCSS,
      tmpPrefix: "brain-pamphlet-fit-",
    });
    return { fits: true };
  } catch (error) {
    if (!(error instanceof MediaRenderError) || error.code !== "page-refused") {
      throw error;
    }
    const details = fitRefusalDetailsSchema.safeParse(error.details);
    return {
      fits: false,
      reason: error.message,
      cut: details.success ? details.data.cut : null,
      add: details.success ? details.data.add : null,
    };
  }
}
