/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import { isRecord } from "@brains/utils/is-record";
import { formatLabel } from "@brains/utils/string-utils";
import type { FieldDescriptor } from "./api";
import { GroupingValue } from "./grouping-value-display";
import type { GroupingValueRules } from "../../src/grouping-definitions-contract";
import { systemFieldStyles as s } from "./studio-system-fields.styles";
import { formatDay } from "./ui-utils";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MOMENT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/** A stored scalar in words: a day or a moment as a reader writes it, a
 * choice as words rather than its stored token, anything else as stored. */
function scalarWords(value: unknown, field?: FieldDescriptor): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value !== "string") return String(value);
  const named = field?.optionLabels?.[value];
  if (named !== undefined) return named;
  if (field?.widget === "select" || field?.options?.includes(value))
    return formatLabel(value);
  if (DAY.test(value)) return formatDay(`${value}T12:00:00`) || value;
  if (MOMENT.test(value)) {
    const at = new Date(value);
    if (Number.isNaN(at.getTime())) return value;
    return `${formatDay(value)}, ${at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
  }
  return value;
}

/** A stored value as a reader takes it in: lists, labelled rows, links, words. */
export function SystemReadOnlyValue({
  value,
  field,
  fields,
  literalStrings,
  vocabulary,
}: {
  /** What the value is, when known: a choice reads as words. */
  field?: FieldDescriptor | undefined;
  vocabulary?: GroupingValueRules | undefined;
  literalStrings?: boolean | undefined;
  value: unknown;
  fields?: FieldDescriptor[] | undefined;
}): ReactElement {
  if (literalStrings && typeof value === "string")
    return <GroupingValue value={value} vocabulary={vocabulary} />;
  if (value === undefined || value === null || value === "")
    return <span>Not set</span>;
  if (Array.isArray(value))
    return value.length ? (
      <ul {...stylex.props(s.list)}>
        {value.map((item, index) => (
          <li key={index}>
            <SystemReadOnlyValue
              value={item}
              field={field}
              fields={fields}
              literalStrings={literalStrings}
              vocabulary={vocabulary}
            />
          </li>
        ))}
      </ul>
    ) : (
      <span>None</span>
    );
  if (isRecord(value))
    return (
      <dl {...stylex.props(s.profile)}>
        {Object.entries(value).map(([key, item]) => (
          <div key={key} {...stylex.props(s.row)}>
            <dt {...stylex.props(s.term)}>
              {fields === undefined
                ? key
                : (fields.find((candidate) => candidate.name === key)?.label ??
                  formatLabel(key))}
            </dt>
            <dd {...stylex.props(s.value)}>
              <SystemReadOnlyValue
                value={item}
                field={fields?.find((candidate) => candidate.name === key)}
                fields={
                  fields?.find((candidate) => candidate.name === key)?.fields
                }
              />
            </dd>
          </div>
        ))}
      </dl>
    );
  if (typeof value === "string" && /^https?:\/\//.test(value))
    return (
      <a href={value} {...stylex.props(s.link)}>
        {value}
      </a>
    );
  return <span>{scalarWords(value, field)}</span>;
}
