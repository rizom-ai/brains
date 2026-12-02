/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, NativeSelect } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import { useState, type ReactElement } from "react";
import type { FieldDescriptor } from "./api";
import { applyFieldChange } from "./editor-workflow";
import { fieldStyles as f } from "./studio-fields.styles";

/** How a nested field is drawn: as the field component draws any field. */
export type RenderField = (
  descriptor: FieldDescriptor,
  value: unknown,
  onChange: (raw: unknown) => void,
) => ReactElement;

/** One group's values with one field's change applied, as a top-level field
 * change is applied to a draft: cleared removes it. */
function changed(
  current: Record<string, unknown>,
  descriptor: FieldDescriptor,
  raw: unknown,
): Record<string, unknown> {
  return applyFieldChange(current, descriptor, raw);
}

function GroupFields(props: {
  fields: readonly FieldDescriptor[];
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  renderField: RenderField;
}): ReactElement {
  return (
    <div {...stylex.props(f.group)}>
      {props.fields.map((field) => (
        <div key={field.name}>
          {props.renderField(field, props.value[field.name], (raw) =>
            props.onChange(changed(props.value, field, raw)),
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * A group of fields edited in place. Each change hands back the whole group;
 * an optional group whose last value is cleared hands back "", which removes
 * it as a cleared field is removed.
 */
export function GroupField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  renderField: RenderField;
}): ReactElement {
  const current = isRecord(props.value) ? props.value : {};
  const fields = props.descriptor.fields ?? [];
  // An optional group left out needs none of its fields until one is given.
  const absent =
    props.descriptor.required === false && Object.keys(current).length === 0;
  return (
    <div {...stylex.props(f.field)} data-studio-field="group">
      <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      <GroupFields
        fields={
          absent
            ? fields.map((field) => ({ ...field, required: false }))
            : fields
        }
        value={current}
        onChange={(next) =>
          props.onChange(
            Object.keys(next).length === 0 &&
              props.descriptor.required === false
              ? ""
              : next,
          )
        }
        renderField={props.renderField}
      />
    </div>
  );
}

const TITLE_FIELDS = ["title", "label", "name", "id"];
const TITLE_LENGTH = 72;

/** What an item is called in its list: its first named text, or its place. */
function itemTitle(
  item: Record<string, unknown>,
  fields: readonly FieldDescriptor[],
  noun: string,
  index: number,
): string {
  const names = [...TITLE_FIELDS, ...fields.map((field) => field.name)];
  const named = names
    .map((name) => item[name])
    .find(
      (value): value is string =>
        typeof value === "string" && value.trim() !== "",
    );
  if (named === undefined) return `${noun.replace(/^an? /u, "")} ${index + 1}`;
  // One short line: an item titled by a paragraph shows its start.
  const line = named.trim().split("\n")[0] ?? "";
  return line.length > TITLE_LENGTH
    ? `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…`
    : line;
}

/** A new item: each field's default, where it has one. */
function newItem(fields: readonly FieldDescriptor[]): Record<string, unknown> {
  return Object.fromEntries(
    fields.flatMap((field) =>
      field.default === undefined ? [] : [[field.name, field.default]],
    ),
  );
}

/** How a set of fields is laid out: the side panel stacks them, the full
 * editor sets them in its grid. */
export type RenderFields = (
  fields: readonly FieldDescriptor[],
  value: Record<string, unknown>,
  onChange: (next: Record<string, unknown>) => void,
) => ReactElement;

/** The kinds of a value that is one of several kinds. */
type Variants = NonNullable<FieldDescriptor["variants"]>;

/**
 * A value of several kinds: its kind, chosen from the kinds there are, then
 * that kind's own fields. Changing the kind keeps the values of the fields
 * the new kind shares and drops the rest, so nothing the new kind would
 * refuse is saved with it.
 */
export function VariantFields(props: {
  descriptor: FieldDescriptor;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  renderFields: RenderFields;
}): ReactElement {
  const key = props.descriptor.discriminator ?? "kind";
  const variants: Variants = props.descriptor.variants ?? [];
  const current = variants.find(
    (variant) => variant.value === props.value[key],
  );
  const choose = (value: string): void => {
    const next = variants.find((variant) => variant.value === value);
    if (!next) return;
    const kept = Object.fromEntries(
      next.fields.flatMap((field) =>
        props.value[field.name] === undefined
          ? []
          : [[field.name, props.value[field.name]]],
      ),
    );
    props.onChange({ [key]: value, ...kept });
  };
  return (
    <div {...stylex.props(f.group)}>
      <label {...stylex.props(f.field)} data-studio-field="select">
        <span {...stylex.props(f.label)}>Kind</span>
        <NativeSelect
          xstyle={f.control}
          value={current?.value ?? ""}
          onChange={(event) => choose(event.currentTarget.value)}
        >
          {current === undefined && <option value="">—</option>}
          {variants.map((variant) => (
            <option key={variant.value} value={variant.value}>
              {variant.label}
            </option>
          ))}
        </NativeSelect>
      </label>
      {current &&
        props.renderFields(current.fields, props.value, props.onChange)}
    </div>
  );
}

/** A new item of several kinds: the first kind, with its fields' defaults. */
export function newVariantItem(
  descriptor: FieldDescriptor,
): Record<string, unknown> {
  const [first] = descriptor.variants ?? [];
  if (!first) return {};
  return {
    [descriptor.discriminator ?? "kind"]: first.value,
    ...newItem(first.fields),
  };
}

/** How an item's fields are drawn: the side panel stacks them, the full
 * editor sets them in its grid. */
export type RenderItemFields = (
  value: Record<string, unknown>,
  onChange: (next: Record<string, unknown>) => void,
) => ReactElement;

/**
 * A list of groups: each item a card titled by its first named text, closed
 * until opened, moved up or down or removed; a new item starts from the
 * fields' defaults and opens.
 */
export function GroupListField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  renderItemFields: RenderItemFields;
  /** "a step", for the list's buttons. */
  noun: string;
  /** Whether the list shows its own label; a view with its own heading
   * leaves it out. */
  label?: boolean | undefined;
  /** A new item, when it is more than its fields' defaults. */
  createItem?: (() => Record<string, unknown>) | undefined;
}): ReactElement {
  const fields = props.descriptor.fields ?? [];
  const items = (Array.isArray(props.value) ? props.value : []).map((item) =>
    isRecord(item) ? item : {},
  );
  // Which items are open, by position; moves carry it with the item.
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const replace = (index: number, next: Record<string, unknown>): void =>
    props.onChange(items.map((item, at) => (at === index ? next : item)));
  const move = (from: number, to: number): void => {
    const next = [...items];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    setOpen(
      (current) =>
        new Set(
          [...current].map((at) => (at === from ? to : at === to ? from : at)),
        ),
    );
    props.onChange(next);
  };
  const remove = (index: number): void => {
    setOpen(
      (current) =>
        new Set(
          [...current]
            .filter((at) => at !== index)
            .map((at) => (at > index ? at - 1 : at)),
        ),
    );
    props.onChange(items.filter((_, at) => at !== index));
  };
  const toggle = (index: number): void =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  return (
    <div {...stylex.props(f.field)} data-studio-field="group-list">
      {props.label !== false && (
        <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      )}
      {items.map((item, index) => {
        const title = itemTitle(item, fields, props.noun, index);
        const expanded = open.has(index);
        return (
          <section key={index} aria-label={title} {...stylex.props(f.item)}>
            <div {...stylex.props(f.itemHead)}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggle(index)}
                {...stylex.props(f.itemToggle)}
              >
                <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                {title}
              </button>
              <span {...stylex.props(f.itemActions)}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Move ${title} up`}
                  disabled={index === 0}
                  onClick={() => move(index, index - 1)}
                >
                  ↑
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Move ${title} down`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, index + 1)}
                >
                  ↓
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${title}`}
                  onClick={() => remove(index)}
                >
                  ×
                </Button>
              </span>
            </div>
            {expanded &&
              props.renderItemFields(item, (next) => replace(index, next))}
          </section>
        );
      })}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          setOpen((current) => new Set([...current, items.length]));
          props.onChange([
            ...items,
            props.createItem ? props.createItem() : newItem(fields),
          ]);
        }}
      >
        {`Add ${props.noun}`}
      </Button>
    </div>
  );
}

/** Fields stacked, each drawn as any field is. */
export function stackedFields(renderField: RenderField): RenderFields {
  return function StackedFields(fields, value, onChange) {
    return (
      <GroupFields
        fields={fields}
        value={value}
        onChange={onChange}
        renderField={renderField}
      />
    );
  };
}

/** An item's fields stacked, each drawn as any field is. */
export function stackedItemFields(
  fields: readonly FieldDescriptor[],
  renderField: RenderField,
): RenderItemFields {
  return function StackedItemFields(value, onChange) {
    return (
      <GroupFields
        fields={fields}
        value={value}
        onChange={onChange}
        renderField={renderField}
      />
    );
  };
}

/** How a map's value is drawn: a group's fields laid out, anything else as a
 * field of its own, labeled by its key. */
export function mapValueRenderer(
  renderField: RenderField,
  renderFields: RenderFields,
): (
  descriptor: FieldDescriptor,
  key: string,
  value: unknown,
  onChange: (raw: unknown) => void,
) => ReactElement {
  return function MapValue(descriptor, key, value, onChange) {
    if (descriptor.widget === "object" && descriptor.fields?.length)
      return renderFields(
        descriptor.fields,
        isRecord(value) ? value : {},
        (next) => onChange(Object.keys(next).length === 0 ? "" : next),
      );
    return renderField(
      // Cleared, the key goes: nothing here is required.
      { ...descriptor, name: key, label: key, required: false },
      value,
      onChange,
    );
  };
}

/** Whether a value has fields of its own, and so opens and closes. */
function opens(descriptor: FieldDescriptor): boolean {
  return (
    (descriptor.widget === "object" && Boolean(descriptor.fields?.length)) ||
    descriptor.widget === "map" ||
    descriptor.widget === "variant" ||
    descriptor.widget === "list"
  );
}

/**
 * A map of values by key: each key a card that opens to its value, edited as
 * that value's own kind. A fixed set of keys shows every key; otherwise keys
 * are added by name and removed. A key added holds no value until one is
 * given, and a value cleared removes its key, so the map never saves an
 * empty value.
 */
export function MapField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  renderValue: ReturnType<typeof mapValueRenderer>;
  label?: boolean | undefined;
}): ReactElement {
  const current = isRecord(props.value) ? props.value : {};
  const valueField = props.descriptor.field;
  const fixed = props.descriptor.keys;
  const [added, setAdded] = useState<readonly string[]>([]);
  const [pendingKey, setPendingKey] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const keys = fixed ?? [
    ...Object.keys(current),
    ...added.filter((key) => !(key in current)),
  ];
  const set = (key: string, raw: unknown): void => {
    const next = { ...current };
    if (raw === "" || raw === undefined) delete next[key];
    else next[key] = raw;
    props.onChange(
      Object.keys(next).length === 0 && props.descriptor.required === false
        ? ""
        : next,
    );
  };
  const remove = (key: string): void => {
    setAdded((list) => list.filter((item) => item !== key));
    if (key in current) set(key, "");
  };
  const add = (): void => {
    const key = pendingKey.trim();
    setPendingKey("");
    if (!key || keys.includes(key)) return;
    setAdded((list) => [...list, key]);
    setOpen((now) => new Set([...now, key]));
  };
  const toggle = (key: string): void =>
    setOpen((now) => {
      const next = new Set(now);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div {...stylex.props(f.field)} data-studio-field="map">
      {props.label !== false && (
        <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      )}
      {keys.map((key) => {
        // A plain value is edited on its key's row; only a value with
        // fields of its own opens and closes.
        if (valueField && !opens(valueField))
          return (
            <section key={key} aria-label={key} {...stylex.props(f.mapRow)}>
              <div {...stylex.props(f.mapValue)}>
                {props.renderValue(valueField, key, current[key], (raw) =>
                  set(key, raw),
                )}
              </div>
              {!fixed && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Remove ${key}`}
                  onClick={() => remove(key)}
                >
                  ×
                </Button>
              )}
            </section>
          );
        const expanded = open.has(key) || added.includes(key);
        return (
          <section key={key} aria-label={key} {...stylex.props(f.item)}>
            <div {...stylex.props(f.itemHead)}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggle(key)}
                {...stylex.props(f.itemToggle)}
              >
                <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                {key}
              </button>
              {!fixed && (
                <span {...stylex.props(f.itemActions)}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${key}`}
                    onClick={() => remove(key)}
                  >
                    ×
                  </Button>
                </span>
              )}
            </div>
            {expanded &&
              valueField &&
              props.renderValue(valueField, key, current[key], (raw) =>
                set(key, raw),
              )}
          </section>
        );
      })}
      {!fixed && (
        <span {...stylex.props(f.itemHead)}>
          <Input
            type="text"
            value={pendingKey}
            aria-label={`New key in ${props.descriptor.label.toLowerCase()}`}
            placeholder="New key"
            data-studio-map-key=""
            onChange={(event) => setPendingKey(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter") {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button type="button" variant="ghost" size="sm" onClick={add}>
            Add key
          </Button>
        </span>
      )}
    </div>
  );
}
