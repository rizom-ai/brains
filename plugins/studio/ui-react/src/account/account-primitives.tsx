/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { typographyStyles } from "../studio-typography.styles";
import type { ReactElement, ReactNode } from "react";
import {
  accountClass as cx,
  accountStyles as s,
} from "../studio-account.styles";

export function AccountButton(props: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  tone?: "primary" | "danger" | undefined;
  disabled?: boolean;
}): ReactElement {
  return (
    <Button
      variant={
        props.tone === "danger"
          ? "danger"
          : props.tone === "primary"
            ? "primary"
            : "outline"
      }
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled}
      xstyle={s.phoneWide}
    >
      {props.children}
    </Button>
  );
}

/** One thing in a list: its name, a line about it, and what you can do. */
export function AccountRow(props: {
  name: string;
  detail?: string | undefined;
  icon?: ReactNode;
  action?: ReactNode;
  /** Beside the name, quieter than the row's action, such as Rename. */
  nameAction?: ReactNode;
  /** Stands in for the name while it is being edited. */
  nameEditor?: ReactNode;
  /** Marks a session row, for the page and its checks to find. */
  session?: boolean | undefined;
  /** Marks a passkey row, for the page and its checks to find. */
  passkey?: boolean | undefined;
}): ReactElement {
  return (
    <div
      className={cx("account-row", s.row)}
      data-account-row=""
      {...(props.session ? { "data-account-session": "" } : {})}
      {...(props.passkey ? { "data-account-passkey": "" } : {})}
    >
      {props.icon ? (
        <span className={cx("", s.rowIcon)} aria-hidden="true">
          {props.icon}
        </span>
      ) : null}
      <span className={cx("", s.rowWhat)}>
        {props.nameEditor ?? (
          <span className={cx("", s.rowName)}>
            <span data-account-row-name="">{props.name}</span>
            {props.nameAction}
          </span>
        )}
        {props.detail ? (
          <small className={cx("", s.rowDetail)}>{props.detail}</small>
        ) : null}
      </span>
      {props.action}
    </div>
  );
}

export function AccountRows(props: { children: ReactNode }): ReactElement {
  return <div className={cx("account-rows", s.rows)}>{props.children}</div>;
}

/** One of the page's sections: what the index jumps to. */
export function AccountSection(props: {
  id: string;
  title: string;
  intro?: string | undefined;
  children: ReactNode;
}): ReactElement {
  return (
    <section
      id={props.id}
      className={cx("account-section", s.section)}
      data-account-section=""
      aria-labelledby={`${props.id}-title`}
    >
      <h2
        id={`${props.id}-title`}
        tabIndex={-1}
        className={cx(
          "account-section-title",
          s.sectionTitle,
          typographyStyles.secondaryDisplay,
        )}
      >
        {props.title}
      </h2>
      {props.intro ? <p className={cx("", s.intro)}>{props.intro}</p> : null}
      {props.children}
    </section>
  );
}

/** A part of a section under its own small heading. */
export function AccountDetailSection(props: {
  title: string;
  description?: string;
  /** Cards and forms spaced apart; rows and notes flow as text does. */
  stacked?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <div className={cx("account-subsection", s.subsection)}>
      <div className="account-section-label">
        <h3 className={cx("", s.subTitle, typographyStyles.section)}>
          {props.title}
        </h3>
        {props.description ? (
          <p className={cx("", s.intro)}>{props.description}</p>
        ) : null}
      </div>
      {props.stacked ? (
        <div className={cx("people-stack", s.stack)}>{props.children}</div>
      ) : (
        <div>{props.children}</div>
      )}
    </div>
  );
}

export function AccountNote(props: { children: ReactNode }): ReactElement {
  return <p className={cx("account-note", s.note)}>{props.children}</p>;
}
