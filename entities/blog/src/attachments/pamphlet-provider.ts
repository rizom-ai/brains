import {
  createPrintableProvider,
  preferredSlug,
  type PrintableProviderFactory,
} from "@brains/media-page-composer";
import type { BlogPost } from "../schemas/blog-post";
import { blogPostSchema } from "../schemas/blog-post";
import {
  BLOG_PAMPHLET_ATTACHMENT_TYPE,
  BLOG_PAMPHLET_TEMPLATE_NAME,
} from "./pamphlet-template";
import { blogPrintableContent } from "./printable-provider";
import type { BlogPrintableTemplateInput } from "./printable-template";

/** A post as a folded pamphlet PDF, laid out by its own page before printing. */
export const createBlogPamphletProvider: PrintableProviderFactory =
  createPrintableProvider<BlogPost, BlogPrintableTemplateInput>({
    sourceEntityType: "post",
    entitySchema: blogPostSchema,
    attachmentType: BLOG_PAMPHLET_ATTACHMENT_TYPE,
    templateName: BLOG_PAMPHLET_TEMPLATE_NAME,
    themeMode: "light",
    buildContent: blogPrintableContent,
    pageTitle: (content) => content.title,
    slug: (post) => preferredSlug(post.metadata.slug, post.metadata.title),
  });
