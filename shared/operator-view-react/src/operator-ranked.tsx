/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import type {
  RuntimeOperatorLaunchIntent,
  RuntimeStudioOperatorPanelBlock,
  RuntimeStudioOperatorView,
} from "@brains/sdk/internal/service-runtime";
import { OperatorLink } from "./operator-view-links";
import {
  OperatorSegmentedButton,
  OperatorSegmentedGroup,
} from "./operator-segmented";
import { rankedStyles as s } from "./operator-ranked.styles";
import type { OperatorViewQuery } from "./operator-view-host";

type ListBlock = Extract<RuntimeStudioOperatorPanelBlock, { type: "list" }>;
type ListItem = ListBlock["items"][number];

interface ListProps {
  items: readonly ListItem[];
  unit?: string | undefined;
  onOpenEntity: (entityType: string, id: string) => void;
  onLaunch: (launch: RuntimeOperatorLaunchIntent) => void;
}

/** A count with what it counts; a percent sign sits close, words apart. */
function counted(count: number, unit: string | undefined): string {
  if (!unit) return count.toLocaleString("en-GB");
  return unit === "%"
    ? `${count}%`
    : `${count.toLocaleString("en-GB")} ${unit}`;
}

function Title(props: ListProps & { item: ListItem }): ReactElement {
  return props.item.link ? (
    <OperatorLink
      target={props.item.link}
      emphasis="title"
      stretch
      onOpenEntity={props.onOpenEntity}
      onLaunch={props.onLaunch}
    >
      {props.item.title}
    </OperatorLink>
  ) : (
    <>{props.item.title}</>
  );
}

/** Each count as a bar against the largest; a row still opens what it names. */
export function RankedList(props: ListProps): ReactElement {
  const largest = Math.max(0, ...props.items.map((item) => item.count ?? 0));
  return (
    <ol {...stylex.props(s.list)} data-ranked="">
      {props.items.map((item) => (
        <li key={item.id} {...stylex.props(s.row)} data-ranked-row={item.id}>
          <div {...stylex.props(s.line)}>
            <span {...stylex.props(s.title)}>
              <Title {...props} item={item} />
            </span>
            {item.count !== undefined && (
              <span {...stylex.props(s.count)}>
                {counted(item.count, props.unit)}
              </span>
            )}
          </div>
          <div {...stylex.props(s.track)} aria-hidden="true">
            <div
              {...stylex.props(s.bar)}
              data-ranked-bar=""
              style={{
                width: `${largest > 0 ? Math.round(((item.count ?? 0) / largest) * 100) : 0}%`,
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Short labels side by side, each with its count. */
export function ChipList(props: ListProps): ReactElement {
  return (
    <ul {...stylex.props(s.chips)} data-chips="">
      {props.items.map((item) => (
        <li key={item.id} {...stylex.props(s.chip)} data-chip={item.id}>
          <Title {...props} item={item} />
          {item.count !== undefined && (
            <>
              {" "}
              <span {...stylex.props(s.chipCount)}>
                {counted(item.count, props.unit)}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** One choice of the view's query, shown as a switch: a period in a head. */
export function OperatorQuerySwitch(props: {
  control: NonNullable<RuntimeStudioOperatorView["headQuery"]>;
  query: OperatorViewQuery;
  onQueryChange: (query: OperatorViewQuery) => void;
}): ReactElement {
  const { control } = props;
  // The value the view was read with; none is the "all" choice.
  const current = control.value ?? "";
  const all =
    control.allLabel !== undefined
      ? [{ value: "", label: control.allLabel }]
      : [];
  const choices = control.allFirst
    ? [...all, ...control.options]
    : [...control.options, ...all];
  const choose = (value: string): void => {
    const next: Record<string, string | number | undefined> = {
      ...props.query,
      offset: 0,
    };
    // The "all" choice is sent as an empty value: a cleared key would read
    // as the view's default instead.
    next[control.key] = value;
    props.onQueryChange(next);
  };
  return (
    <OperatorSegmentedGroup
      flush
      scroll
      role="group"
      aria-label={control.label}
      data-query-switch={control.key}
    >
      {choices.map((choice) => (
        <OperatorSegmentedButton
          scroll
          key={choice.value}
          aria-pressed={current === choice.value}
          onClick={() => choose(choice.value)}
        >
          {choice.label}
        </OperatorSegmentedButton>
      ))}
    </OperatorSegmentedGroup>
  );
}
