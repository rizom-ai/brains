/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { applyFieldChange } from "./editor-workflow";
import { Field, listItemNoun } from "./entity-fields";
import { isFieldVisible } from "./field-visibility";
import {
  GridField,
  GroupListField,
  MapField,
  mapValueRenderer,
  newVariantItem,
  VariantFields,
  type RenderField,
  type RenderFields,
} from "./nested-fields";
import type { GroupingValueRules } from "../../src/grouping-definitions-contract";
import { isRecord } from "@brains/utils/is-record";
import { StudioStatus } from "./studio-status";
import { SystemReadOnlyValue } from "./read-only-value";
import { systemFieldStyles as s } from "./studio-system-fields.styles";
import {
  AtPath,
  useShownInTranslation,
  useTranslating,
  useTranslationPlace,
} from "./translation-mode";

const pairedLists = new Set(["preferredTerms", "preferred", "avoid"]);
const longFields = new Set([
  "description",
  "purpose",
  "positioning",
  "summary",
  "artDirection",
  "composition",
]);
function presentedField(field: FieldDescriptor): FieldDescriptor {
  return field.widget === "string" && longFields.has(field.name)
    ? { ...field, widget: "text" }
    : field;
}

export function StudioSystemFields(props: {
  vocabularies?: Record<string, GroupingValueRules> | undefined;
  literalFields?: readonly string[] | undefined;
  suggestions?: Record<string, readonly string[]> | undefined;
  fields: FieldDescriptor[];
  draft: Record<string, unknown>;
  title: string;
  readOnly: boolean;
  issues?: ValidationIssue[] | undefined;
  onChange: (descriptor: FieldDescriptor, value: unknown) => void;
  renderAssist?: ((descriptor: FieldDescriptor) => ReactNode) | undefined;
}): ReactElement | null {
  const translating = useTranslating();
  const shown = useShownInTranslation();
  const fields = props.fields.filter(
    (field) =>
      shown(field, props.draft[field.name]) &&
      isFieldVisible(field, props.draft) &&
      (!props.readOnly ||
        props.draft[field.name] !== undefined ||
        field.required !== false),
  );
  if (fields.length === 0) return null;
  // A translation is written in place even where the entry reads as a
  // profile; its controls follow the form's own.
  if (props.readOnly && !translating)
    return (
      <div data-studio-system-fields="" {...stylex.props(s.root)}>
        {props.title && <h2 {...stylex.props(s.heading)}>{props.title}</h2>}
        <dl {...stylex.props(s.profile)}>
          {fields.map((field) => (
            <div key={field.name} {...stylex.props(s.row)}>
              <dt {...stylex.props(s.term)}>{field.label}</dt>
              <dd {...stylex.props(s.value)}>
                <SystemReadOnlyValue
                  vocabulary={props.vocabularies?.[field.name]}
                  literalStrings={props.literalFields?.includes(field.name)}
                  value={props.draft[field.name]}
                  field={field}
                  fields={field.fields}
                />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    );
  const grouped = fields.filter(
    (field) => field.widget === "object" && field.fields?.length,
  );
  const readers = ["forGroup", "visibility"];
  const simple = fields.filter(
    (field) => !grouped.includes(field) && !readers.includes(field.name),
  );
  // Who reads it: one of the person's groups, or else a level.
  const access = fields
    .filter(
      (field) =>
        readers.includes(field.name) && isFieldVisible(field, props.draft),
    )
    .sort((a, b) => readers.indexOf(a.name) - readers.indexOf(b.name));
  const render = (field: FieldDescriptor): ReactElement => (
    <AtPath key={field.name} segment={field.name}>
      <SystemField
        vocabulary={props.vocabularies?.[field.name]}
        literalList={props.literalFields?.includes(field.name)}
        suggestions={props.suggestions?.[field.name]}
        descriptor={field}
        value={props.draft[field.name]}
        issues={props.issues}
        onChange={(value) => props.onChange(field, value)}
      >
        {!translating && props.renderAssist?.(field)}
      </SystemField>
    </AtPath>
  );
  return (
    <div data-studio-system-fields="" {...stylex.props(s.root)}>
      {simple.length > 0 && (
        <>
          {props.title && <h2 {...stylex.props(s.heading)}>{props.title}</h2>}
          <div data-studio-system-grid="" {...stylex.props(s.grid)}>
            {simple.map(render)}
          </div>
        </>
      )}
      {grouped.map(render)}
      {access.length > 0 && (
        <section {...stylex.props(s.section)}>
          <h2 {...stylex.props(s.heading)}>Access</h2>
          <div data-studio-system-grid="" {...stylex.props(s.grid)}>
            {access.map(render)}
          </div>
        </section>
      )}
    </div>
  );
}

function SystemField(props: {
  vocabulary?: GroupingValueRules | undefined;
  literalList?: boolean | undefined;
  suggestions?: readonly string[] | undefined;
  descriptor: FieldDescriptor;
  value: unknown;
  issues?: ValidationIssue[] | undefined;
  onChange: (value: unknown) => void;
  children?: ReactNode;
}): ReactElement | null {
  // While a translation is written, what has nothing to translate is left
  // out; a text is drawn by its field.
  const place = useTranslationPlace(props.descriptor, props.value);
  if (place?.kind === "none") return null;
  const descriptor = presentedField(props.descriptor);
  if (descriptor.widget === "object" && descriptor.fields?.length)
    return <SystemObjectField {...props} />;
  if (
    descriptor.widget === "list" &&
    (descriptor.fields?.length || descriptor.field?.widget === "variant")
  )
    return <SystemStructuredList {...props} />;
  if (descriptor.widget === "grid")
    return (
      <div
        role="group"
        aria-label={descriptor.label}
        {...stylex.props(s.section, s.wide)}
      >
        <h2 {...stylex.props(s.heading)}>{descriptor.label}</h2>
        <GridField
          descriptor={descriptor}
          value={props.value}
          onChange={props.onChange}
          label={false}
          renderValue={mapValueRenderer(systemValueField, systemGrid)}
        />
      </div>
    );
  if (descriptor.widget === "map")
    return (
      <div
        role="group"
        aria-label={descriptor.label}
        {...stylex.props(s.section, s.wide)}
      >
        <h2 {...stylex.props(s.heading)}>{descriptor.label}</h2>
        <MapField
          descriptor={descriptor}
          value={props.value}
          onChange={props.onChange}
          label={false}
          renderValue={mapValueRenderer(systemValueField, systemGrid)}
        />
      </div>
    );
  if (descriptor.widget === "variant")
    return (
      <div
        role="group"
        aria-label={descriptor.label}
        {...stylex.props(s.section, s.wide)}
      >
        <h2 {...stylex.props(s.heading)}>{descriptor.label}</h2>
        <VariantFields
          descriptor={descriptor}
          value={isRecord(props.value) ? props.value : {}}
          onChange={props.onChange}
          renderFields={systemGrid}
        />
      </div>
    );
  return (
    <div
      {...stylex.props(
        s.onlyField,
        (descriptor.widget === "text" ||
          (descriptor.widget === "list" && !pairedLists.has(descriptor.name)) ||
          descriptor.widget === "object" ||
          descriptor.widget === "image") &&
          s.wide,
      )}
      data-studio-field-assist=""
    >
      <Field
        vocabulary={props.vocabulary}
        literalList={props.literalList}
        suggestions={props.suggestions}
        descriptor={descriptor}
        value={props.value}
        issues={props.issues}
        onChange={props.onChange}
      />
      {props.children}
    </div>
  );
}

/** A map's value drawn as a field of its own. */
const systemValueField: RenderField = (field, value, onChange) => (
  <SystemField descriptor={field} value={value} onChange={onChange} />
);

/** Fields set in the editor's grid, each drawn as a field of its own. */
const systemGrid: RenderFields = (fields, value, onChange) => (
  <div data-studio-system-grid="" {...stylex.props(s.grid)}>
    {fields
      .filter((field) => isFieldVisible(field, value))
      .map((field) => (
        <AtPath key={field.name} segment={field.name}>
          <SystemField
            descriptor={field}
            value={value[field.name]}
            onChange={(raw) => onChange(applyFieldChange(value, field, raw))}
          />
        </AtPath>
      ))}
  </div>
);

/**
 * A list of groups: each item a card that opens to its fields, set in the
 * editor's grid as a group's are; moved, removed or added in place.
 */
function SystemStructuredList(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  issues?: ValidationIssue[] | undefined;
  onChange: (value: unknown) => void;
}): ReactElement {
  const errors = useMemo(
    () =>
      props.issues?.filter(
        (issue) => issue.path[0] === props.descriptor.name,
      ) ?? [],
    [props.issues, props.descriptor.name],
  );
  const ref = useRef<HTMLDivElement>(null);
  const errorId = useId();
  useEffect(() => {
    const node = ref.current;
    if (
      errors.length &&
      node ===
        node?.closest("form")?.querySelector("[data-studio-invalid-field]")
    )
      node?.focus();
  }, [errors]);
  const fields = props.descriptor.fields ?? [];
  const kinds =
    props.descriptor.field?.widget === "variant"
      ? props.descriptor.field
      : undefined;
  return (
    <div
      ref={ref}
      role="group"
      aria-label={props.descriptor.label}
      tabIndex={-1}
      data-studio-invalid-field={
        errors.length ? props.descriptor.name : undefined
      }
      aria-describedby={errors.length ? errorId : undefined}
      {...stylex.props(s.section, s.wide)}
    >
      <h2 {...stylex.props(s.heading)}>{props.descriptor.label}</h2>
      {errors.length > 0 && (
        <div id={errorId}>
          <StudioStatus tone="error">
            {errors
              .map(
                (issue) =>
                  `${issue.path.length > 1 ? `${issue.path.slice(1).join(".")}: ` : ""}${issue.message}`,
              )
              .join(" · ")}
          </StudioStatus>
        </div>
      )}
      <GroupListField
        descriptor={props.descriptor}
        value={props.value}
        onChange={props.onChange}
        noun={listItemNoun(props.descriptor.label)}
        label={false}
        createItem={
          kinds
            ? (): Record<string, unknown> => newVariantItem(kinds)
            : undefined
        }
        renderItemFields={(item, onChange) =>
          kinds ? (
            <VariantFields
              descriptor={kinds}
              value={item}
              onChange={onChange}
              renderFields={systemGrid}
            />
          ) : (
            systemGrid(fields, item, onChange)
          )
        }
      />
    </div>
  );
}

function SystemObjectField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  issues?: ValidationIssue[] | undefined;
  onChange: (value: unknown) => void;
}): ReactElement {
  const { descriptor } = props;
  const translating = useTranslating();
  const value = isRecord(props.value) ? props.value : {};
  const children = descriptor.fields ?? [];
  const issues = useMemo(
    () =>
      props.issues
        ?.filter((issue) => issue.path[0] === descriptor.name)
        .map((issue) => ({ ...issue, path: issue.path.slice(1) })),
    [props.issues, descriptor.name],
  );
  const ownErrors = issues?.filter((issue) => issue.path.length === 0) ?? [];
  const errorId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (
      node?.hasAttribute("data-studio-invalid-field") &&
      node ===
        node.closest("form")?.querySelector("[data-studio-invalid-field]")
    )
      node.focus();
  }, [issues]);
  const extra = Object.fromEntries(
    Object.entries(value).filter(
      ([key]) => !children.some((field) => field.name === key),
    ),
  );
  return (
    <div
      ref={ref}
      role="group"
      aria-label={descriptor.label}
      tabIndex={-1}
      data-studio-invalid-field={ownErrors.length ? descriptor.name : undefined}
      aria-describedby={ownErrors.length ? errorId : undefined}
      {...stylex.props(s.section, s.wide)}
    >
      <h2 {...stylex.props(s.heading)}>{descriptor.label}</h2>
      {ownErrors.length > 0 && (
        <div id={errorId}>
          <StudioStatus tone="error">
            {ownErrors.map((issue) => issue.message).join(" · ")}
          </StudioStatus>
        </div>
      )}
      <div data-studio-system-grid="" {...stylex.props(s.grid)}>
        {children
          .filter((field) => isFieldVisible(field, value))
          .map((field) => (
            <AtPath key={field.name} segment={field.name}>
              <SystemField
                descriptor={
                  descriptor.required === false && props.value === undefined
                    ? { ...field, required: false }
                    : field
                }
                value={value[field.name]}
                issues={issues}
                onChange={(raw) => {
                  const next = applyFieldChange(value, field, raw);
                  // An optional group whose last value is cleared is removed,
                  // as a cleared field is.
                  props.onChange(
                    Object.keys(next).length === 0 &&
                      descriptor.required === false
                      ? ""
                      : next,
                  );
                }}
              />
            </AtPath>
          ))}
      </div>
      {!translating && Object.keys(extra).length > 0 && (
        <SystemReadOnlyValue value={extra} />
      )}
    </div>
  );
}
