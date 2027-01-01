/**
 * String utility functions
 */

import { envValueOf } from "./env-aliases";

const ENV_VAR_PATTERN = /\$\{[^}]+\}/g;

type Environment = Readonly<Record<string, string | undefined>>;

/**
 * Interpolate ${ENV_VAR} references in a string with process.env values.
 * Returns the original string if no references are found.
 * Returns undefined if any referenced env var is not set.
 */
export function interpolateEnvVar(
  value: string,
  env: Environment = process.env,
): string | undefined {
  const matches = value.match(ENV_VAR_PATTERN);
  if (!matches) return value;

  let result = value;
  for (const match of matches) {
    const varName = match.slice(2, -1); // strip ${ and }
    // An empty variable is how deploy tooling passes an unset secret; a
    // renamed variable is read under either of its names.
    const envValue = envValueOf(env, varName);
    if (envValue === undefined) return undefined;
    result = result.replace(match, envValue);
  }
  return result;
}

/**
 * Recursively interpolate ${ENV_VAR} references in a parsed object.
 * - String values: "${VAR}" → process.env.VAR
 * - Object keys: "${VAR}" → process.env.VAR
 * - Removes entries where env vars are not set or empty
 */
export function interpolateEnv(
  data: unknown,
  env: Environment = process.env,
): unknown {
  if (typeof data === "string") {
    return interpolateEnvVar(data, env);
  }

  if (Array.isArray(data)) {
    return data
      .map((item) => interpolateEnv(item, env))
      .filter((item) => item !== undefined);
  }

  if (typeof data === "object" && data !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      const interpolatedKey = interpolateEnvVar(key, env);
      if (interpolatedKey === undefined) continue;

      const interpolatedValue = interpolateEnv(value, env);
      if (interpolatedValue === undefined) continue;

      result[interpolatedKey] = interpolatedValue;
    }
    return result;
  }

  return data;
}

/** German letters as German writes them without umlauts or ß. */
const GERMAN_LETTERS: Record<string, string> = {
  ä: "ae",
  ö: "oe",
  ü: "ue",
  ß: "ss",
};

/**
 * The longest slug, in bytes of UTF-8. A slug becomes a file name, and a disk
 * takes 255 bytes of one, whatever the script: 85 Chinese characters. The
 * rest is room for what is added to it: a number, a date, a language, an
 * extension.
 */
const MAX_SLUG_BYTES = 200;

/**
 * Convert a string to a URL-safe slug. Letters and digits of every script
 * are kept. Latin letters are transliterated, not dropped: German umlauts and
 * ß as German writes them, other accents bare. Compatibility forms such as
 * full-width letters fold to their plain equivalents. A long text's slug is
 * cut to what a file name holds (`fitSlug`).
 */
export function slugify(text: string): string {
  return fitSlug(wholeSlug(text), MAX_SLUG_BYTES);
}

/** `slugify` however long the slug is, for a caller that cuts it itself. */
export function wholeSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[äöüß]/g, (letter) => GERMAN_LETTERS[letter] ?? letter)
    .normalize("NFKC")
    .replace(/\p{Script=Latin}/gu, (letter) =>
      letter.normalize("NFD").replace(/\p{M}/gu, ""),
    ) // Drop Latin accents
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "") // Remove symbols and punctuation
    .replace(/(^|[^\p{L}\p{M}])\p{M}+/gu, "$1") // Drop marks left without a letter
    .replace(/[\s_-]+/g, "-") // Replace spaces, underscores, hyphens with single hyphen
    .replace(/^-+|-+$/g, ""); // Remove leading/trailing hyphens
}

/**
 * A slug of at most `maxBytes` bytes of UTF-8. One that fits stays as it is.
 * One that is cut ends in a hash of the whole, so two long ones that begin
 * alike stay two, and the same one is always cut the same way.
 */
export function fitSlug(slug: string, maxBytes: number): string {
  if (startWithin(slug, maxBytes) === slug) return slug;
  const hash = textHash(slug);
  const start = startWithin(slug, maxBytes - hash.length - 1);
  return `${start.replace(/-+$/, "")}-${hash}`;
}

/** As much of a text's start as fits in `maxBytes`, in whole characters. */
function startWithin(text: string, maxBytes: number): string {
  const { read } = new TextEncoder().encodeInto(text, new Uint8Array(maxBytes));
  return text.slice(0, read);
}

/**
 * Shorten a slug to at most `maxLength` characters, counting whole code
 * points so no character is cut in half, without a trailing hyphen.
 */
export function truncateSlug(slug: string, maxLength: number): string {
  return Array.from(slug).slice(0, maxLength).join("").replace(/-+$/, "");
}

/**
 * Derive a URL-safe slug from a URL by extracting the hostname
 * and replacing dots with hyphens.
 * e.g. "https://yeehaa.io" → "yeehaa-io"
 *      "https://ranger.rizom.ai" → "ranger-rizom-ai"
 */
export function slugifyUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/\./g, "-");
  } catch {
    const hostname = url.split("/")[0] ?? url;
    return hostname.replace(/\./g, "-");
  }
}

/**
 * Derive an ID from text by slugifying it, with optional suffix. The same
 * text always gives the same ID, because derived entities are matched by it.
 */
export function generateIdFromText(text: string, suffix?: string): string {
  const slug = slugify(text);
  if (!slug) {
    // Text without letters or digits: name it by a hash of the text.
    const hash = textHash(text);
    return suffix ? `id-${hash}-${suffix}` : `id-${hash}`;
  }
  return suffix ? `${slug}-${suffix}` : slug;
}

/**
 * Normalize a free-form tag conservatively: trim, lowercase, and turn runs
 * of whitespace or underscores into a single hyphen. Other characters stay.
 */
export function normalizeTag(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, "-");
}

/**
 * Normalize tags and drop empties and duplicates, keeping first-seen order.
 */
export function normalizeTags(raw: string[]): string[] {
  return Array.from(new Set(raw.map(normalizeTag).filter(Boolean)));
}

/**
 * Words that don't change form in plural
 */
const INVARIANT_WORDS = new Set(["series", "species", "sheep", "deer", "fish"]);

/**
 * Simple English pluralization for common cases
 * Handles: invariant words, consonant+y → -ies, -s/-x/-ch → -es, default → -s
 */
export function pluralize(word: string): string {
  // Check for invariant words (case-insensitive)
  if (INVARIANT_WORDS.has(word.toLowerCase())) {
    return word;
  }
  // Handle common cases
  // Only consonant + y becomes ies (baby → babies), vowel + y stays ys (essay → essays)
  if (word.endsWith("y") && word.length > 1) {
    const beforeY = word[word.length - 2];
    const isVowelBeforeY = "aeiou".includes(beforeY?.toLowerCase() ?? "");
    if (!isVowelBeforeY) {
      return word.slice(0, -1) + "ies";
    }
  }
  if (word.endsWith("s") || word.endsWith("x") || word.endsWith("ch")) {
    return word + "es";
  }
  return word + "s";
}

/** Upper-case the first character and keep the rest as written: "site build" → "Site build". */
export function capitalize(value: string): string {
  return `${value.slice(0, 1).toUpperCase()}${value.slice(1)}`;
}

/**
 * Convert a camelCase, snake_case, or kebab-case identifier to a label in
 * sentence case, as Studio's written labels are: "publishedAt" →
 * "Published at". Acronyms and brand names keep their usual form ("OG
 * image", "Social media LinkedIn"). Collapses runs of whitespace.
 */
export function formatLabel(name: string): string {
  return name
    .replace(/[-_]/g, " ")
    .replace(/([A-Z])/g, " $1")
    .split(/\s+/)
    .filter(Boolean)
    .map((word, index) => {
      const usual = LABEL_WORDS[word.toLowerCase()];
      if (usual !== undefined) return usual;
      const lower = word.toLowerCase();
      return index === 0
        ? lower.charAt(0).toUpperCase() + lower.slice(1)
        : lower;
    })
    .join(" ");
}

/** Metadata keys that name an entry, in the order people expect to read them. */
const TITLE_KEYS = ["title", "name", "question"] as const;

/** The readable name in an entry's metadata, if it has one. */
export function displayTitleFrom(
  metadata: Record<string, unknown>,
): string | undefined {
  for (const key of TITLE_KEYS) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

/** Words whose usual written form is not plain title case. */
const LABEL_WORDS: Record<string, string> = {
  ai: "AI",
  api: "API",
  atproto: "AT Protocol",
  css: "CSS",
  cta: "CTA",
  faq: "FAQ",
  github: "GitHub",
  html: "HTML",
  id: "ID",
  json: "JSON",
  linkedin: "LinkedIn",
  og: "OG",
  pdf: "PDF",
  rss: "RSS",
  seo: "SEO",
  ui: "UI",
  uri: "URI",
  url: "URL",
};

/** Words a label names as an amount, not as countable items. */
const MASS_NOUNS = new Set(["content", "info", "information", "data", "media"]);

/**
 * Pluralize a display label for people, not for paths: a label already
 * plural or ending in a mass noun ("Ask Content", "Site Info") stays as is.
 */
export function pluralizeLabel(label: string): string {
  const last = label.split(" ").at(-1)?.toLowerCase() ?? "";
  if (label.endsWith("s") || MASS_NOUNS.has(last)) return label;
  return pluralize(label);
}

/**
 * Convert a kebab-case entity type to a human-friendly collection name:
 * "social-post" → "Social posts", "faq" → "FAQs", "site-info" → "Site info".
 */
export function toDisplayName(entityType: string): string {
  return pluralizeLabel(formatLabel(entityType));
}

const LINK_LABEL_CANONICAL: Record<string, string> = {
  github: "GitHub",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  email: "Email",
  website: "Website",
};

/**
 * Format a link/platform label for display. Known platforms
 * (github, linkedin, etc.) resolve to their canonical spelling;
 * unknown labels fall back to title case.
 */
export function displayLinkLabel(label: string): string {
  const key = label.toLowerCase();
  const canonical = LINK_LABEL_CANONICAL[key];
  if (canonical !== undefined) return canonical;
  return label.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Resolve a possibly-relative URL against an optional base.
 * Returns the original input unchanged when there is no base or
 * when URL construction fails.
 */
export function resolveUrl(url: string, baseUrl: string | undefined): string {
  if (!baseUrl) return url;
  try {
    return new URL(url, baseUrl).toString();
  } catch {
    return url;
  }
}

/**
 * Calculate estimated reading time in minutes
 * Based on average reading speed of 200 words per minute
 */
export function calculateReadingTime(content: string): number {
  const wordsPerMinute = 200;
  const wordCount = content
    .split(/\s+/)
    .filter((word) => word.length > 0).length;
  return Math.max(1, Math.ceil(wordCount / wordsPerMinute));
}

/**
 * Extract the first sentence from a block of text, capped at 200 chars
 * with ellipsis. Returns undefined for empty input.
 */
export function firstSentence(text: string): string | undefined {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/^(.*?[.!?])(?:\s|$)/);
  if (match?.[1]) return match[1];
  return trimmed.length <= 200 ? trimmed : `${trimmed.slice(0, 197)}…`;
}

/**
 * Truncate text to a maximum length, ending at a word boundary
 */
export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  const truncated = text.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(" ");
  return lastSpace > 0
    ? truncated.slice(0, lastSpace) + "..."
    : truncated + "...";
}

/**
 * Escape a string so it matches itself literally inside a `RegExp` source.
 */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Escape a string for safe interpolation into HTML text or
 * double/single-quoted attribute values.
 */
export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Escape a string for safe interpolation into XML text or double/single-quoted
 * attribute values, using XML's predefined entities.
 */
export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** 32-bit FNV-1a of the text in base 36: short, stable, browser-safe. */
function textHash(text: string): string {
  const hash = Array.from(text).reduce(
    (state, char) =>
      Math.imul(state ^ (char.codePointAt(0) ?? 0), 0x01000193) >>> 0,
    0x811c9dc5,
  );
  return hash.toString(36);
}

/** A size as people read it: bytes, then decimal kilobytes and megabytes. */
export function formatByteSize(bytes: number): string {
  if (bytes < 1_000) return `${bytes} ${bytes === 1 ? "byte" : "bytes"}`;
  const [size, unit] =
    bytes < 1_000_000 ? [bytes / 1_000, "KB"] : [bytes / 1_000_000, "MB"];
  return `${Number(size.toFixed(1))} ${unit}`;
}

/** Levenshtein distance: single-character inserts, deletes and swaps. */
function editDistance(a: string, b: string): number {
  const firstRow = Array.from({ length: b.length + 1 }, (_, j) => j);
  const lastRow = [...a].reduce(
    (previous, charA, i) =>
      [...b].reduce<number[]>(
        (row, charB, j) => [
          ...row,
          Math.min(
            (previous[j + 1] ?? 0) + 1,
            (row[j] ?? 0) + 1,
            (previous[j] ?? 0) + (charA === charB ? 0 : 1),
          ),
        ],
        [i + 1],
      ),
    firstRow,
  );
  return lastRow[b.length] ?? 0;
}

/**
 * The candidate nearest to a mistyped name, within `maxDistance` edits; the
 * earlier candidate on a tie. Undefined when none is that near.
 */
export function closestName(
  name: string,
  candidates: readonly string[],
  maxDistance = 2,
): string | undefined {
  return candidates
    .map((candidate) => ({
      candidate,
      distance: editDistance(name, candidate),
    }))
    .filter(({ distance }) => distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance)[0]?.candidate;
}

/**
 * What to tell someone whose `name` is none of `known`: the near one it was
 * probably meant to be, else every one there is.
 */
export function knownNameHint(name: string, known: readonly string[]): string {
  const near = closestName(name, known);
  return near
    ? `Did you mean "${near}"?`
    : `Known: ${[...new Set(known)].sort().join(", ")}`;
}

/**
 * What people call an entry type: the label the brain's site gives it
 * ("Field note" for posts), else its name in words. An action item is a "Task",
 * as its page and its projects call it.
 * Every surface that names a type, Library or Publishing, names it so.
 */
export function entityTypeLabel(
  entityType: string,
  display?: { label?: string | undefined },
): string {
  return (
    display?.label ??
    (entityType === "action-item" ? "Task" : formatLabel(entityType))
  );
}
