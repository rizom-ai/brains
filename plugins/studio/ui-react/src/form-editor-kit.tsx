/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, NativeSelect, Textarea } from "@brains/app-ui-react";
import { formatLabel } from "@brains/utils/string-utils";
import type { TranslationPath } from "@brains/utils/translation-path";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import type { FieldDescriptor } from "./api";
import type { FormChange } from "./form-sheets";
import { TranslationText, useTranslating } from "./translation-mode";
import { formEditorStyles as s } from "./form-editor.styles";

/** The pieces every part of the form editor is drawn with. */

export function child(
  descriptor: FieldDescriptor | undefined,
  name: string,
): FieldDescriptor | undefined {
  return (
    descriptor?.fields?.find((field) => field.name === name) ??
    descriptor?.variants
      ?.flatMap((variant) => variant.fields)
      .find((field) => field.name === name)
  );
}

export function FormText(props: {
  label: string;
  value: string;
  path: TranslationPath;
  onChange: (value: string) => void;
  readOnly: boolean;
  long?: boolean;
  hideLabel?: boolean;
}): ReactElement {
  const id = useId();
  const translating = useTranslating();
  if (translating)
    return (
      <TranslationText
        descriptor={{
          name: props.label,
          label: props.label,
          widget: props.long ? "text" : "string",
          translatable: true,
        }}
        original={props.value}
        path={props.path}
        readOnly={props.readOnly}
      />
    );
  const control = {
    id,
    value: props.value,
    readOnly: props.readOnly,
    "aria-label": props.hideLabel ? props.label : undefined,
    onChange: (event: { currentTarget: { value: string } }): void =>
      props.onChange(event.currentTarget.value),
  };
  return (
    <div {...stylex.props(s.text)}>
      {!props.hideLabel && (
        <label htmlFor={id} {...stylex.props(s.textLabel)}>
          {props.label}
        </label>
      )}
      {props.long ? (
        <Textarea {...control} rows={3} />
      ) : (
        <Input {...control} type="text" />
      )}
    </div>
  );
}

export function Tabs<T extends string>(props: {
  label: string;
  choices: readonly { id: T; label: string }[];
  chosen: T | undefined;
  onChoose: (id: T) => void;
}): ReactElement {
  return (
    <div role="group" aria-label={props.label} {...stylex.props(s.tabs)}>
      {props.choices.map((choice) => (
        <button
          key={choice.id}
          type="button"
          aria-pressed={choice.id === props.chosen}
          onClick={() => props.onChoose(choice.id)}
          {...stylex.props(s.tab, choice.id === props.chosen && s.tabChosen)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

export function Part(props: {
  title: string;
  lede: string;
  children: ReactNode;
}): ReactElement {
  return (
    <section {...stylex.props(s.part)} data-form-editor-part={props.title}>
      <h2 {...stylex.props(s.partTitle)}>{props.title}</h2>
      <p {...stylex.props(s.lede)}>{props.lede}</p>
      {props.children}
    </section>
  );
}

/** A type named by its key, where it has no title of its own. */
export const typeName = (id: string): string => formatLabel(id);

export interface PartProps {
  draft: Record<string, unknown>;
  scoring: Record<string, unknown>;
  scoringField: FieldDescriptor | undefined;
  readOnly: boolean;
  setScoring: (scoring: Record<string, unknown>) => void;
  setSteps: (steps: Record<string, unknown>[]) => void;
  /** Applies a sheet's changes to the draft, or to the language version
   * being written. */
  applyChanges: (changes: readonly FormChange[]) => void;
}

/** A setting chosen from the form's own things, by their names. */
export function Choice(props: {
  label: string;
  value: string;
  /** What choosing nothing means. */
  none: string;
  choices: readonly { value: string; label: string }[];
  readOnly: boolean;
  onChange: (value: string | undefined) => void;
}): ReactElement {
  const id = useId();
  return (
    <div {...stylex.props(s.text)}>
      <label htmlFor={id} {...stylex.props(s.textLabel)}>
        {props.label}
      </label>
      <NativeSelect
        id={id}
        value={props.value}
        disabled={props.readOnly}
        onChange={(event) =>
          props.onChange(event.currentTarget.value || undefined)
        }
      >
        <option value="">{props.none}</option>
        {props.value !== "" &&
          !props.choices.some((choice) => choice.value === props.value) && (
            <option value={props.value}>{props.value} (not in the form)</option>
          )}
        {props.choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** A share, typed as a percentage; empty for none. */
export function Percent(props: {
  label: string;
  value: string;
  readOnly: boolean;
  onChange: (typed: string) => void;
}): ReactElement {
  const id = useId();
  return (
    <div {...stylex.props(s.text)}>
      <label htmlFor={id} {...stylex.props(s.textLabel)}>
        {props.label}
      </label>
      <Input
        id={id}
        type="number"
        min={1}
        max={100}
        inputMode="numeric"
        placeholder="Never"
        value={props.value}
        readOnly={props.readOnly}
        onChange={(event) => props.onChange(event.currentTarget.value)}
      />
    </div>
  );
}

/** Move an item up or down its list, or remove it. */
export function ItemActions(props: {
  noun: string;
  readOnly: boolean;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}): ReactElement | null {
  if (props.readOnly) return null;
  return (
    <span {...stylex.props(s.itemActions)}>
      <button
        type="button"
        aria-label={`Move the ${props.noun} up`}
        disabled={props.first}
        onClick={() => props.onMove(-1)}
        {...stylex.props(s.step)}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={`Move the ${props.noun} down`}
        disabled={props.last}
        onClick={() => props.onMove(1)}
        {...stylex.props(s.step)}
      >
        ↓
      </button>
      <button
        type="button"
        aria-label={`Remove the ${props.noun}`}
        onClick={props.onRemove}
        {...stylex.props(s.step)}
      >
        ×
      </button>
    </span>
  );
}

/** A name typed for something new, then added. */
export function AddNamed(props: {
  label: string;
  action: string;
  onAdd: (name: string) => void;
}): ReactElement {
  const [name, setName] = useState("");
  const add = (): void => {
    if (name.trim() === "") return;
    props.onAdd(name.trim());
    setName("");
  };
  return (
    <div {...stylex.props(s.addRow)}>
      <Input
        type="text"
        aria-label={props.label}
        placeholder={props.label}
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
        }}
      />
      <Button type="button" variant="ghost" size="sm" onClick={add}>
        {props.action}
      </Button>
    </div>
  );
}
