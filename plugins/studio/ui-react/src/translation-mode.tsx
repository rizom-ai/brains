/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, Textarea } from "@brains/app-ui-react";
import {
  textAt,
  withText,
  type TranslationPath,
  type TranslationSegment,
} from "@brains/utils/translation-path";
import {
  createContext,
  Fragment,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { FieldDescriptor } from "./api";
import { StudioStatus } from "./studio-status";
import { fieldStyles as f } from "./studio-fields.styles";
import {
  containsTranslatable,
  fieldTexts,
  isText,
  translatableTexts,
} from "../../src/translation-texts";
import { translationStyles as t } from "./translation-mode.styles";

/**
 * Where the field here sits in a language version of its entry; none when
 * it sits where no version reaches, as inside an item without a key.
 */
const PathContext = createContext<TranslationPath | null>([]);

/** The fields inside sit one step further in: a field's name, a map's key,
 * or a list item by its key; none for an item a version cannot name. */
export function AtPath(props: {
  segment: TranslationSegment | null;
  children: ReactNode;
}): ReactElement {
  const parent = useContext(PathContext);
  return (
    <PathContext.Provider
      value={
        parent === null || props.segment === null
          ? null
          : [...parent, props.segment]
      }
    >
      {props.children}
    </PathContext.Provider>
  );
}

interface Translating {
  language: string;
  /** The language's version, as edited. */
  version: Record<string, unknown>;
  setText: (path: TranslationPath, text: string) => void;
  /** Several texts written at once, as one change of the version. */
  setTexts: (texts: readonly { path: TranslationPath; text: string }[]) => void;
}

const TranslatingContext = createContext<Translating | undefined>(undefined);

/** Whether a translation is being written: its texts change, never the
 * structure that holds them. */
export function useTranslating(): boolean {
  return useContext(TranslatingContext) !== undefined;
}

/** The language version being written; none in the entry's own language. */
export function useTranslationVersion(): Record<string, unknown> | undefined {
  return useContext(TranslatingContext)?.version;
}

/** Writes several texts of the version being written at once, with the
 * language it is in; none in the entry's own language. */
export function useTranslationWriter():
  | {
      language: string;
      write: (
        texts: readonly { path: TranslationPath; text: string }[],
      ) => void;
    }
  | undefined {
  const translating = useContext(TranslatingContext);
  return translating
    ? { language: translating.language, write: translating.setTexts }
    : undefined;
}

/** What a field is to the translation being written: a text, with where its
 * translation goes; a structure holding texts; or nothing to translate. */
export type TranslationPlace =
  | { kind: "text"; path: TranslationPath }
  | { kind: "branch" }
  | { kind: "none" };

/**
 * A text shows when the entry writes it, or when the version translates it
 * though the entry leaves it empty, so its translation can still be edited
 * or cleared; a structure shows when it holds such a text.
 */
function placeOf(
  translating: Translating,
  path: TranslationPath | null,
  descriptor: FieldDescriptor,
  value: unknown,
): TranslationPlace {
  if (path === null) return { kind: "none" };
  const texts = fieldTexts(descriptor, value, path, translating.version);
  if (texts.length === 0) return { kind: "none" };
  return descriptor.translatable ? { kind: "text", path } : { kind: "branch" };
}

/** What the field here is to the translation being written; nothing while
 * the entry is edited in its own language. */
export function useTranslationPlace(
  descriptor: FieldDescriptor,
  value: unknown,
): TranslationPlace | undefined {
  const translating = useContext(TranslatingContext);
  const path = useContext(PathContext);
  return translating
    ? placeOf(translating, path, descriptor, value)
    : undefined;
}

/**
 * Whether a field one step in shows while a translation is written: only
 * one holding a text to translate does.
 */
export function useShownInTranslation(): (
  descriptor: FieldDescriptor,
  value: unknown,
) => boolean {
  const translating = useContext(TranslatingContext);
  const path = useContext(PathContext);
  return (descriptor, value) =>
    !translating ||
    placeOf(translating, path && [...path, descriptor.name], descriptor, value)
      .kind !== "none";
}

/**
 * A text in translation: its original, read-only and muted, over the
 * translation typed beneath it. An original the entry leaves empty reads
 * "(none)".
 */
export function TranslationText(props: {
  descriptor: FieldDescriptor;
  original: string | undefined;
  path: TranslationPath;
  readOnly?: boolean | undefined;
}): ReactElement | null {
  const translating = useContext(TranslatingContext);
  const id = useId();
  const originalId = useId();
  if (!translating) return null;
  const original = isText(props.original) ? props.original : "";
  const value = textAt(translating.version, props.path) ?? "";
  const long =
    props.descriptor.widget === "text" ||
    original.includes("\n") ||
    original.length > 80;
  const control = {
    id,
    lang: translating.language,
    value,
    disabled: props.readOnly,
    "aria-describedby": originalId,
    onChange: (event: { currentTarget: { value: string } }): void =>
      translating.setText(props.path, event.currentTarget.value),
  };
  return (
    <div {...stylex.props(f.field)} data-studio-field="translation">
      <label htmlFor={id} {...stylex.props(f.label)}>
        {props.descriptor.label}
      </label>
      <p id={originalId} data-studio-original="" {...stylex.props(t.original)}>
        {original || "(none)"}
      </p>
      {long ? (
        <Textarea {...control} xstyle={f.control} rows={3} />
      ) : (
        <Input {...control} xstyle={f.control} type="text" />
      )}
    </div>
  );
}

/** A language's name in that language; its tag when it has none. */
export function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames([tag], { type: "language" }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** A language tag as written canonically ("zh-tw" is "zh-TW"); none when
 * the text is not a tag. */
function canonicalTag(typed: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(typed)[0];
  } catch {
    // Intl refuses a text that is not a tag: it names no language.
    return undefined;
  }
}

/** What a save refused in one language's version. */
export interface VersionError {
  language: string;
  message: string;
}

function LanguageSwitch(props: {
  languages: readonly string[];
  language: string | undefined;
  onChoose: (language: string | undefined) => void;
  untranslated: number;
  total: number;
  errors: readonly VersionError[];
}): ReactElement {
  const [adding, setAdding] = useState(false);
  const [tag, setTag] = useState("");
  const [error, setError] = useState<string>();
  const add = (): void => {
    const typed = tag.trim();
    if (!typed) return;
    const canonical = canonicalTag(typed);
    if (!canonical) {
      setError(`"${typed}" is not a language tag, such as fr or zh-TW.`);
      return;
    }
    setError(undefined);
    setTag("");
    setAdding(false);
    props.onChoose(canonical);
  };
  const choice = (language: string | undefined, name: string): ReactElement => (
    <button
      type="button"
      lang={language}
      aria-pressed={props.language === language}
      onClick={() => props.onChoose(language)}
      {...stylex.props(t.language, props.language === language && t.chosen)}
    >
      {name}
    </button>
  );
  return (
    <div
      role="group"
      aria-label="Language"
      data-studio-language-switch=""
      {...stylex.props(t.bar)}
    >
      <span {...stylex.props(t.languages)}>
        {choice(undefined, "Original")}
        {props.languages.map((language) => (
          <Fragment key={language}>
            <span aria-hidden="true" {...stylex.props(t.separator)}>
              ·
            </span>
            {choice(language, languageName(language))}
          </Fragment>
        ))}
        {adding ? (
          <span {...stylex.props(t.adding)}>
            <Input
              type="text"
              value={tag}
              aria-label="Language tag"
              placeholder="zh-TW"
              xstyle={t.tag}
              autoFocus
              onChange={(event) => setTag(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
                if (event.key === "Escape") {
                  setAdding(false);
                  setTag("");
                  setError(undefined);
                }
              }}
            />
            <Button type="button" variant="ghost" size="sm" onClick={add}>
              Add
            </Button>
          </span>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setAdding(true)}
          >
            Add language
          </Button>
        )}
      </span>
      {props.language !== undefined && (
        <span {...stylex.props(t.count)} aria-live="polite">
          {props.untranslated === 0
            ? `All ${props.total} texts translated`
            : `${props.untranslated} of ${props.total} texts not yet translated`}
        </span>
      )}
      {error && (
        <StudioStatus tone="error" inline>
          {error}
        </StudioStatus>
      )}
      {props.errors.length > 0 && (
        <StudioStatus tone="error" inline>
          {props.errors
            .map(
              ({ language, message }) =>
                `${languageName(language)} not saved: ${message}`,
            )
            .join("; ")}
        </StudioStatus>
      )}
    </div>
  );
}

/**
 * The fields of a type with texts to translate, with a language switch
 * above them listing the entry's language versions. In its own language the
 * entry is edited as ever. In another, the same fields show in the same
 * places, each text its original over its translation and everything else
 * hidden; what is typed is written into that language's version, in the
 * entry's shape.
 */
export function TranslatableFields(props: {
  fields: FieldDescriptor[];
  draft: Record<string, unknown>;
  /** The entry's versions by language, as edited; none where the entry
   * cannot have them yet, as before it is first saved. */
  versions: Readonly<Record<string, Record<string, unknown>>> | undefined;
  onVersionChange: (language: string, texts: Record<string, unknown>) => void;
  /** What the last save refused, language by language. */
  errors?: readonly VersionError[] | undefined;
  /** Draws the fields, told whether a translation is being written. */
  children: (translating: boolean) => ReactNode;
}): ReactElement {
  const [language, setLanguage] = useState<string>();
  // Languages chosen here stay on the switch while they hold nothing yet.
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { versions } = props;
  if (!versions || !props.fields.some(containsTranslatable))
    return <>{props.children(false)}</>;
  const languages = [...new Set([...Object.keys(versions), ...chosen])];
  const version = language === undefined ? {} : (versions[language] ?? {});
  const texts =
    language === undefined ? [] : translatableTexts(props.fields, props.draft);
  const untranslated = texts.filter(
    ({ path }) => textAt(version, path) === undefined,
  ).length;
  const choose = (next: string | undefined): void => {
    setLanguage(next);
    if (next !== undefined)
      setChosen((list) => (list.includes(next) ? list : [...list, next]));
  };
  const translating: Translating | undefined =
    language === undefined
      ? undefined
      : {
          language,
          version,
          setText: (path, text): void =>
            props.onVersionChange(language, withText(version, path, text)),
          setTexts: (texts): void =>
            props.onVersionChange(
              language,
              texts.reduce(
                (written, { path, text }) => withText(written, path, text),
                version,
              ),
            ),
        };
  return (
    <>
      <LanguageSwitch
        languages={languages}
        language={language}
        onChoose={choose}
        untranslated={untranslated}
        total={texts.length}
        errors={props.errors ?? []}
      />
      <TranslatingContext.Provider value={translating}>
        {props.children(translating !== undefined)}
      </TranslatingContext.Provider>
    </>
  );
}
