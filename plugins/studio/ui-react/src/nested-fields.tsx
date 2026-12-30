/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Button, Input, NativeSelect, Textarea } from "@brains/app-ui-react";
import { isRecord } from "@brains/utils/is-record";
import { useId, useState, type ReactElement } from "react";
import type { FieldDescriptor } from "./api";
import { applyFieldChange } from "./editor-workflow";
import { fieldStyles as f } from "./studio-fields.styles";
import { AtPath, useTranslating } from "./translation-mode";
import { useItemKeys } from "./use-item-keys";
import { itemSegment, uniqueItemKey } from "../../src/translation-texts";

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
          <AtPath segment={field.name}>
            {props.renderField(field, props.value[field.name], (raw) =>
              props.onChange(changed(props.value, field, raw)),
            )}
          </AtPath>
        </div>
      ))}
    </div>
  );
}

/** Whether a value says nothing: none, no text, or only such values. */
function isEmptyValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return isRecord(value) && Object.values(value).every(isEmptyValue);
}

/**
 * A group of fields edited in place. Each change hands back the whole group;
 * an optional group left with only empty values hands back "", which removes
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
  // An optional group left out, or given only empty values, as a section's
  // link that defaults to an empty label and address, needs none of its
  // fields until one is given.
  const absent = props.descriptor.required === false && isEmptyValue(current);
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
            isEmptyValue(next) && props.descriptor.required === false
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
  return oneLine(named, TITLE_LENGTH);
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
  const translating = useTranslating();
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
      {!translating && (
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
      )}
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

/** The list with one item moved to another place. */
function moved<Item>(
  list: readonly Item[],
  from: number,
  to: number,
): readonly Item[] {
  const rest = list.filter((_, at) => at !== from);
  return [
    ...rest.slice(0, to),
    ...list.slice(from, from + 1),
    ...rest.slice(to),
  ];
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
  const translating = useTranslating();
  const fields = props.descriptor.fields ?? [];
  const items = (Array.isArray(props.value) ? props.value : []).map((item) =>
    isRecord(item) ? item : {},
  );
  // An item keeps its key, and stays open, wherever it is moved.
  const { keys, next: nextKey, reorder } = useItemKeys(items.length);
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
  const replace = (index: number, next: Record<string, unknown>): void =>
    props.onChange(items.map((item, at) => (at === index ? next : item)));
  const move = (from: number, to: number): void => {
    reorder((current) => moved(current, from, to));
    props.onChange(moved(items, from, to));
  };
  const remove = (index: number): void => {
    reorder((current) => current.filter((_, at) => at !== index));
    props.onChange(items.filter((_, at) => at !== index));
  };
  const toggle = (key: number): void =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  // A list whose items a language version matches by key gives a new item
  // a key of its own, until the owner names it.
  const named = props.descriptor.translationKey;
  const keyed = (item: Record<string, unknown>): Record<string, unknown> =>
    named === undefined ||
    (typeof item[named] === "string" && item[named] !== "")
      ? item
      : { ...item, [named]: uniqueItemKey(props.noun, items, named) };
  return (
    <div {...stylex.props(f.field)} data-studio-field="group-list">
      {props.label !== false && (
        <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      )}
      {items.map((item, index) => {
        const title = itemTitle(item, fields, props.noun, index);
        const key = keys[index] ?? index;
        const expanded = open.has(key);
        return (
          <section key={key} aria-label={title} {...stylex.props(f.item)}>
            <div {...stylex.props(f.itemHead)}>
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => toggle(key)}
                {...stylex.props(f.itemToggle)}
              >
                <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                {title}
              </button>
              {!translating && (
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
              )}
            </div>
            {expanded && (
              <AtPath segment={itemSegment(props.descriptor, item)}>
                {props.renderItemFields(item, (next) => replace(index, next))}
              </AtPath>
            )}
          </section>
        );
      })}
      {!translating && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOpen((current) => new Set([...current, nextKey]));
            props.onChange([
              ...items,
              keyed(props.createItem ? props.createItem() : newItem(fields)),
            ]);
          }}
        >
          {`Add ${props.noun}`}
        </Button>
      )}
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
  const translating = useTranslating();
  const current = isRecord(props.value) ? props.value : {};
  const valueField = props.descriptor.field;
  const fixed = translating ? Object.keys(current) : props.descriptor.keys;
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
                <AtPath segment={key}>
                  {props.renderValue(valueField, key, current[key], (raw) =>
                    set(key, raw),
                  )}
                </AtPath>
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
        const expanded = open.has(key);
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
            {expanded && valueField && (
              <AtPath segment={key}>
                {props.renderValue(valueField, key, current[key], (raw) =>
                  set(key, raw),
                )}
              </AtPath>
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

/** Cells edited in place: a value typed or picked in its own cell. */
const IN_CELL = new Set(["string", "text", "number", "select", "date"]);
const SUMMARY_LENGTH = 28;

/** A cell with fields, in one short line: its first named text, or a dash. */
function cellSummary(value: unknown, cell: FieldDescriptor): string {
  if (!isRecord(value)) return value === undefined ? "—" : String(value);
  const names = [
    ...TITLE_FIELDS,
    ...(cell.fields ?? []).map((field) => field.name),
    ...Object.keys(value),
  ];
  const text = names
    .map((name) => value[name])
    .find(
      (item): item is string => typeof item === "string" && item.trim() !== "",
    );
  return text === undefined ? "…" : oneLine(text, SUMMARY_LENGTH);
}

/** The first line of a text, cut to a length. */
function oneLine(text: string, length: number): string {
  const line = text.trim().split("\n")[0] ?? "";
  return line.length > length
    ? `${line.slice(0, length - 1).trimEnd()}…`
    : line;
}

/** Keys in first-seen order, each once. */
function unique(keys: readonly string[]): string[] {
  return [...new Set(keys)];
}

/** A name typed beside its Add button; Enter adds it too. */
function AddKey(props: {
  label: string;
  placeholder: string;
  button: string;
  onAdd: (key: string) => void;
}): ReactElement {
  const [pending, setPending] = useState("");
  const add = (): void => {
    const key = pending.trim();
    setPending("");
    if (key) props.onAdd(key);
  };
  return (
    <span {...stylex.props(f.gridAdd)}>
      <Input
        type="text"
        value={pending}
        aria-label={props.label}
        placeholder={props.placeholder}
        onChange={(event) => setPending(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") {
            event.preventDefault();
            add();
          }
        }}
      />
      <Button type="button" variant="ghost" size="sm" onClick={add}>
        {props.button}
      </Button>
    </span>
  );
}

/**
 * A map of maps as a table: a row for each outer key, a column for each
 * inner key, a cell for each value. A plain value is typed in its cell; a
 * value with fields shows one short line and opens its fields under the
 * table. Rows and columns that are not a fixed set are added by name and
 * removed whole. An emptied cell removes its inner key and an emptied row its
 * outer key, so the map never saves an empty value.
 */
export function GridField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  renderValue: ReturnType<typeof mapValueRenderer>;
  label?: boolean | undefined;
}): ReactElement {
  const translating = useTranslating();
  const current = isRecord(props.value) ? props.value : {};
  const cell = props.descriptor.field;
  const { rows: fixedRows, columns: fixedColumns } = props.descriptor;
  const name = props.descriptor.label.toLowerCase();
  const [addedRows, setAddedRows] = useState<readonly string[]>([]);
  const [addedColumns, setAddedColumns] = useState<readonly string[]>([]);
  const [open, setOpen] = useState<{ row: string; column: string }>();
  const editorId = useId();
  const cellsOf = (row: string): Record<string, unknown> => {
    const cells = current[row];
    return isRecord(cells) ? cells : {};
  };
  const rows = fixedRows ?? unique([...Object.keys(current), ...addedRows]);
  const columns =
    fixedColumns ??
    unique([
      ...Object.keys(current).flatMap((row) => Object.keys(cellsOf(row))),
      ...addedColumns,
    ]);
  const commit = (next: Record<string, unknown>): void =>
    props.onChange(
      Object.keys(next).length === 0 && props.descriptor.required === false
        ? ""
        : next,
    );
  /** The map with one row's cells replaced; a row left empty goes. */
  const withRow = (
    map: Record<string, unknown>,
    row: string,
    cells: Record<string, unknown>,
  ): Record<string, unknown> => {
    const next = { ...map };
    if (Object.keys(cells).length === 0) delete next[row];
    else next[row] = cells;
    return next;
  };
  const set = (row: string, column: string, raw: unknown): void => {
    const cells = { ...cellsOf(row) };
    if (
      raw === "" ||
      raw === undefined ||
      (isRecord(raw) && Object.keys(raw).length === 0)
    )
      delete cells[column];
    else cells[column] = cell?.widget === "number" ? Number(raw) : raw;
    commit(withRow(current, row, cells));
  };
  const removeRow = (row: string): void => {
    setAddedRows((list) => list.filter((item) => item !== row));
    if (open?.row === row) setOpen(undefined);
    if (!(row in current)) return;
    const next = { ...current };
    delete next[row];
    commit(next);
  };
  const removeColumn = (column: string): void => {
    setAddedColumns((list) => list.filter((item) => item !== column));
    if (open?.column === column) setOpen(undefined);
    if (!Object.keys(current).some((row) => column in cellsOf(row))) return;
    commit(
      Object.keys(current).reduce<Record<string, unknown>>((next, row) => {
        const cells = { ...cellsOf(row) };
        delete cells[column];
        return withRow(next, row, cells);
      }, current),
    );
  };
  const isOpen = (row: string, column: string): boolean =>
    open?.row === row && open.column === column;
  const control = (row: string, column: string): ReactElement | null => {
    if (!cell) return null;
    const value = cellsOf(row)[column];
    const label = `${row}, ${column}`;
    if (cell.widget === "select")
      return (
        <NativeSelect
          xstyle={[f.control, f.gridControl]}
          aria-label={label}
          value={typeof value === "string" ? value : ""}
          onChange={(event) => set(row, column, event.currentTarget.value)}
        >
          <option value="">—</option>
          {(cell.options ?? []).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </NativeSelect>
      );
    if (IN_CELL.has(cell.widget))
      return (
        <Input
          xstyle={[f.control, f.gridControl]}
          type={
            cell.widget === "number"
              ? "number"
              : cell.widget === "date"
                ? "date"
                : "text"
          }
          aria-label={label}
          value={
            typeof value === "string" || typeof value === "number"
              ? String(value)
              : ""
          }
          onChange={(event) => set(row, column, event.currentTarget.value)}
        />
      );
    const expanded = isOpen(row, column);
    return (
      <button
        type="button"
        aria-label={`Edit ${label}`}
        aria-expanded={expanded}
        aria-controls={expanded ? editorId : undefined}
        title={value === undefined ? undefined : cellSummary(value, cell)}
        onClick={() => setOpen(expanded ? undefined : { row, column })}
        {...stylex.props(f.gridCellButton, expanded && f.gridCellOpen)}
      >
        {cellSummary(value, cell)}
      </button>
    );
  };
  // A translation is written cell by cell, each under its row and column;
  // the table's shape is the original's.
  if (translating)
    return (
      <div {...stylex.props(f.field)} data-studio-field="grid">
        {props.label !== false && (
          <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
        )}
        {cell &&
          Object.keys(current).flatMap((row) =>
            Object.entries(cellsOf(row)).map(([column, value]) => (
              <AtPath key={`${row}\u0000${column}`} segment={row}>
                <AtPath segment={column}>
                  {props.renderValue(cell, `${row} · ${column}`, value, (raw) =>
                    set(row, column, raw),
                  )}
                </AtPath>
              </AtPath>
            )),
          )}
      </div>
    );
  const removeButton = (
    what: string,
    key: string,
    onRemove: () => void,
  ): ReactElement => (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={`Remove ${what} ${key}`}
      onClick={onRemove}
    >
      ×
    </Button>
  );
  return (
    <div {...stylex.props(f.field)} data-studio-field="grid">
      {props.label !== false && (
        <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      )}
      {rows.length > 0 && columns.length > 0 && (
        <div {...stylex.props(f.gridScroll)}>
          <table {...stylex.props(f.gridTable)}>
            <thead>
              <tr>
                <td {...stylex.props(f.gridCorner)} />
                {columns.map((column) => (
                  <th key={column} scope="col" {...stylex.props(f.gridHead)}>
                    <span {...stylex.props(f.gridHeadInner)}>
                      <span data-studio-grid-key="">{column}</span>
                      {!fixedColumns &&
                        removeButton("column", column, () =>
                          removeColumn(column),
                        )}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row}>
                  <th scope="row" {...stylex.props(f.gridHead, f.gridRowHead)}>
                    <span {...stylex.props(f.gridHeadInner)}>
                      <span data-studio-grid-key="">{row}</span>
                      {!fixedRows &&
                        removeButton("row", row, () => removeRow(row))}
                    </span>
                  </th>
                  {columns.map((column) => (
                    <td key={column} {...stylex.props(f.gridCell)}>
                      {control(row, column)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && cell && !IN_CELL.has(cell.widget) && (
        <section
          id={editorId}
          aria-label={`${open.row}, ${open.column}`}
          {...stylex.props(f.item, f.gridEditor)}
        >
          <div {...stylex.props(f.itemHead)}>
            <span>{`${open.row} · ${open.column}`}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setOpen(undefined)}
            >
              Done
            </Button>
          </div>
          {props.renderValue(
            cell,
            open.column,
            cellsOf(open.row)[open.column],
            (raw) => set(open.row, open.column, raw),
          )}
        </section>
      )}
      {(!fixedRows || !fixedColumns) && (
        <div {...stylex.props(f.gridAdds)}>
          {!fixedRows && (
            <AddKey
              label={`New row in ${name}`}
              placeholder="New row"
              button="Add row"
              onAdd={(key) => {
                if (!rows.includes(key)) setAddedRows((list) => [...list, key]);
              }}
            />
          )}
          {!fixedColumns && (
            <AddKey
              label={`New column in ${name}`}
              placeholder="New column"
              button="Add column"
              onAdd={(key) => {
                if (!columns.includes(key))
                  setAddedColumns((list) => [...list, key]);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * A list whose items are sentences, such as a skill's examples: each is
 * written in a box of its own, removed by its own button, and a new one
 * starts empty at the end. Items that are single words are tags instead.
 */
export function TextListField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  /** "an example", for the list's buttons. */
  noun: string;
}): ReactElement {
  const translating = useTranslating();
  const items = (Array.isArray(props.value) ? props.value : []).map((item) =>
    typeof item === "string" ? item : "",
  );
  const one = props.noun.replace(/^an? /u, "");
  return (
    <div {...stylex.props(f.field)} data-studio-field="text-list">
      <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      {items.map((item, index) => (
        <div key={index} {...stylex.props(f.itemHead)}>
          <Textarea
            aria-label={`${props.descriptor.label}, ${one} ${String(index + 1)}`}
            rows={2}
            value={item}
            onChange={(event) =>
              props.onChange(
                items.map((existing, at) =>
                  at === index ? event.currentTarget.value : existing,
                ),
              )
            }
          />
          {!translating && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Remove ${one} ${String(index + 1)}`}
              onClick={() =>
                props.onChange(items.filter((_, at) => at !== index))
              }
            >
              ×
            </Button>
          )}
        </div>
      ))}
      {!translating && (
        <span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => props.onChange([...items, ""])}
          >
            Add {props.noun}
          </Button>
        </span>
      )}
    </div>
  );
}
