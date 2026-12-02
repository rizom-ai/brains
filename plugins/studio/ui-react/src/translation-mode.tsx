/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, Textarea } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import {
  createContext,
  Fragment,
  useContext,
  useId,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { StudioStatus } from "./studio-status";
import { fieldStyles as f } from "./studio-fields.styles";
import {
  isText,
  translatableTexts,
  translationAt,
  translationRole,
  withTranslation,
  type FieldPath,
  type TranslationDeclaration,
  type TranslationRole,
} from "./translation-paths";
import { translationStyles as t } from "./translation-mode.styles";

/** Where a field sits in its entry, as the fields around it place it. */
const PathContext = createContext<FieldPath>([]);

/** The fields inside sit one step further in: a field's name, a map's key,
 * or a list position. */
export function AtPath(props: {
  segment: string | number;
  children: ReactNode;
}): ReactElement {
  const parent = useContext(PathContext);
  return (
    <PathContext.Provider value={[...parent, props.segment]}>
      {props.children}
    </PathContext.Provider>
  );
}

interface Translating {
  language: string;
  declaration: TranslationDeclaration;
  /** The entry as written in its own language. */
  root: Record<string, unknown>;
  /** The language's translation, as the entry keeps it. */
  entry: unknown;
  setText: (target: FieldPath, text: string) => void;
}

const TranslatingContext = createContext<Translating | undefined>(undefined);

/** Whether a translation is being written: its texts change, never the
 * structure that holds them. */
export function useTranslating(): boolean {
  return useContext(TranslatingContext) !== undefined;
}

/** What the field here is to the translation being written; nothing while
 * the entry is edited in its own language. */
export function useTranslationPlace(): TranslationRole | undefined {
  const translating = useContext(TranslatingContext);
  const path = useContext(PathContext);
  return translating
    ? translationRole(translating.declaration, path, translating.root)
    : undefined;
}

/**
 * Whether a field one step in, holding a value, shows while a translation
 * is written: a text with nothing written to translate does not.
 */
export function useShownInTranslation(): (
  segment: string,
  value: unknown,
) => boolean {
  const translating = useContext(TranslatingContext);
  const path = useContext(PathContext);
  return (segment, value) => {
    if (!translating) return true;
    const role = translationRole(
      translating.declaration,
      [...path, segment],
      translating.root,
    );
    return role.kind === "branch" || (role.kind === "text" && isText(value));
  };
}

/**
 * A text in translation: its original, read-only and muted, over the
 * translation typed beneath it. An empty original has nothing to translate.
 */
export function TranslationText(props: {
  descriptor: FieldDescriptor;
  original: unknown;
  target: FieldPath;
  readOnly?: boolean | undefined;
}): ReactElement | null {
  const translating = useContext(TranslatingContext);
  const id = useId();
  const originalId = useId();
  const { original } = props;
  if (!translating || !isText(original)) return null;
  const value = translationAt(translating.entry, props.target);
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
      translating.setText(props.target, event.currentTarget.value),
  };
  return (
    <div {...stylex.props(f.field)} data-studio-field="translation">
      <label htmlFor={id} {...stylex.props(f.label)}>
        {props.descriptor.label}
      </label>
      <p id={originalId} data-studio-original="" {...stylex.props(t.original)}>
        {original}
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
function languageName(tag: string): string {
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

function LanguageSwitch(props: {
  languages: readonly string[];
  language: string | undefined;
  onChoose: (language: string | undefined) => void;
  untranslated: number;
  total: number;
  /** What a save refused in the translations, by language and text. */
  issues: readonly ValidationIssue[];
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
                if (event.key === "Escape") setAdding(false);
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
      {props.issues.length > 0 && (
        <StudioStatus tone="error" inline>
          {props.issues
            .map(({ path: [, language, ...place], message }) =>
              [
                typeof language === "string" ? languageName(language) : "",
                `${place.join(".")}${place.length > 0 ? ": " : ""}${message}`,
              ]
                .filter(Boolean)
                .join(" · "),
            )
            .join("; ")}
        </StudioStatus>
      )}
    </div>
  );
}

/**
 * The fields of a type that translates its texts, with a language switch
 * above them. In its own language the entry is edited as ever. In another,
 * the same fields show in the same places, each text its original over its
 * translation and everything else hidden; what is typed is written into the
 * entry's translations, in the shape its type keeps them. Its translations
 * field is edited this way, never as a section of its own.
 */
export function TranslatableFields(props: {
  declaration: TranslationDeclaration | undefined;
  fields: FieldDescriptor[];
  draft: Record<string, unknown>;
  onChange: (descriptor: FieldDescriptor, raw: unknown) => void;
  /** What a save refused; the translations' own are shown by the switch,
   * since their field is not drawn. */
  issues?: readonly ValidationIssue[] | undefined;
  /** Draws the fields, told whether a translation is being written. */
  children: (fields: FieldDescriptor[], translating: boolean) => ReactNode;
}): ReactElement {
  const [language, setLanguage] = useState<string>();
  // Languages chosen here stay on the switch while they hold nothing yet.
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const { declaration } = props;
  if (!declaration) return <>{props.children(props.fields, false)}</>;
  const field: FieldDescriptor = props.fields.find(
    (descriptor) => descriptor.name === declaration.field,
  ) ?? {
    name: declaration.field,
    label: "Translations",
    widget: "map",
    required: false,
  };
  const stored = props.draft[declaration.field];
  const translations = isRecord(stored) ? stored : {};
  const languages = [...new Set([...Object.keys(translations), ...chosen])];
  const entry = language === undefined ? undefined : translations[language];
  const texts =
    language === undefined ? [] : translatableTexts(declaration, props.draft);
  const untranslated = texts.filter(
    (text) => translationAt(entry, text.target).trim() === "",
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
          declaration,
          root: props.draft,
          entry,
          setText: (target, text): void => {
            const next = { ...translations };
            const written = withTranslation(entry, target, text);
            if (written === undefined) delete next[language];
            else next[language] = written;
            props.onChange(field, Object.keys(next).length === 0 ? "" : next);
          },
        };
  return (
    <>
      <LanguageSwitch
        languages={languages}
        language={language}
        onChoose={choose}
        untranslated={untranslated}
        total={texts.length}
        issues={(props.issues ?? []).filter(
          (issue) => issue.path[0] === declaration.field,
        )}
      />
      <TranslatingContext.Provider value={translating}>
        {props.children(
          props.fields.filter(
            (descriptor) => descriptor.name !== declaration.field,
          ),
          translating !== undefined,
        )}
      </TranslatingContext.Provider>
    </>
  );
}
