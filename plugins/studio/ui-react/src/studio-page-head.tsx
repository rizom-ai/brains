/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { VisuallyHidden } from "radix-ui";
import { toneText } from "@brains/app-ui-react";
import { headStyles as s } from "./studio-page-head.styles";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import type {
  RuntimeOperatorActionControl,
  RuntimeStudioOperatorView,
  RuntimeStudioOperatorViewFact,
  RuntimeStudioOperatorViewStatus,
} from "@brains/sdk/internal/service-runtime";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import { useState, type ReactElement, type ReactNode } from "react";
import { usePublishPhoneBar, type PhoneBarContent } from "./phone-bar";
import type { StudioWorkspaceInfo } from "./api";
import {
  editorClassName as editorClass,
  editorStyles,
} from "./studio-editor.styles";

type StudioHeadTotal = Extract<
  RuntimeStudioOperatorView["blocks"][number],
  { readonly type: "stats" }
>["items"][number];

export type StudioAccessRequirement =
  | { readonly kind: "session"; readonly label: "Signed in" }
  | {
      readonly kind: "permission";
      readonly label: "Trusted" | "Admin only";
    };

export interface StudioPageHeadModel {
  readonly kicker?: string | undefined;
  readonly access: StudioAccessRequirement;
  readonly title: string;
  readonly metadata?: readonly string[] | undefined;
  readonly description?: string | undefined;
  readonly status?: RuntimeStudioOperatorViewStatus | undefined;
  readonly facts?: readonly RuntimeStudioOperatorViewFact[] | undefined;
  readonly totals: readonly StudioHeadTotal[];
  readonly primaryAction?: RuntimeOperatorActionControl | undefined;
}

export function studioAccessRequirement(
  permission: UserPermissionLevel,
): StudioAccessRequirement {
  switch (permission) {
    case "public":
      return { kind: "session", label: "Signed in" };
    case "trusted":
      return { kind: "permission", label: "Trusted" };
    case "admin":
      return { kind: "permission", label: "Admin only" };
  }
}

export function StudioPageHead(props: {
  readonly model: StudioPageHeadModel;
  readonly action?: ReactNode;
  /** A choice beside the title, such as a period, before any action. */
  readonly control?: ReactNode;
  /** Edits the title in place of the heading's text, as a document does. */
  readonly titleEditor?: ReactNode;
  readonly titleInBody?: boolean;
  readonly documentAudience?: string | undefined;
  readonly navigation?: ReactNode;
  /** Where the page sits under; on a phone, the top bar's way back. */
  readonly back?: { readonly label: string; readonly onBack: () => void };
  /** An item of the page is open: on a phone it has the screen, and the bar
   * leads back to the page without offering the page's action. */
  readonly itemOpen?: boolean | undefined;
  /** What the phone's top bar offers for the open item. */
  readonly itemAction?: ReactNode;
  /** What the phone's top bar calls the page, when not its title: "3 picked"
   * while entries are picked. */
  readonly barTitle?: string | undefined;
  readonly barMode?: PhoneBarContent["mode"];
  readonly appearance?: "document";
  /** A sentence under the title saying what the page is for; kept on a phone. */
  readonly intro?: ReactNode;
}): ReactElement {
  const metadata = props.model.metadata?.slice(0, 4) ?? [];
  const totals = props.model.totals.slice(0, 4);
  const [owner] = useState(() => Symbol("page head"));
  // On a phone the top bar carries the page's name, way back and action.
  const barred = props.appearance !== "document";
  usePublishPhoneBar(
    owner,
    barred
      ? {
          title: props.barTitle ?? props.model.title,
          mode: props.itemOpen ? undefined : props.barMode,
          ...(props.back ? { back: props.back } : {}),
          // The page's action (New card) is not the open item's.
          ...(props.action && !props.itemOpen ? { action: props.action } : {}),
          ...(props.itemAction && props.itemOpen
            ? { action: props.itemAction }
            : {}),
        }
      : null,
  );
  // What stays in the page on a phone, once the bar has the rest.
  const phoneRowEmpty =
    metadata.length === 0 &&
    !props.model.status &&
    totals.length === 0 &&
    !props.control;
  const phoneEmpty =
    phoneRowEmpty && !props.model.facts?.length && !props.intro;

  if (props.appearance === "document") {
    return (
      <header
        className={editorClass(
          "studio-page-head",
          s.root,
          s.row,
          Boolean(props.action) && s.hasAction,
          s.documentInset,
          layout.head,
          !props.documentAudience &&
            (props.titleEditor ? s.collapsedTitle : s.phoneHidden),
        )}
        data-studio-page-head="true"
        data-has-status="false"
        data-has-totals="false"
      >
        {props.navigation ? (
          <nav
            aria-label="Collection navigation"
            {...stylex.props(s.navigation, s.phoneHidden)}
          >
            {props.navigation}
          </nav>
        ) : null}
        <div {...stylex.props(s.copy)}>
          {props.titleInBody ? (
            <VisuallyHidden.Root asChild>
              <h1>{props.model.title}</h1>
            </VisuallyHidden.Root>
          ) : (
            <h1 className={editorClass("", s.title)}>
              {props.titleEditor ?? props.model.title}
            </h1>
          )}
          {props.documentAudience && (
            <span {...stylex.props(s.documentAudience)}>
              {props.documentAudience}
            </span>
          )}
        </div>
        {props.action ? (
          <div
            className={editorClass(
              "studio-page-head-action",
              s.action,
              s.phoneHidden,
            )}
          >
            {props.action}
          </div>
        ) : null}
      </header>
    );
  }
  return (
    <header
      className={editorClass(
        "studio-page-head",
        s.root,
        s.phoneBarred,
        // With an item open the top bar names the page and leads back; the
        // item has the screen.
        (phoneEmpty || props.itemOpen === true) && s.phoneHidden,
      )}
      aria-description={props.model.description}
      data-studio-page-head="true"
      data-studio-head-barred=""
      data-studio-item-open={props.itemOpen ? "true" : "false"}
      data-has-status={props.model.status ? "true" : "false"}
      data-has-totals={totals.length > 0 ? "true" : "false"}
    >
      {props.navigation ? (
        <nav aria-label="Collection navigation" {...stylex.props(s.navigation)}>
          {props.navigation}
        </nav>
      ) : null}
      <div
        className={editorClass(
          "studio-page-head-title-row",
          s.row,
          Boolean(props.action ?? props.control) && s.hasAction,
          Boolean(props.action && props.control) && s.controlAndAction,
          // Only an intro left on a phone: the empty row takes no room.
          Boolean(props.intro) && phoneRowEmpty && s.phoneHidden,
        )}
      >
        <div {...stylex.props(s.copy)}>
          <h1 {...stylex.props(s.title, s.phoneHidden)}>
            {props.titleEditor ?? props.model.title}
          </h1>
          {metadata.length > 0 && (
            <div
              className={editorClass("studio-page-head-metadata", s.metadata)}
            >
              {metadata.map((item, index) => (
                <span
                  key={`${item}:${index}`}
                  {...stylex.props(index > 0 && s.phoneHidden)}
                >
                  {index > 0 && <span aria-hidden="true">· </span>}
                  {item}
                </span>
              ))}
            </div>
          )}
          {props.model.status && (
            <span
              className={editorClass(
                "studio-head-status",
                editorStyles.status,
                toneText(props.model.status.tone),
                totals.length > 0 && s.phoneHidden,
              )}
              data-tone={props.model.status.tone ?? "neutral"}
            >
              {props.model.status.label}
              {props.model.status.detail && (
                <small {...stylex.props(s.statusDetail)}>
                  {props.model.status.detail}
                </small>
              )}
            </span>
          )}
          {totals.length > 0 && (
            <dl className={editorClass("studio-page-head-totals", s.totals)}>
              {totals.map((item, index) => (
                <div
                  key={`${item.label}:${index}`}
                  data-tone={item.tone ?? "neutral"}
                  {...stylex.props(
                    s.total,
                    index > 0 &&
                      item.tone !== "warn" &&
                      item.tone !== "error" &&
                      s.phoneHidden,
                  )}
                >
                  <dt {...stylex.props(s.totalLabel)}>{item.label}</dt>
                  <dd {...stylex.props(s.totalValue, toneText(item.tone))}>
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
        {props.control && (
          <div {...stylex.props(s.control)} data-studio-head-control="">
            {props.control}
          </div>
        )}
        {props.action && (
          <div
            className={editorClass(
              "studio-page-head-action",
              s.action,
              s.phoneHidden,
            )}
            data-studio-primary-action="true"
            data-operator-action-popover=""
          >
            {props.action}
          </div>
        )}
      </div>
      {props.intro ? (
        <p className={editorClass("studio-page-head-intro", s.intro)}>
          {props.intro}
        </p>
      ) : null}
      {props.model.facts && props.model.facts.length > 0 && (
        <ul aria-label="Status" {...stylex.props(s.facts)}>
          {props.model.facts.map((fact, index) => (
            <li
              key={`${fact.label}:${index}`}
              data-tone={fact.tone ?? "neutral"}
              {...stylex.props(s.fact)}
            >
              <span
                aria-hidden="true"
                {...stylex.props(s.factMark, toneText(fact.tone))}
              />
              {fact.label}
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

/** Normalize declarative semantics without removing or rewriting body blocks. */
export function declarativeStudioPageHead(
  workspace: StudioWorkspaceInfo,
  view: RuntimeStudioOperatorView,
): StudioPageHeadModel {
  return {
    ...(view.kicker ? { kicker: view.kicker } : {}),
    access: studioAccessRequirement(workspace.permission),
    title: view.title ?? workspace.label,
    ...(view.description ? { description: view.description } : {}),
    ...(view.status ? { status: view.status } : {}),
    ...(view.facts?.length ? { facts: view.facts } : {}),
    // Stats already appear in the workspace body; do not repeat them above it.
    totals: [],
    ...(view.primaryAction ? { primaryAction: view.primaryAction } : {}),
  };
}
