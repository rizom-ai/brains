/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import {
  useLayoutEffect,
  useRef,
  type ReactElement,
  type ReactNode,
} from "react";
import { editorLayoutStyles as layout } from "./studio-editor-layout.styles";
import { usePanelFocus } from "./use-panel-focus";
import { editorContentStyles as content } from "./studio-editor-content.styles";
import { type StudioEditorPresentation } from "./studio-type-navigation";

export function revealStudioProperties(form: HTMLFormElement): void {
  // Native invalid events precede focus/reportValidity. Opening the existing
  // disclosure preserves controls and drafts; no pane is remounted.
  const disclosure = form.querySelector("details[data-studio-properties]");
  disclosure?.setAttribute("open", "");
}

export function StudioEditorContent({
  presentation,
  children,
}: {
  presentation: StudioEditorPresentation;
  children: ReactNode;
}): ReactElement {
  return presentation === "split" ? (
    <>{children}</>
  ) : (
    <div
      data-studio-editor-content=""
      role="region"
      aria-label="Record contents"
      tabIndex={0}
      {...stylex.props(content.content)}
    >
      {children}
    </div>
  );
}

export function StudioEditorProperties({
  presentation,
  reveal,
  children,
  summaryDescription,
  hidden = false,
  sheet = false,
  onCloseSheet,
}: {
  presentation: StudioEditorPresentation;
  reveal: boolean;
  children: ReactNode;
  summaryDescription?: string | undefined;
  /** Put away beside the document; phones still show it as a pane. */
  hidden?: boolean;
  /** On a phone, pulled up over the writing as a sheet. */
  sheet?: boolean;
  onCloseSheet?: (() => void) | undefined;
}): ReactElement {
  const ref = useRef<HTMLDetailsElement>(null);
  const inspector = useRef<HTMLElement>(null);
  usePanelFocus(
    sheet ? inspector : null,
    "header button",
    ".studio-details-toggle",
  );
  useLayoutEffect(() => {
    // Open before child field effects try to focus a validation error.
    // Structured server validation must also reveal errors in collapsed fields.
    // Clearing errors never closes a disclosure the user opened.
    if (reveal && ref.current) ref.current.open = true;
  }, [reveal]);
  if (presentation === "document")
    return (
      <details
        ref={ref}
        data-studio-properties=""
        {...stylex.props(content.disclosure)}
      >
        <summary {...stylex.props(content.summary)}>
          Properties
          {summaryDescription && (
            <span {...stylex.props(content.summaryDescription)}>
              {summaryDescription}
            </span>
          )}
        </summary>
        <div {...stylex.props(content.disclosedFields)}>{children}</div>
      </details>
    );
  return (
    <aside
      ref={inspector}
      onKeyDown={(event) => {
        if (
          sheet &&
          onCloseSheet &&
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          event.stopPropagation();
          onCloseSheet();
        }
      }}
      data-studio-properties=""
      {...stylex.props(
        layout.colophon,
        presentation === "form" && layout.fullWidthProperties,
        presentation === "form" && content.properties,
        presentation === "split" && !sheet && layout.desktopOnly,
        hidden && (sheet ? layout.phoneOnly : layout.colophonHidden),
        sheet && layout.detailsSheet,
      )}
      aria-label={sheet ? "Details" : "Properties"}
      data-studio-details-sheet={sheet ? "" : undefined}
      data-studio-sheet={sheet ? "" : undefined}
    >
      {sheet && onCloseSheet && (
        <header {...stylex.props(content.sheetHead)}>
          <h2 {...stylex.props(content.sheetTitle)}>Details</h2>
          <button
            type="button"
            {...stylex.props(content.sheetDone)}
            onClick={onCloseSheet}
          >
            Done
          </button>
        </header>
      )}
      {children}
    </aside>
  );
}
