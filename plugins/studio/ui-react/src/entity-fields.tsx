/** @jsxImportSource react */
import { datetimeLocalValue, errorMessage, optionLabel } from "./ui-utils";
import * as stylex from "@stylexjs/stylex";
import { fieldStyles as f } from "./studio-fields.styles";
import { groupingValueLabel } from "./grouping-value";
import type { GroupingValueRules } from "../../src/grouping-definitions-contract";
import { GroupingMembershipField } from "./grouping-membership-field";
import { useStudioNotice } from "./studio-notices";
import { StudioStatus } from "./studio-status";
import { SystemReadOnlyValue } from "./read-only-value";
import { BrainMembersField, PeopleNames } from "./people-fields";
import { ProvenanceFact } from "./provenance-field";
import {
  Button,
  ConfirmDialog,
  Input,
  NativeSelect,
  Switch,
  Textarea,
  useAction,
} from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";
import type { FieldDescriptor, ValidationIssue } from "./api";
import { uploadImage } from "./mutations";
import { useImageWriting } from "./writing-images";
import { invalidateAfterUpload } from "./queries";
import { useStudioApi } from "./studio-api-context";
import { StudioImageDetails } from "./studio-image-details";
import type { FieldAssist, FieldAssistVariant } from "./field-assist-machine";
import { useFieldIssueOrigin } from "./field-issue-source";
import {
  GroupField,
  GridField,
  GroupListField,
  TextListField,
  MapField,
  mapValueRenderer,
  newVariantItem,
  stackedFields,
  stackedItemFields,
  VariantFields,
  type RenderField,
} from "./nested-fields";
import { isRecord } from "@brains/utils/is-record";
import { TranslationText, useTranslationPlace } from "./translation-mode";

/** Host presentation only: never changes adapter body support or permissions. */
/**
 * Whether a type's schema models a publication lifecycle. Rows only wear a
 * draft/published chip when the distinction exists — system types like
 * prompts otherwise all read "draft".
 */
export function typeHasPublicationField(fields: FieldDescriptor[]): boolean {
  return fields.some(
    (field) =>
      field.name === "published" ||
      (field.name === "status" && field.options?.includes("published")),
  );
}

export function isFieldVisible(
  field: FieldDescriptor,
  values: Record<string, unknown>,
): boolean {
  if (!field.condition) return true;
  const expected = field.condition.value;
  const actual = values[field.condition.field];
  return Array.isArray(expected)
    ? expected.some((value) => value === actual)
    : expected === actual;
}

export function visibleFieldValues(
  fields: FieldDescriptor[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  const hiddenFields = new Set(
    fields
      .filter((field) => !isFieldVisible(field, values))
      .map((field) => field.name),
  );
  return Object.fromEntries(
    Object.entries(values).filter(([name]) => !hiddenFields.has(name)),
  );
}

/** An upload that failed, kept to try again. */
interface FailedUpload {
  file: File;
  why: string;
}

/**
 * Image-reference widget: uploads go to the configured Studio upload API, which promotes the
 * bytes into an `image` entity through the owning plugin's pipeline; the
 * field stores the resulting entity id.
 */
function ImageField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: string) => void;
}): ReactElement {
  const { descriptor, value, onChange } = props;
  const queryClient = useQueryClient();
  const api = useStudioApi();
  const writing = useImageWriting();
  const say = useStudioNotice();
  const { state, running, run, forget } = useAction<string, FailedUpload>();
  const current = typeof value === "string" && value.length > 0 ? value : null;
  const fileRef = useRef<HTMLInputElement>(null);
  const details = useRef<HTMLDivElement>(null);
  /** What waits for an answer: the image's own words are not saved yet. */
  const [asked, setAsked] = useState<"change" | "remove" | null>(null);
  const replace = (how: "change" | "remove"): void => {
    setAsked(null);
    if (how === "change") {
      fileRef.current?.click();
      return;
    }
    onChange("");
    forget();
  };
  const ask = (how: "change" | "remove"): void => {
    if (details.current?.querySelector("[data-unsaved]")) setAsked(how);
    else replace(how);
  };
  // The entry goes on being written while an image uploads: what it holds by
  // then is what the image is added to.
  const change = useRef(onChange);
  useLayoutEffect(() => {
    change.current = onChange;
  }, [onChange]);
  const startUpload = (file: File): void => {
    void run(
      async (action) => {
        const uploaded = await uploadImage(api, file, writing).catch(
          (cause: unknown) => ({ why: errorMessage(cause) }),
        );
        if ("why" in uploaded) {
          const { why } = uploaded;
          if (!action.current())
            say({ message: `${file.name} could not be uploaded: ${why}` });
          return { failed: { file, why } };
        }
        void invalidateAfterUpload(queryClient);
        if (!action.current()) {
          say({
            message: `${file.name} was not added to ${descriptor.label}: that was closed before it was uploaded. It is among your images.`,
          });
          return undefined;
        }
        change.current(uploaded.entityId);
        return {
          done: `Uploaded ${file.name}. It stays once the entry is saved.`,
        };
      },
      {
        failed: (cause) => ({ file, why: errorMessage(cause) }),
        saying: `Uploading ${file.name}… Wait for the upload before saving this reference.`,
      },
    );
  };

  // One input serves the empty field's drop area and a chosen image's Change.
  const fileInput = (
    <input
      ref={fileRef}
      {...stylex.props(f.file)}
      // With an image chosen, Change opens it: the input takes no tab stop.
      tabIndex={current ? -1 : undefined}
      // Outside the drop area's label, it is named for what Change does.
      aria-label={
        current ? `Change ${descriptor.label.toLowerCase()}` : undefined
      }
      type="file"
      accept="image/png,image/jpeg,image/gif,image/webp"
      disabled={running}
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) startUpload(file);
      }}
    />
  );
  return (
    <div {...stylex.props(f.field)} data-studio-field="image">
      <span {...stylex.props(f.label)}>{descriptor.label}</span>
      {current ? (
        <>
          {/* Another image is about to take its place: nothing is written here
           * that would go with it. */}
          <div ref={details} inert={running}>
            <StudioImageDetails imageId={current} tucked />
          </div>
          <p {...stylex.props(f.imageRef)}>
            <Button
              type="button"
              variant="link"
              size="xs"
              xstyle={f.clear}
              disabled={running}
              onClick={() => ask("change")}
            >
              Change
            </Button>
            {fileInput}
            <Button
              type="button"
              variant="link"
              size="xs"
              xstyle={f.clear}
              disabled={running}
              onClick={() => ask("remove")}
            >
              Remove
            </Button>
          </p>
          {asked && (
            <ConfirmDialog
              mark="↩"
              title="Discard unsaved changes?"
              titleId="discard-image-details-title"
              cancelLabel="Keep editing"
              confirmLabel="Discard and continue"
              confirmVariant="danger"
              onCancel={() => setAsked(null)}
              onConfirm={() => replace(asked)}
            >
              <p>
                The title or alt text you wrote for this image is not saved, and
                goes with it.
              </p>
            </ConfirmDialog>
          )}
        </>
      ) : (
        <label {...stylex.props(f.upload)}>
          <span {...stylex.props(f.glyph)} aria-hidden="true">
            ↑
          </span>
          <strong {...stylex.props(f.uploadTitle)}>Choose an image</strong>
          <small {...stylex.props(f.uploadNote)}>
            PNG, JPEG, GIF or WebP. Keep files below 10 MiB.
          </small>
          {fileInput}
        </label>
      )}
      <div role="status" aria-live="polite">
        {state.kind === "running" && typeof state.said === "string" && (
          <StudioStatus>{state.said}</StudioStatus>
        )}
        {state.kind === "done" && (
          <StudioStatus tone="good">{state.said}</StudioStatus>
        )}
      </div>
      {state.kind === "failed" && (
        <StudioStatus tone="error">
          <span>
            {state.said.file.name}: {state.said.why} Your previous image
            reference is unchanged.
            <br />
            Choose another file, or retry. If the previous upload reached the
            server, retrying may create another image.
            <br />
            <Button
              type="button"
              variant="outline"
              onClick={() => startUpload(state.said.file)}
            >
              Retry upload
            </Button>
            <Button type="button" variant="ghost" onClick={forget}>
              Dismiss upload error
            </Button>
          </span>
        </StudioStatus>
      )}
    </div>
  );
}

/**
 * One of what a list holds, named from its label: "Topics" adds "a topic",
 * "Categories" "a category". A label that does not read as a plural
 * ("Series") adds "an entry in series".
 */
export function listItemNoun(label: string): string {
  const plural = label.trim().toLowerCase();
  const one = /series$/u.test(plural)
    ? ""
    : /[^aeiou]ies$/u.test(plural)
      ? `${plural.slice(0, -3)}y`
      : /(ss|x|z|ch|sh)es$/u.test(plural)
        ? plural.slice(0, -2)
        : /[^s]s$/u.test(plural)
          ? plural.slice(0, -1)
          : "";
  if (!one) return `an entry in ${plural}`;
  return `${/^[aeiou]/u.test(one) ? "an" : "a"} ${one}`;
}

function StringListField(props: {
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: string[]) => void;
  literalList?: boolean | undefined;
  suggestions?: readonly string[] | undefined;
}): ReactElement {
  const [pending, setPending] = useState("");
  const helpId = useId();
  const listId = useId();
  const literal = props.literalList === true;
  // Offer values that already exist, so exact matching does not fragment.
  const suggestions = (props.suggestions ?? []).filter(
    (value) => !(Array.isArray(props.value) ? props.value : []).includes(value),
  );
  const values = Array.isArray(props.value)
    ? props.value.filter((item): item is string => typeof item === "string")
    : [];
  // The + says what it does; the field says what is typed into it.
  const noun = listItemNoun(props.descriptor.label);
  const adding = literal ? "Add value" : `Add ${noun}`;
  const typing = literal
    ? `Add ${props.descriptor.label.toLowerCase()} value`
    : `New ${noun.replace(/^an? /u, "")}`;
  const add = (): void => {
    const next = literal ? pending : pending.trim();
    if (next && !values.includes(next)) props.onChange([...values, next]);
    setPending("");
  };

  return (
    <div {...stylex.props(f.field)} data-studio-field="tags">
      <span {...stylex.props(f.label)}>{props.descriptor.label}</span>
      <div {...stylex.props(f.tags)}>
        {values.map((value) => (
          <span {...stylex.props(f.tag)} key={value}>
            {literal ? groupingValueLabel(value) : value}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              xstyle={f.tagButton}
              aria-label={`Remove ${literal ? groupingValueLabel(value) : value}`}
              onClick={() =>
                props.onChange(values.filter((item) => item !== value))
              }
            >
              ×
            </Button>
          </span>
        ))}
        <span {...stylex.props(f.tag, f.tagAdd)}>
          <Input
            xstyle={[f.tagInput, literal && f.literalInput]}
            size={adding.length + 1}
            type="text"
            value={pending}
            list={suggestions.length > 0 ? listId : undefined}
            aria-label={typing}
            aria-describedby={literal ? helpId : undefined}
            placeholder={adding}
            data-studio-list-add=""
            onChange={(event) => setPending(event.currentTarget.value)}
            onKeyDown={(event) => {
              // A composing IME sends Enter to accept a candidate, never to
              // submit. This is true of ordinary tags as much as literal values.
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Enter" || (!literal && event.key === ",")) {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            xstyle={f.tagButton}
            aria-label={adding}
            onClick={add}
          >
            +
          </Button>
        </span>
        {suggestions.length > 0 && (
          <datalist id={listId}>
            {suggestions.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        )}
      </div>
      {literal && (
        <span id={helpId} {...stylex.props(f.listHelp)}>
          Enter or + adds one value. Commas and spaces are literal.
          {(pending !== pending.trim() ||
            values.some((value) => value !== value.trim())) && (
            <strong>
              {" "}
              Surrounding whitespace is preserved and creates a different group.
            </strong>
          )}
        </span>
      )}
    </div>
  );
}

export function fieldAssistVariant(
  descriptor: FieldDescriptor,
): FieldAssistVariant | null {
  if (descriptor.widget === "text") return "summarize";
  if (descriptor.widget === "list" && descriptor.field?.widget === "string") {
    return "tag-suggest";
  }
  return null;
}

export function applyFieldAssistSuggestion(
  draft: Record<string, unknown>,
  field: string,
  suggestion: string | string[],
): Record<string, unknown> {
  return { ...draft, [field]: suggestion };
}

export function FieldAssistControls(props: {
  descriptor: FieldDescriptor;
  /** What was asked for this field. */
  state: FieldAssist;
  onRun: (variant: FieldAssistVariant) => void;
  onApply: () => void;
  onDiscard: () => void;
}): ReactElement | null {
  const { descriptor, state, onRun, onApply, onDiscard } = props;
  const variant = fieldAssistVariant(descriptor);
  if (!variant) return null;

  if (state.kind === "suggested") {
    return (
      <div {...stylex.props(f.suggestion)}>
        {Array.isArray(state.suggestion) ? (
          <span {...stylex.props(f.suggestionTags)}>
            {state.suggestion.map((tag) => (
              <code {...stylex.props(f.suggestionToken)} key={tag}>
                {tag}
              </code>
            ))}
          </span>
        ) : (
          <span {...stylex.props(f.suggestionCopy)}>{state.suggestion}</span>
        )}
        <Button type="button" size="xs" onClick={onApply}>
          Apply
        </Button>
        <Button type="button" variant="ghost" size="xs" onClick={onDiscard}>
          Discard
        </Button>
      </div>
    );
  }

  return (
    <div {...stylex.props(f.assist)}>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={state.kind === "loading"}
        onClick={() => onRun(variant)}
      >
        {state.kind === "loading"
          ? "Thinking…"
          : variant === "summarize"
            ? "Write one for me"
            : `Suggest ${descriptor.label.toLowerCase()}`}
      </Button>
      {state.kind === "error" && (
        <StudioStatus inline tone="error">
          {state.message}
        </StudioStatus>
      )}
    </div>
  );
}

interface FieldProps {
  readOnly?: boolean | undefined;
  vocabulary?: GroupingValueRules | undefined;
  literalList?: boolean | undefined;
  suggestions?: readonly string[] | undefined;
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  issues?: ValidationIssue[] | undefined;
}

/**
 * One field of an entry. While a translation is written, a text shows its
 * original over its translation, and a field with nothing to translate is
 * left out.
 */
export function Field(props: FieldProps): ReactElement | null {
  const place = useTranslationPlace(props.descriptor, props.value);
  if (place?.kind === "none") return null;
  if (place?.kind === "text")
    return (
      <TranslationText
        descriptor={props.descriptor}
        original={typeof props.value === "string" ? props.value : undefined}
        path={place.path}
        readOnly={props.readOnly}
      />
    );
  return <EditableField {...props} />;
}

function EditableField(props: FieldProps): ReactElement {
  const errorId = useId();
  const issueOrigin = useFieldIssueOrigin();
  const group = useRef<HTMLDivElement>(null);
  const issues =
    props.issues?.filter((issue) => issue.path[0] === props.descriptor.name) ??
    [];
  useEffect(() => {
    const node = group.current;
    if (
      !node?.hasAttribute("data-studio-invalid-field") ||
      node !==
        node.closest("form")?.querySelector("[data-studio-invalid-field]")
    )
      return;
    const control = node.querySelector<HTMLElement>(
      'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [role="switch"]:not([disabled])',
    );
    // The control names its error among what describes it (a hint may too).
    (control?.getAttribute("aria-describedby")?.split(" ").includes(errorId)
      ? control
      : node
    ).focus();
  }, [props.issues, errorId]);
  return (
    <div
      ref={group}
      role="group"
      aria-label={props.descriptor.label}
      tabIndex={-1}
      aria-describedby={issues.length ? errorId : undefined}
      data-studio-invalid-field={
        issues.length ? props.descriptor.name : undefined
      }
    >
      <FieldControl
        readOnly={props.readOnly}
        vocabulary={props.vocabulary}
        literalList={props.literalList}
        suggestions={props.suggestions}
        descriptor={props.descriptor}
        value={props.value}
        onChange={props.onChange}
        errorId={issues.length ? errorId : undefined}
      />
      {issues.length > 0 && (
        <div id={errorId}>
          <StudioStatus tone="error">
            {issueOrigin === "save" && "Last save: "}
            {issues
              .map(
                (issue) =>
                  `${issue.path.length > 1 ? `${issue.path.slice(1).join(".")}: ` : ""}${issue.message}`,
              )
              .join(" · ")}
          </StudioStatus>
        </div>
      )}
    </div>
  );
}

/**
 * What a field is called, and what it does, in words a writer uses: the
 * publication switch is whether the entry is on the site, the slug is its
 * web address, a summary is what lists and shares show.
 */
export function plainFieldWords(
  descriptor: FieldDescriptor,
  value: unknown,
): { label: string; hint?: string } {
  if (descriptor.name === "published" && descriptor.widget === "boolean")
    return {
      label: "On the site",
      hint:
        value === true
          ? "Published: anyone can read it on the site."
          : "Draft: only you and your team see it.",
    };
  if (descriptor.name === "slug")
    return {
      label: "Web address",
      hint: "The last part of its address on the site. Changing it changes the address once it is published.",
    };
  if (
    descriptor.widget === "text" &&
    ["excerpt", "summary", "description"].includes(descriptor.name)
  )
    return {
      label: descriptor.label,
      hint: "One or two lines that show in lists and when shared.",
    };
  return {
    label: descriptor.label,
    ...(descriptor.description !== undefined && {
      hint: descriptor.description,
    }),
  };
}

function FieldControl(props: {
  readOnly?: boolean | undefined;
  vocabulary?: GroupingValueRules | undefined;
  literalList?: boolean | undefined;
  suggestions?: readonly string[] | undefined;
  descriptor: FieldDescriptor;
  value: unknown;
  onChange: (raw: unknown) => void;
  errorId: string | undefined;
}): ReactElement {
  const { descriptor, value, onChange, errorId } = props;
  const words = plainFieldWords(descriptor, value);
  const hintId = useId();
  const describedBy =
    [errorId, words.hint ? hintId : undefined].filter(Boolean).join(" ") ||
    undefined;
  const hint = words.hint ? (
    <span id={hintId} {...stylex.props(f.listHelp)}>
      {words.hint}
    </span>
  ) : null;
  const validation = {
    "aria-invalid": errorId ? true : undefined,
    "aria-describedby": describedBy,
  };
  const required = descriptor.required !== false;
  const text =
    typeof value === "string" || typeof value === "number" ? String(value) : "";
  const label = (
    <span {...stylex.props(f.label)}>
      {words.label}
      {required ? <em {...stylex.props(f.required)}>required</em> : null}
    </span>
  );

  if (descriptor.widget === "image") {
    return (
      <ImageField descriptor={descriptor} value={value} onChange={onChange} />
    );
  }

  if (descriptor.widget === "boolean") {
    return (
      <div {...stylex.props(f.field)} data-studio-field="boolean">
        <label {...stylex.props(f.inline)}>
          <span {...stylex.props(f.label, f.inlineLabel)}>{words.label}</span>
          <Switch
            {...validation}
            checked={value === true}
            onCheckedChange={(checked) => onChange(checked)}
          />
        </label>
        {hint}
      </div>
    );
  }

  if (descriptor.widget === "select") {
    return (
      <label {...stylex.props(f.field)} data-studio-field="select">
        {label}
        <NativeSelect
          {...validation}
          xstyle={f.control}
          value={text}
          required={required}
          onChange={(event) => onChange(event.currentTarget.value)}
        >
          <option value="">—</option>
          {(descriptor.options ?? []).map((option) => (
            <option key={option} value={option}>
              {descriptor.optionLabels?.[option] ?? optionLabel(option)}
            </option>
          ))}
        </NativeSelect>
        {hint}
      </label>
    );
  }

  if (descriptor.widget === "text") {
    return (
      <>
        <label {...stylex.props(f.field)} data-studio-field="text">
          {label}
          <Textarea
            {...validation}
            xstyle={f.control}
            value={text}
            required={required}
            rows={4}
            onChange={(event) => onChange(event.currentTarget.value)}
          />
        </label>
        {hint}
      </>
    );
  }

  if (descriptor.widget === "list" && descriptor.field?.widget === "text")
    return (
      <TextListField
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        noun={listItemNoun(descriptor.label)}
      />
    );

  if (descriptor.widget === "list" && descriptor.field?.widget === "string") {
    if (props.vocabulary)
      return (
        <GroupingMembershipField
          label={descriptor.label}
          definition={props.vocabulary}
          value={value}
          onChange={onChange}
          errorId={errorId}
          readOnly={props.readOnly}
          suggestions={props.suggestions}
        />
      );
    return (
      <StringListField
        literalList={props.literalList}
        suggestions={props.suggestions}
        descriptor={descriptor}
        value={value}
        onChange={onChange}
      />
    );
  }

  if (descriptor.widget === "provenance") {
    return (
      <ProvenanceFact
        name={descriptor.name}
        label={descriptor.label}
        value={value}
      />
    );
  }

  if (descriptor.widget === "people") {
    return <PeopleNames label={descriptor.label} value={value} />;
  }

  if (descriptor.widget === "members") {
    return (
      <BrainMembersField
        label={descriptor.label}
        value={value}
        onChange={onChange}
        readOnly={props.readOnly}
      />
    );
  }

  // A group or a list of groups whose fields Studio knows is edited in
  // place, each nested field drawn as any field is.
  const renderField: RenderField = (nested, nestedValue, nestedChange) => (
    <Field
      readOnly={props.readOnly}
      descriptor={nested}
      value={nestedValue}
      onChange={nestedChange}
    />
  );
  if (!props.readOnly && descriptor.widget === "map") {
    return (
      <MapField
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        renderValue={mapValueRenderer(renderField, stackedFields(renderField))}
      />
    );
  }
  if (!props.readOnly && descriptor.widget === "grid") {
    return (
      <GridField
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        renderValue={mapValueRenderer(renderField, stackedFields(renderField))}
      />
    );
  }
  if (!props.readOnly && descriptor.widget === "variant") {
    const current = isRecord(value) ? value : {};
    return (
      <div {...stylex.props(f.field)} data-studio-field="variant">
        <span {...stylex.props(f.label)}>{descriptor.label}</span>
        <VariantFields
          descriptor={descriptor}
          value={current}
          onChange={onChange}
          renderFields={stackedFields(renderField)}
        />
      </div>
    );
  }
  if (
    !props.readOnly &&
    descriptor.widget === "list" &&
    descriptor.field?.widget === "variant"
  ) {
    const kinds = descriptor.field;
    return (
      <GroupListField
        descriptor={descriptor}
        value={value}
        onChange={onChange}
        noun={listItemNoun(descriptor.label)}
        createItem={() => newVariantItem(kinds)}
        renderItemFields={(item, change) => (
          <VariantFields
            descriptor={kinds}
            value={item}
            onChange={change}
            renderFields={stackedFields(renderField)}
          />
        )}
      />
    );
  }
  if (!props.readOnly && descriptor.fields?.length) {
    if (descriptor.widget === "object")
      return (
        <GroupField
          descriptor={descriptor}
          value={value}
          onChange={onChange}
          renderField={renderField}
        />
      );
    if (descriptor.widget === "list")
      return (
        <GroupListField
          descriptor={descriptor}
          value={value}
          onChange={onChange}
          renderItemFields={stackedItemFields(descriptor.fields, renderField)}
          noun={listItemNoun(descriptor.label)}
        />
      );
  }

  if (
    descriptor.widget === "list" ||
    descriptor.widget === "object" ||
    descriptor.widget === "map" ||
    descriptor.widget === "grid" ||
    descriptor.widget === "variant"
  ) {
    // Structure Studio cannot edit, or may not here, stays read-only; the
    // value round-trips untouched because saves only send changed draft
    // keys. It reads as content, never as JSON.
    return (
      <div {...stylex.props(f.field)} data-studio-field="structured">
        <span {...stylex.props(f.label)}>
          {descriptor.label}
          <em {...stylex.props(f.kind)}>read-only</em>
        </span>
        <SystemReadOnlyValue value={value} fields={descriptor.fields} />
      </div>
    );
  }

  return (
    <>
      <label {...stylex.props(f.field)} data-studio-field={descriptor.widget}>
        {label}
        <Input
          {...validation}
          xstyle={[
            f.control,
            (descriptor.widget === "datetime" ||
              descriptor.widget === "date") &&
              f.date,
          ]}
          type={
            descriptor.widget === "number"
              ? "number"
              : descriptor.widget === "datetime"
                ? "datetime-local"
                : descriptor.widget === "date"
                  ? "date"
                  : "text"
          }
          value={
            descriptor.widget === "datetime" ? datetimeLocalValue(text) : text
          }
          required={required}
          onChange={(event) => {
            const next = event.currentTarget.value;
            // A cleared optional date is no date, not an empty string.
            if (descriptor.widget === "date" && next === "") {
              onChange(undefined);
              return;
            }
            onChange(
              descriptor.widget === "datetime" && next
                ? new Date(next).toISOString()
                : next,
            );
          }}
        />
      </label>
      {hint}
    </>
  );
}
