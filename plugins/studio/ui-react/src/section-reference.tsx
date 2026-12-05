/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import type { FieldDescriptor, SectionReference } from "./api";
import { translationStyles as t } from "./translation-mode.styles";

/** A language as its readers name it in English: "en" is "English". */
function languageName(tag: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(tag) ?? tag;
  } catch {
    // A tag the runtime cannot name is shown as written.
    return tag;
  }
}

/** Every text a value holds, in order: a list's items, a group's fields. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return value.trim() === "" ? [] : [value];
  if (typeof value === "number") return [String(value)];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (typeof value === "object" && value !== null)
    return Object.values(value).flatMap(textsOf);
  return [];
}

/**
 * The default language's words for a field of a translated site text, under
 * the field, for reference: each text it holds on a line of its own. It
 * never fills the translation in. Nothing shows where it holds no text.
 */
export function SectionReferenceValue(props: {
  descriptor: FieldDescriptor;
  reference: SectionReference;
}): ReactElement | null {
  const texts = textsOf(props.reference.values[props.descriptor.name]);
  if (texts.length === 0) return null;
  const language = languageName(props.reference.language);
  return (
    <p data-studio-reference="" {...stylex.props(t.original, t.reference)}>
      <strong>{language}</strong>{" "}
      {texts.map((text, index) => (
        <span key={index}>
          {index > 0 && <br />}
          {text}
        </span>
      ))}
    </p>
  );
}
