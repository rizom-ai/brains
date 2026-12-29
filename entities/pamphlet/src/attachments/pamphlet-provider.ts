import {
  createPrintableProvider,
  type PrintableProviderFactory,
} from "@brains/media-page-composer";
import { pamphletSchema, type PamphletEntity } from "../schemas";
import {
  PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
  PAMPHLET_PRINTABLE_TEMPLATE_NAME,
  type PamphletPrintableInput,
} from "./pamphlet-template";

/** A pamphlet as its A4 PDF, laid out by its own page before printing. */
export const createPamphletPrintableProvider: PrintableProviderFactory =
  createPrintableProvider<PamphletEntity, PamphletPrintableInput>({
    sourceEntityType: "pamphlet",
    entitySchema: pamphletSchema,
    attachmentType: PAMPHLET_PRINTABLE_ATTACHMENT_TYPE,
    templateName: PAMPHLET_PRINTABLE_TEMPLATE_NAME,
    themeMode: "light",
    buildContent: (pamphlet, helpers) => ({
      title: pamphlet.metadata.title,
      body: pamphlet.content,
      subtitle: pamphlet.metadata.subtitle ?? null,
      author: pamphlet.metadata.author ?? null,
      date: pamphlet.metadata.date ?? null,
      pages: pamphlet.metadata.pages ?? null,
      brandLabel: helpers.brandLabel ?? null,
    }),
    pageTitle: (content) => content.title,
    slug: (pamphlet) => pamphlet.metadata.slug,
  });
