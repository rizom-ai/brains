import { describe, it, expect } from "bun:test";
import {
  slugify,
  truncateSlug,
  generateIdFromText,
  pluralize,
  formatLabel,
  entityTypeLabel,
  displayTitleFrom,
  formatByteSize,
  capitalize,
  escapeXml,
  escapeRegExp,
  closestName,
  knownNameHint,
  pluralizeLabel,
  toDisplayName,
  normalizeTag,
  normalizeTags,
} from "../src/string-utils";

describe("string-utils", () => {
  describe("slugify", () => {
    it("should convert to lowercase", () => {
      expect(slugify("Hello World")).toBe("hello-world");
      expect(slugify("UPPERCASE")).toBe("uppercase");
      expect(slugify("MiXeD CaSe")).toBe("mixed-case");
    });

    it("should replace spaces with hyphens", () => {
      expect(slugify("multiple   spaces")).toBe("multiple-spaces");
      expect(slugify("tabs\tand\tspaces")).toBe("tabs-and-spaces");
      expect(slugify("new\nlines")).toBe("new-lines");
    });

    it("should remove special characters", () => {
      expect(slugify("Hello! World?")).toBe("hello-world");
      expect(slugify("email@example.com")).toBe("emailexamplecom");
      expect(slugify("price: $99.99")).toBe("price-9999");
      expect(slugify("C++ Programming")).toBe("c-programming");
    });

    it("should handle multiple hyphens and underscores", () => {
      expect(slugify("hello---world")).toBe("hello-world");
      expect(slugify("hello___world")).toBe("hello-world");
      expect(slugify("hello-_-world")).toBe("hello-world");
    });

    it("should trim leading and trailing spaces/hyphens", () => {
      expect(slugify("  hello world  ")).toBe("hello-world");
      expect(slugify("---hello-world---")).toBe("hello-world");
      expect(slugify("-hello world-")).toBe("hello-world");
    });

    it("should handle edge cases", () => {
      expect(slugify("")).toBe("");
      expect(slugify("   ")).toBe("");
      expect(slugify("---")).toBe("");
      expect(slugify("!!!")).toBe("");
      expect(slugify("123")).toBe("123");
      expect(slugify("123-456")).toBe("123-456");
    });

    it("transliterates letters instead of dropping them", () => {
      expect(slugify("Café")).toBe("cafe");
      expect(slugify("naïve")).toBe("naive");
      expect(slugify("décadence")).toBe("decadence");
      expect(slugify("emoji 😀 test")).toBe("emoji-test");
    });

    it("keeps letters and digits from every script", () => {
      expect(slugify("創作者商業模式")).toBe("創作者商業模式");
      expect(slugify("AI知識管理系統")).toBe("ai知識管理系統");
      expect(slugify("AI 知識管理")).toBe("ai-知識管理");
      expect(slugify("Привет мир")).toBe("привет-мир");
      expect(slugify("2026年 計畫")).toBe("2026年-計畫");
    });

    it("keeps the marks that belong to a word outside Latin script", () => {
      expect(slugify("がっこう")).toBe("がっこう");
      expect(slugify("한국어 공부")).toBe("한국어-공부");
      expect(slugify("हिन्दी")).toBe("हिन्दी");
    });

    it("folds compatibility forms and drops stray emoji selectors", () => {
      expect(slugify("ＡＩ　ツール")).toBe("ai-ツール");
      expect(slugify("I ❤️ tea")).toBe("i-tea");
      expect(slugify("1️⃣ step")).toBe("1-step");
    });

    it("writes German umlauts and ß as German does without them", () => {
      expect(slugify("Übermensch")).toBe("uebermensch");
      expect(slugify("Glück")).toBe("glueck");
      expect(slugify("Modernität")).toBe("modernitaet");
      expect(slugify("Größe")).toBe("groesse");
    });

    describe("a slug becomes a file name, whose length a disk counts in bytes", () => {
      const bytes = (text: string): number => Buffer.byteLength(text);
      const thai =
        "วันนี้เราได้พูดคุยกับเพื่อนบ้านเรื่องท่าเรือและสิ่งที่พวกเขาอยากเห็นในปีหน้า";

      it.each([
        ["Latin", "a long title ".repeat(30)],
        ["Chinese", "知識管理".repeat(21)],
        ["Thai", thai],
        ["Cyrillic", "управление знаниями ".repeat(10)],
        ["rare Chinese, four bytes each", "𠀀𠀁𠀂".repeat(30)],
      ])("keeps a %s title within 200 bytes", (_script, title) => {
        const slug = slugify(title);
        expect(bytes(slug)).toBeLessThanOrEqual(200);
        expect(bytes(slug)).toBeGreaterThan(180);
        // Cut between characters, never inside one.
        expect(slug).not.toContain("\uFFFD");
        expect(slug).not.toMatch(/\p{Surrogate}/u);
        expect(slugify(title)).toBe(slug);
        expect(slugify(slug)).toBe(slug);
      });

      it("keeps apart two long titles that begin alike", () => {
        const start = "知識管理".repeat(21);
        expect(slugify(`${start}一`)).not.toBe(slugify(`${start}二`));
      });

      it("leaves a title that fits exactly as it was", () => {
        expect(slugify("a".repeat(200))).toBe("a".repeat(200));
        expect(slugify("知".repeat(66))).toBe("知".repeat(66));
        expect(slugify("a".repeat(201))).not.toBe("a".repeat(201));
      });
    });

    it("should preserve word boundaries", () => {
      expect(slugify("camelCase")).toBe("camelcase");
      expect(slugify("snake_case")).toBe("snake-case");
      expect(slugify("kebab-case")).toBe("kebab-case");
    });
  });

  describe("truncateSlug", () => {
    it("cuts whole characters, never half of one", () => {
      expect(truncateSlug("𠀀𠀁𠀂", 2)).toBe("𠀀𠀁");
      expect(truncateSlug("創作者商業模式", 3)).toBe("創作者");
    });

    it("leaves no trailing hyphen", () => {
      expect(truncateSlug("hello-world", 6)).toBe("hello");
      expect(truncateSlug("short", 10)).toBe("short");
    });
  });

  describe("generateIdFromText", () => {
    it("should generate ID from text", () => {
      expect(generateIdFromText("Hello World")).toBe("hello-world");
      expect(generateIdFromText("Machine Learning Basics")).toBe(
        "machine-learning-basics",
      );
    });

    it("should append suffix when provided", () => {
      expect(generateIdFromText("Hello World", "123")).toBe("hello-world-123");
      expect(generateIdFromText("Test", "abc")).toBe("test-abc");
    });

    it("derives a stable id from text that has no slug", () => {
      const id1 = generateIdFromText("!!!");
      expect(id1).toMatch(/^id-[a-z0-9]+$/);
      expect(generateIdFromText("!!!")).toBe(id1);
      expect(generateIdFromText("???")).not.toBe(id1);

      const id2 = generateIdFromText("", "suffix");
      expect(id2).toMatch(/^id-[a-z0-9]+-suffix$/);
    });

    // Topic and skill ids are re-derived from their titles on every run; an
    // id that changes between runs replaces the entity each time.
    it("derives the same id from the same non-Latin title on every call", () => {
      expect(generateIdFromText("創作者商業模式")).toBe("創作者商業模式");
      expect(generateIdFromText("創作者商業模式")).toBe(
        generateIdFromText("創作者商業模式"),
      );
    });

    it("should handle special characters in text", () => {
      expect(generateIdFromText("AI & Machine Learning")).toBe(
        "ai-machine-learning",
      );
      expect(generateIdFromText("Q&A: Best Practices")).toBe(
        "qa-best-practices",
      );
      expect(generateIdFromText("C++ vs. Java")).toBe("c-vs-java");
    });

    it("should generate unique IDs for same text with different suffixes", () => {
      const id1 = generateIdFromText("Test Topic", "1");
      const id2 = generateIdFromText("Test Topic", "2");
      expect(id1).not.toBe(id2);
      expect(id1).toBe("test-topic-1");
      expect(id2).toBe("test-topic-2");
    });

    it("should handle very long text", () => {
      const longTitle = "This is a very long title ".repeat(10);
      const id = generateIdFromText(longTitle);
      expect(id).toMatch(/^this-is-a-very-long-title/);
      expect(id).not.toContain("  ");
      expect(id).not.toStartWith("-");
      expect(id).not.toEndWith("-");
    });
  });

  describe("pluralize", () => {
    it("should add -s to regular words", () => {
      expect(pluralize("post")).toBe("posts");
      expect(pluralize("link")).toBe("links");
      expect(pluralize("topic")).toBe("topics");
    });

    it("should change -y to -ies", () => {
      expect(pluralize("category")).toBe("categories");
      expect(pluralize("summary")).toBe("summaries");
    });

    it("should add -es to words ending in -s, -x, -ch", () => {
      expect(pluralize("box")).toBe("boxes");
      expect(pluralize("watch")).toBe("watches");
      expect(pluralize("bus")).toBe("buses");
    });

    it("should handle invariant words that stay the same", () => {
      expect(pluralize("series")).toBe("series");
      expect(pluralize("species")).toBe("species");
      expect(pluralize("sheep")).toBe("sheep");
      expect(pluralize("deer")).toBe("deer");
      expect(pluralize("fish")).toBe("fish");
    });

    it("should handle invariant words case-insensitively", () => {
      expect(pluralize("Series")).toBe("Series");
      expect(pluralize("SERIES")).toBe("SERIES");
    });
  });

  describe("toDisplayName", () => {
    it("should title-case and pluralize single words", () => {
      expect(toDisplayName("post")).toBe("Posts");
      expect(toDisplayName("link")).toBe("Links");
      expect(toDisplayName("deck")).toBe("Decks");
    });

    it("should handle hyphenated entity types", () => {
      expect(toDisplayName("social-post")).toBe("Social posts");
      expect(toDisplayName("site-info")).toBe("Site info");
      expect(toDisplayName("site-content")).toBe("Site content");
      expect(toDisplayName("faq")).toBe("FAQs");
    });

    it("should handle invariant words", () => {
      expect(toDisplayName("series")).toBe("Series");
    });

    it("should only pluralize the last word", () => {
      expect(toDisplayName("anchor-profile")).toBe("Anchor profiles");
      expect(toDisplayName("brain-character")).toBe("Brain characters");
    });
  });

  describe("formatLabel", () => {
    it("writes identifiers in sentence case, as written labels are", () => {
      expect(formatLabel("social-post")).toBe("Social post");
      expect(formatLabel("publishedAt")).toBe("Published at");
      expect(formatLabel("series_name")).toBe("Series name");
      expect(formatLabel("SiteInfo")).toBe("Site info");
    });

    it("keeps acronyms and brand names in their usual form", () => {
      expect(formatLabel("faq")).toBe("FAQ");
      expect(formatLabel("ogImage")).toBe("OG image");
      expect(formatLabel("canonicalUrl")).toBe("Canonical URL");
      expect(formatLabel("atprotoUri")).toBe("AT Protocol URI");
      expect(formatLabel("cta")).toBe("CTA");
      expect(formatLabel("conversation-memory-ai-response")).toBe(
        "Conversation memory AI response",
      );
      expect(formatLabel("social-media-linkedin")).toBe(
        "Social media LinkedIn",
      );
    });
  });

  describe("displayTitleFrom", () => {
    it("prefers a title, then a name, then a question", () => {
      expect(displayTitleFrom({ title: "A post", name: "post" })).toBe(
        "A post",
      );
      expect(displayTitleFrom({ name: "Design resilient systems" })).toBe(
        "Design resilient systems",
      );
      expect(displayTitleFrom({ question: "Which posts are published?" })).toBe(
        "Which posts are published?",
      );
    });

    it("has no title when none of them is readable text", () => {
      expect(displayTitleFrom({ title: "  ", name: 3 })).toBeUndefined();
      expect(displayTitleFrom({})).toBeUndefined();
    });
  });

  describe("pluralizeLabel", () => {
    it("pluralizes a display label, keeping mass nouns and plurals", () => {
      expect(pluralizeLabel("Social Post")).toBe("Social Posts");
      expect(pluralizeLabel("FAQ")).toBe("FAQs");
      expect(pluralizeLabel("Ask Content")).toBe("Ask Content");
      expect(pluralizeLabel("Site Info")).toBe("Site Info");
      expect(pluralizeLabel("Series")).toBe("Series");
    });
  });

  describe("formatByteSize", () => {
    it("reads sizes in bytes, kilobytes and megabytes", () => {
      expect(formatByteSize(0)).toBe("0 bytes");
      expect(formatByteSize(1)).toBe("1 byte");
      expect(formatByteSize(999)).toBe("999 bytes");
      expect(formatByteSize(1_500)).toBe("1.5 KB");
      expect(formatByteSize(4_000_000)).toBe("4 MB");
      expect(formatByteSize(12_345_678)).toBe("12.3 MB");
    });
  });

  describe("normalizeTag", () => {
    it("should trim, lowercase, and hyphenate spaces and underscores", () => {
      expect(normalizeTag("  Academic Research  ")).toBe("academic-research");
      expect(normalizeTag("data_analysis")).toBe("data-analysis");
      expect(normalizeTag("Machine \t Learning")).toBe("machine-learning");
    });

    it("should keep other punctuation as written", () => {
      expect(normalizeTag("C++")).toBe("c++");
      expect(normalizeTag("ai/ml")).toBe("ai/ml");
    });
  });

  describe("normalizeTags", () => {
    it("should dedupe after normalizing, keeping first-seen order", () => {
      expect(
        normalizeTags([" Research ", "research", "RESEARCH", "data analysis"]),
      ).toEqual(["research", "data-analysis"]);
    });

    it("should drop tags that normalize to an empty string", () => {
      expect(normalizeTags(["", "   ", "design"])).toEqual(["design"]);
    });
  });

  describe("capitalize", () => {
    it("upper-cases the first character and keeps the rest as written", () => {
      expect(capitalize("pending")).toBe("Pending");
      expect(capitalize("anchor-member")).toBe("Anchor-member");
      expect(capitalize("site build")).toBe("Site build");
      expect(capitalize("eMail")).toBe("EMail");
    });

    it("leaves an empty string empty", () => {
      expect(capitalize("")).toBe("");
    });

    it("leaves a string that already starts upper-case unchanged", () => {
      expect(capitalize("Pending")).toBe("Pending");
    });
  });

  describe("escapeXml", () => {
    it("escapes the five XML special characters", () => {
      expect(escapeXml(`<a href="x">Tom & Jerry's</a>`)).toBe(
        "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;",
      );
    });

    it("escapes an apostrophe, so single-quoted attributes stay closed", () => {
      expect(escapeXml("it's")).toBe("it&apos;s");
    });

    it("escapes an ampersand once, before the entities it introduces", () => {
      expect(escapeXml("&lt;")).toBe("&amp;lt;");
    });

    it("leaves text without special characters unchanged", () => {
      expect(escapeXml("Erstes Hauptstück")).toBe("Erstes Hauptstück");
    });
  });

  describe("escapeRegExp", () => {
    it("matches a string holding every special character literally", () => {
      const text = "a.b*c+d?e^f$g{h}i(j)k|l[m]n\\o";
      expect(new RegExp(`^${escapeRegExp(text)}$`).test(text)).toBe(true);
    });

    it("stops a dot from matching any character", () => {
      expect(new RegExp(escapeRegExp("a.c")).test("abc")).toBe(false);
    });

    it("leaves text without special characters unchanged", () => {
      expect(escapeRegExp("plain-text_1")).toBe("plain-text_1");
    });
  });
});

describe("closestName", () => {
  it("finds the nearest name within the distance", () => {
    expect(closestName("dry-rn", ["dry-run", "all", "only"])).toBe("dry-run");
    expect(closestName("enviroment", ["environment", "full"])).toBe(
      "environment",
    );
  });

  it("prefers the nearer of two names", () => {
    expect(closestName("tokn", ["token", "tool"])).toBe("token");
  });

  it("finds nothing farther than the distance", () => {
    expect(closestName("cli", ["startup-check", "child"])).toBeUndefined();
    expect(closestName("abc", ["abcdef"], 2)).toBeUndefined();
  });
});

describe("knownNameHint", () => {
  it("suggests the near name, else lists every one once", () => {
    expect(knownNameHint("tokn", ["tool", "token"])).toBe(
      'Did you mean "token"?',
    );
    expect(knownNameHint("retired", ["tool", "chat", "tool"])).toBe(
      "Known: chat, tool",
    );
  });
});

describe("entityTypeLabel", () => {
  it("takes the label the site gives a type, else names it in words", () => {
    expect(entityTypeLabel("post", { label: "Field note" })).toBe("Field note");
    expect(entityTypeLabel("social-post")).toBe("Social post");
    expect(entityTypeLabel("note")).toBe("Note");
  });
});
