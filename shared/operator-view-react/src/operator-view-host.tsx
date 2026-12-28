/** @jsxImportSource react */
import {
  OperatorTabStrip,
  OperatorTabButton,
  OperatorTabCount,
} from "./operator-tab-strip";
import {
  OperatorSegmentedGroup,
  OperatorSegmentedButton,
} from "./operator-segmented";
import { OperatorDisclosure } from "./operator-disclosure";
import { Button as AppButton } from "@brains/app-ui-react";
import { actionLayoutStyles as actionLayout } from "./operator-action-layout.styles";
import type * as stylex from "@stylexjs/stylex";
import { styledProps } from "./styled-props";
import type {
  RuntimeOperatorActionControl,
  RuntimeOperatorLinkTarget,
  RuntimeStudioOperatorView,
} from "@brains/sdk/internal/service-runtime";
import {
  createContext,
  type ButtonHTMLAttributes,
  type ComponentType,
  type Context,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import {
  ConfirmDialog as CssConfirmDialog,
  type ConfirmDialogProps,
} from "./confirm-dialog";

export type OperatorViewQuery = Readonly<
  Record<string, string | number | undefined>
>;

export type RuntimeBlock = RuntimeStudioOperatorView["blocks"][number];

export type OperatorControlVariant =
  "primary" | "secondary" | "danger" | "ghost" | "link";

interface OperatorControlPresentationProps {
  xstyle?: stylex.StyleXStyles;
}

export interface OperatorControlButtonProps
  extends
    ButtonHTMLAttributes<HTMLButtonElement>,
    OperatorControlPresentationProps {
  variant?: OperatorControlVariant | undefined;
}

export interface OperatorTabsProps {
  label: string;
  value: string;
  tabs: readonly {
    value: string;
    label: ReactNode;
    count?: number | undefined;
    content: ReactNode;
  }[];
  onValueChange: (value: string) => void;
}

export interface OperatorDisclosureProps {
  triggerVariant?: "outline" | "link" | "primary" | undefined;
  /** Open from the start, as when a page is reached to fill this in. */
  defaultOpen?: boolean | undefined;
  /** Open or not as the caller says, who then follows `onOpenChange`. */
  open?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** CSS-host presentation; app hosts retain their dialog presentation. */
  presentation?: "action" | undefined;
  title: string;
  triggerLabel: ReactNode;
  children: ReactNode;
  className?: string | undefined;
}

export interface OperatorViewComponents {
  readonly engine: "css" | "app";
  /** Readout spacing is independent of the host's control implementation. */
  readonly density: "compact" | "comfortable";
  /** A narrow matrix can show one cell at a time, with compact card actions. */
  readonly compactMatrix?: boolean;
  /** Selection and return target for this visit to a month. */
  readonly monthPlace?:
    | ((month: string) => {
        saved: { day: string; event?: string | undefined } | undefined;
        save: (value: { day: string; event?: string }) => void;
      })
    | undefined;
  /** Optional host memory for the column of a single compact matrix. */
  readonly matrixColumn?:
    | {
        saved: string | null | undefined;
        save: (id: string | null) => void;
      }
    | undefined;
  /** Keep button outcomes at view level when a refresh can replace the button. */
  readonly persistButtonResults?: boolean;
  /** Fit a readable summary and its action alongside one another on narrow lists. */
  readonly compactRows?: boolean;
  /** Let the whole record open its title destination, except for trailing controls. */
  readonly stretchRows?: boolean;
  readonly Button: ComponentType<OperatorControlButtonProps>;
  /** Submission state owned by the host when a form can close and reopen. */
  readonly formState?: (
    action: RuntimeOperatorActionControl,
  ) => { pending: boolean; disabled?: boolean; review?: string } | undefined;
  /** Host-controlled drafts for non-secret text, textarea, date and select fields. */
  readonly textDraft?: (
    action: RuntimeOperatorActionControl,
    field: string,
  ) => { value: string; change: (text: string) => void } | undefined;
  readonly Input: ComponentType<
    InputHTMLAttributes<HTMLInputElement> & OperatorControlPresentationProps
  >;
  readonly Select: ComponentType<
    SelectHTMLAttributes<HTMLSelectElement> & OperatorControlPresentationProps
  >;
  readonly Textarea: ComponentType<
    TextareaHTMLAttributes<HTMLTextAreaElement> &
      OperatorControlPresentationProps
  >;
  readonly ConfirmDialog: ComponentType<ConfirmDialogProps>;
  readonly Disclosure: ComponentType<OperatorDisclosureProps>;
  readonly Tabs: ComponentType<OperatorTabsProps>;
}

function CssButton({
  variant = "primary",
  xstyle,
  ...props
}: OperatorControlButtonProps): ReactElement {
  if (variant !== "link")
    return <AppButton variant={variant} xstyle={xstyle} {...props} />;
  return <button {...styledProps(props, actionLayout.link, xstyle)} />;
}

function CssInput({
  xstyle,
  ...props
}: InputHTMLAttributes<HTMLInputElement> &
  OperatorControlPresentationProps): ReactElement {
  return <input {...styledProps(props, xstyle)} />;
}

function CssSelect({
  xstyle,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> &
  OperatorControlPresentationProps): ReactElement {
  return <select {...styledProps(props, xstyle)} />;
}

function CssTextarea({
  xstyle,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> &
  OperatorControlPresentationProps): ReactElement {
  return <textarea {...styledProps(props, xstyle)} />;
}

function CssDisclosure(props: OperatorDisclosureProps): ReactElement {
  return (
    <OperatorDisclosure
      className={props.className}
      triggerLabel={props.triggerLabel}
      triggerVariant={props.triggerVariant}
      presentation={props.presentation}
      onToggle={(event) => props.onOpenChange?.(event.currentTarget.open)}
      {...((props.open ?? props.defaultOpen) ? { open: true } : {})}
    >
      {props.children}
    </OperatorDisclosure>
  );
}

function CssTabs(props: OperatorTabsProps): ReactElement {
  const active = props.tabs.find((tab) => tab.value === props.value);
  return (
    <div data-tabs="">
      <OperatorSegmentedGroup role="tablist" aria-label={props.label}>
        {props.tabs.map((tab) => (
          <OperatorSegmentedButton
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={tab.value === active?.value}
            onClick={() => props.onValueChange(tab.value)}
          >
            {tab.label}
            {tab.count !== undefined ? ` (${tab.count})` : ""}
          </OperatorSegmentedButton>
        ))}
      </OperatorSegmentedGroup>
      {active && <div role="tabpanel">{active.content}</div>}
    </div>
  );
}

export function StaticAllTabs(props: {
  id: string;
  label: string;
  defaultValue: string;
  tabs: OperatorTabsProps["tabs"];
}): ReactElement {
  return (
    <div data-ui-tabs data-ui-tabs-default={props.defaultValue}>
      <OperatorTabStrip aria-label={props.label}>
        {props.tabs.map((tab) => {
          const active = tab.value === props.defaultValue;
          return (
            <OperatorTabButton
              key={tab.value}
              id={`${props.id}-tab-${tab.value}`}
              type="button"
              role="tab"
              data-ui-tab={tab.value}
              aria-controls={`${props.id}-panel-${tab.value}`}
              aria-selected={active}
            >
              {tab.label}
              {tab.count !== undefined && (
                <OperatorTabCount>{tab.count}</OperatorTabCount>
              )}
            </OperatorTabButton>
          );
        })}
      </OperatorTabStrip>
      {props.tabs.map((tab) => {
        const active = tab.value === props.defaultValue;
        return (
          <div
            key={tab.value}
            id={`${props.id}-panel-${tab.value}`}
            className={active ? "is-active" : undefined}
            data-ui-panel={tab.value}
            role="tabpanel"
            aria-labelledby={`${props.id}-tab-${tab.value}`}
            hidden={!active}
          >
            {tab.content}
          </div>
        );
      })}
    </div>
  );
}

export const CSS_COMPONENTS: OperatorViewComponents = {
  engine: "css",
  density: "compact",
  Button: CssButton,
  Input: CssInput,
  Select: CssSelect,
  Textarea: CssTextarea,
  ConfirmDialog: CssConfirmDialog,
  Disclosure: CssDisclosure,
  Tabs: CssTabs,
};

/** An open item's detail, as a host's bar names and closes it. */
export interface OperatorOpenDetail {
  readonly title: string;
  /** The record the item is, when the view names one. */
  readonly record?: { readonly entityType: string; readonly id: string };
  readonly close: () => void;
}

interface OperatorRendererHost {
  readonly resolveLink?:
    ((target: RuntimeOperatorLinkTarget) => string | undefined) | undefined;
  /** Sends the browser to a launch action's checked https destination. */
  readonly onExternalLaunch?: ((url: string) => void) | undefined;
  readonly onDetachedActionResult?:
    ((result: PresentedActionResult) => void) | undefined;
  /**
   * A host that carries the way back in its own bar (Studio on a phone) is
   * told when an item's detail opens, and how to close it; the pane then
   * leaves its own back to the host there.
   */
  readonly onDetailChange?:
    ((detail: OperatorOpenDetail | null) => void) | undefined;
  /**
   * Told whether an item is open, so the page around it can step aside on a
   * narrow screen; the renderer sets it for itself, whatever the host.
   */
  readonly onItemOpen?: ((open: boolean) => void) | undefined;
  readonly renderAllTabs: boolean;
  readonly components: OperatorViewComponents;
}

export const OperatorRendererHostContext: Context<OperatorRendererHost> =
  createContext<OperatorRendererHost>({
    renderAllTabs: false,
    components: CSS_COMPONENTS,
  });

/**
 * A detail target names no block, so the handler comes from the enclosing
 * detail rather than from a prop threaded through every collection. Outside a
 * detail the context is absent and the link renders inert.
 */
export const OpenDetailContext: Context<((itemId: string) => void) | null> =
  createContext<((itemId: string) => void) | null>(null);

/** The row that is open beside the collection, for a list deep in its sections. */
export const OpenItemContext: Context<string | undefined> = createContext<
  string | undefined
>(undefined);

/**
 * A query link changes the workspace's own query, which the renderer holds,
 * so the handler comes from it rather than through every collection. Without
 * a query to change the context is absent and the link renders inert.
 */
export const ChangeQueryContext: Context<
  ((changes: Readonly<Record<string, string | null>>) => void) | null
> = createContext<
  ((changes: Readonly<Record<string, string | null>>) => void) | null
>(null);

export type OperatorJsonValue = RuntimeOperatorActionControl["input"];

interface PresentedActionResultField {
  readonly name: string;
  readonly label: string;
  readonly value: string;
  readonly copyable: boolean;
  readonly sensitive: boolean;
}

export interface PresentedActionResult {
  readonly title: string;
  readonly fields: readonly PresentedActionResultField[];
}
