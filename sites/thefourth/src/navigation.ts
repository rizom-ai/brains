import { createElement, Fragment } from "react";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteLayoutCopy,
} from "@rizom/site";

/**
 * The site's own pages, in the order the header, the menu and the footer
 * name them. The site draws its navigation from this list, not from the
 * routes the brain's plugins register; what each page is called is the
 * layout's words, kept in the brain.
 */
export interface Page {
  id: PageId;
  path: string;
}

const PAGE_IDS = ["what", "who", "how", "about"] as const;
type PageId = (typeof PAGE_IDS)[number];

export const PAGES: readonly Page[] = PAGE_IDS.map((id) => ({
  id,
  path: `/${id}`,
}));

/**
 * A page's name in the menu, and its gloss under the name. Sam's design keeps
 * the four names in English on Chinese pages too, each glossed in Chinese.
 */
type PageNameSchema = z.ZodObject<{ label: z.ZodString; gloss: z.ZodString }>;

const pageNameSchema: PageNameSchema = z.object({
  label: z.string(),
  gloss: z.string(),
});

/**
 * The layout's own words: the four pages' names, the menu's, the footer's
 * and the labels a screen reader hears. One text in the brain per language
 * (docs/plans/site-copy-in-the-brain.md).
 */
const layoutWordsSchema: z.ZodObject<{
  pages: z.ZodObject<Record<PageId, PageNameSchema>>;
  home: z.ZodString;
  menu: z.ZodString;
  top: z.ZodString;
  homeLabel: z.ZodString;
  main: z.ZodString;
  footer: z.ZodString;
  language: z.ZodString;
  trade: z.ZodString;
  credit: z.ZodString;
  legal: z.ZodObject<{
    privacy: z.ZodString;
    terms: z.ZodString;
    cookies: z.ZodString;
  }>;
}> = z.object({
  pages: z.object({
    what: pageNameSchema,
    who: pageNameSchema,
    how: pageNameSchema,
    about: pageNameSchema,
  }),
  home: z.string(),
  menu: z.string(),
  top: z.string(),
  /** The logo's label, after the site's title. */
  homeLabel: z.string(),
  main: z.string(),
  footer: z.string(),
  language: z.string(),
  trade: z.string(),
  credit: z.string(),
  legal: z.object({
    privacy: z.string(),
    terms: z.string(),
    cookies: z.string(),
  }),
});

export type LayoutWords = z.output<typeof layoutWordsSchema>;

const ENGLISH_WORDS: LayoutWords = {
  pages: {
    what: { label: "What", gloss: "" },
    who: { label: "Who", gloss: "" },
    how: { label: "How", gloss: "" },
    about: { label: "About", gloss: "" },
  },
  home: "Home",
  menu: "Menu",
  top: "Back to top",
  homeLabel: "home",
  main: "Main",
  footer: "Footer",
  language: "Language",
  trade: "(Brand consultancy)",
  credit: "Powered by Rizom",
  legal: {
    privacy: "Privacy policy",
    terms: "Terms of service",
    cookies: "Cookie policy",
  },
};

const CHINESE_WORDS: LayoutWords = {
  pages: {
    what: { label: "What", gloss: "服務項目" },
    who: { label: "Who", gloss: "合作對象" },
    how: { label: "How", gloss: "工作方法" },
    about: { label: "About", gloss: "關於我們" },
  },
  home: "首頁",
  menu: "選單",
  top: "回到頂端",
  homeLabel: "首頁",
  main: "主選單",
  footer: "頁尾",
  language: "語言",
  trade: "（品牌顧問）",
  credit: "由 Rizom 提供技術支援",
  legal: {
    privacy: "隱私權政策",
    terms: "服務條款",
    cookies: "Cookie 政策",
  },
};

/** The text the layout's words are written in, as a section of their own. */
export const layoutSections: ReturnType<typeof sectionGroup> = sectionGroup(
  "chrome",
  {
    // Drawn by the layout, not on a page.
    words: defineSection(layoutWordsSchema, () => createElement(Fragment), {
      title: "Menu and footer",
      description:
        "The words of the menu and footer: each page's name and its gloss, the menu's and footer's own words, and the labels a screen reader hears.",
    }),
  },
);

/** The layout's starting words, written to the brain once per language. */
export const layoutCopy: SiteLayoutCopy = {
  template: "chrome:words",
  content: ENGLISH_WORDS,
  translations: { "zh-TW": CHINESE_WORDS },
};

/**
 * The layout's words in the language being read: the brain's text, or the
 * starting words while the brain has none yet.
 */
export function layoutWords(copy: unknown, language: string): LayoutWords {
  const kept = layoutWordsSchema.safeParse(copy);
  if (kept.success) return kept.data;
  return language.toLowerCase() === "zh-tw" ? CHINESE_WORDS : ENGLISH_WORDS;
}
