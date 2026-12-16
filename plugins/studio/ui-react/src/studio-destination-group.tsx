/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { groupStyles as s } from "./studio-destination-group.styles";

/** A disclosure, never a navigation. Native groups keep just one list open
 * without replacing the trigger, so focus and Back stay with the picker. */
export function DestinationGroup(props: {
  name: string;
  label: string;
  current: boolean;
  attention: number;
  hint?: string | undefined;
  phone?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <details
      name={props.name}
      open={props.current}
      data-destination-group={props.label}
    >
      <summary
        {...stylex.props(
          s.trigger,
          props.phone && s.touch,
          props.current && s.current,
        )}
      >
        <span {...stylex.props(s.copy)}>
          {props.label}
          {props.hint && (
            <span {...stylex.props(s.hint)} aria-hidden="true">
              {props.hint}
            </span>
          )}
        </span>
        {props.attention > 0 && (
          <span
            {...stylex.props(s.attention)}
            aria-label={`${props.attention} ${props.attention === 1 ? "needs" : "need"} you`}
          >
            {props.attention}
          </span>
        )}
        <svg
          {...stylex.props(s.arrow)}
          width="14"
          height="14"
          viewBox="0 0 16 16"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="m6 4 4 4-4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      <div {...stylex.props(s.items)}>{props.children}</div>
    </details>
  );
}
