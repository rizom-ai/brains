/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@brains/app-ui-react";
import { OperatorMetadata } from "./operator-metadata";
import { recordStyles as s } from "./operator-record.styles";

export function OperatorRecordDescription(props: {
  text: string;
  density: "compact" | "comfortable";
  clamp?: boolean | undefined;
  activity?: boolean | undefined;
  narrow?: boolean | undefined;
  children?: ReactNode;
}): ReactElement {
  return (
    <>
      <p
        {...stylex.props(
          s.description,
          props.density === "compact" && s.compactDescription,
          props.activity && s.activityDescription,
          props.narrow && s.narrowDescription,
          props.clamp && s.clamped,
        )}
      >
        {props.text}
      </p>
      {props.children}
    </>
  );
}

export function OperatorRecordCopy(props: {
  title: ReactNode;
  /** A line above the title, such as the source an attention row came from. */
  lead?: ReactNode;
  description?: ReactNode;
  metadata: readonly string[];
  density: "compact" | "comfortable";
  presentation?:
    "standard" | "editorial" | "attention" | "activity" | "log" | undefined;
  primary?: boolean | undefined;
  narrow?: boolean | undefined;
  clamp?: boolean | undefined;
  children?: ReactNode;
}): ReactElement {
  const compact = props.density === "compact";
  return (
    <div {...stylex.props(s.copy, props.narrow && s.narrowCopy)}>
      {props.lead}
      <strong
        {...stylex.props(
          s.title,
          compact && !props.presentation && s.compactTitle,
          props.presentation === "editorial" && s.editorial,
          props.narrow && props.presentation === "editorial" && s.narrowTitle,
          props.presentation === "attention" && s.attention,
          props.presentation === "attention" &&
            props.primary &&
            s.primaryAttention,
          props.presentation === "activity" && s.activity,
          props.clamp && s.clamped,
        )}
      >
        {props.title}
      </strong>
      {typeof props.description === "string" ? (
        <OperatorRecordDescription
          text={props.description}
          density={compact && !props.presentation ? "compact" : "comfortable"}
          activity={props.presentation === "activity"}
          narrow={props.narrow}
          clamp={props.clamp}
        />
      ) : (
        props.description
      )}
      {props.metadata.length > 0 && (
        <small
          {...stylex.props(
            s.metadata,
            compact && s.compactMetadata,
            props.narrow && s.narrowMetadata,
          )}
        >
          <OperatorMetadata
            values={props.metadata}
            stackDates={props.presentation === "activity"}
          />
        </small>
      )}
      {props.children}
    </div>
  );
}

type LinkProps = {
  children: ReactNode;
  stretch?: boolean | undefined;
  emphasis?: "normal" | "title" | "quiet" | "action" | undefined;
} & (
  | { href: string; external: boolean; onClick?: never }
  | { onClick: () => void; href?: never; external?: never }
);
export function OperatorTextLink(props: LinkProps): ReactElement {
  const compiled = stylex.props(
    props.emphasis !== "action" && s.link,
    props.stretch && s.stretchedLink,
    props.emphasis === "title" && s.titleLink,
    props.emphasis === "quiet" && s.quietLink,
    (props.emphasis === undefined || props.emphasis === "normal") &&
      !props.stretch &&
      s.rowAction,
  );
  const className = `declarative-inline-link operator-inline-link ${compiled.className ?? ""}`;
  const link =
    props.href !== undefined ? (
      <a
        {...compiled}
        className={className}
        href={props.href}
        data-row-link={props.stretch ? "" : undefined}
        {...(props.external ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        {props.children}
      </a>
    ) : (
      <button
        {...compiled}
        className={className}
        type="button"
        onClick={props.onClick}
        data-row-link={props.stretch ? "" : undefined}
      >
        {props.children}
      </button>
    );
  return props.emphasis === "action" ? (
    <Button asChild variant="outline">
      {link}
    </Button>
  ) : (
    link
  );
}
