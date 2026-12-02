import {
  defineEntity,
  defineEntityPackage,
  z,
  type EntityDefinition,
  type EntityPackageDefinition,
} from "@brains/sdk/entities";
import {
  decodeEntityIdPath,
  withPersistValidator,
} from "@brains/sdk/internal/entity-runtime";

type TranslationMetadataSchema = z.ZodObject<
  Record<string, never>,
  z.core.$loose
>;
/**
 * A language version's texts, in its entry's shape: whatever its entry's
 * translatable fields hold, and the keys of the list items they sit in.
 */
export const translationMetadataSchema: TranslationMetadataSchema =
  z.looseObject({});

/** `<type>:<entry id>:<language>`, the language a BCP 47 tag. */
const LANGUAGE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/iu;

/**
 * The `translation` type: a language version of another entry. It is the
 * file next to that entry, its language before the extension
 * (`form/brand-test.zh-TW.yaml`), holding the translated text of the
 * entry's translatable fields in the entry's shape. The knowledge is the
 * entry's: a version is never embedded, searched or a projection source,
 * and it is reached from its entry, not listed on its own.
 */
export const translation: EntityDefinition<
  "translation",
  typeof translationMetadataSchema
> = withPersistValidator(
  defineEntity({
    type: "translation",
    purpose:
      "A language version of another entry: the translated text of its translatable fields, in that entry's shape. Reached from its entry; never knowledge on its own.",
    classification: "system",
    metadata: translationMetadataSchema,
    hasBody: false,
    config: {
      storage: "yaml",
      embeddable: false,
      fullTextSearchable: false,
      includeInBroadSearch: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    },
  }),
  ({ id }) => {
    const segments = decodeEntityIdPath(id);
    if (segments.length < 3 || !LANGUAGE.test(segments.at(-1) ?? ""))
      throw new Error(
        "A language version is named <type>:<entry id>:<language>",
      );
  },
);

/** The translation type, as one package. */
export const translationPackage: EntityPackageDefinition<
  readonly [typeof translation]
> = defineEntityPackage({ id: "translation", entities: [translation] });

export default translationPackage;
