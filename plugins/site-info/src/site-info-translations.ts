import type { siteMetadataTranslationSchema } from "@brains/site-composition";
import type { z } from "@brains/utils/zod";

type SiteMetadataTranslation = z.output<typeof siteMetadataTranslationSchema>;

/** The entries of a record whose value is given. */
function given(
  entries: Record<string, string | undefined>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entries).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
}

// Legacy: reads site-info's translations block as language versions; removed with site-info-translations-block (docs/legacy-code-inventory.json).
/** The language versions an old translations block holds, by language. */
export function legacySiteVersions(
  translations: Readonly<Record<string, SiteMetadataTranslation>> | undefined,
): Record<string, Record<string, string>> {
  return Object.fromEntries(
    Object.entries(translations ?? {}).map(([language, words]) => [
      language,
      given({
        title: words.title,
        description: words.description,
        copyright: words.copyright,
        ctaHeading: words.cta?.heading,
        ctaButtonText: words.cta?.buttonText,
        ctaButtonLink: words.cta?.buttonLink,
      }),
    ]),
  );
}
