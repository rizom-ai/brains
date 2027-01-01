/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { startCompletion } from "@codemirror/autocomplete";
import type { EditorState, TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@brains/app-ui-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import {
  blockKindAt,
  insertDivider,
  setBlock,
  toggleInline,
  type BlockKind,
} from "./body-formatting";
import { formatStyles as f } from "./body-format.styles";
import { openImagePicker } from "./body-images";
import { openLinkPicker } from "./body-link-picker";
import { openStudioAsk } from "./palette-events";
import { useStudioCanAsk } from "./studio-ask-availability";

const STYLE_LABEL: Record<BlockKind, string> = {
  text: "Text",
  heading: "Heading",
  subheading: "Subheading",
  bullet: "Text",
  numbered: "Text",
  checklist: "Text",
  quote: "Text",
};

/** Applies a formatting change and gives the writing its focus back. */
function apply(
  view: EditorView | null,
  change: (state: EditorState) => TransactionSpec,
): void {
  if (!view) return;
  view.dispatch(change(view.state));
  view.focus();
}

function Tool(props: {
  label: string;
  shortcut?: string;
  onRun: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <button
      type="button"
      {...stylex.props(f.tool)}
      aria-label={props.label}
      title={
        props.shortcut ? `${props.label} (${props.shortcut})` : props.label
      }
      // The writing keeps its selection: the press does not take focus.
      onMouseDown={(event) => event.preventDefault()}
      onClick={props.onRun}
    >
      {props.children}
    </button>
  );
}

function Icon(props: { children: ReactNode }): ReactElement {
  return (
    <svg
      {...stylex.props(f.icon)}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {props.children}
    </svg>
  );
}

const BulletIcon = (): ReactElement => (
  <Icon>
    <circle cx="5" cy="7" r="1.4" />
    <circle cx="5" cy="12" r="1.4" />
    <circle cx="5" cy="17" r="1.4" />
    <path d="M10 7h10M10 12h10M10 17h10" />
  </Icon>
);
const NumberedIcon = (): ReactElement => (
  <Icon>
    <path d="M4 6h2v4M4 10h3M4 14h3l-3 4h3M10 7h10M10 12h10M10 17h10" />
  </Icon>
);
const ChecklistIcon = (): ReactElement => (
  <Icon>
    <rect x="3.5" y="4.5" width="6" height="6" rx="1.2" />
    <path d="m4.8 7.6 1.4 1.4 2.4-2.6M3.5 13.5h6v6h-6zM13 7.5h8M13 16.5h8" />
  </Icon>
);
const QuoteIcon = (): ReactElement => (
  <Icon>
    <path d="M5 17V12c0-3 1.5-5 4-6M14 17V12c0-3 1.5-5 4-6M5 12h4v5H5zM14 12h4v5h-4z" />
  </Icon>
);
const LinkIcon = (): ReactElement => (
  <Icon>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </Icon>
);
const ImageIcon = (): ReactElement => (
  <Icon>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="m21 16-5-5-9 9" />
  </Icon>
);
const DividerIcon = (): ReactElement => (
  <Icon>
    <path d="M3 12h18" />
  </Icon>
);

/** Keeps a bar on a phone just above the keyboard, where the thumbs are. */
function useAboveKeyboard(bar: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    const element = bar.current;
    if (!viewport || !element) return;
    const parent =
      element.closest<HTMLElement>("[data-studio-editor]") ?? element;
    const place = (): void => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      parent.style.setProperty(
        "--keyboard-inset",
        `${Math.max(0, Math.round(covered))}px`,
      );
    };
    place();
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    return (): void => {
      parent.style.removeProperty("--keyboard-inset");
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
    };
  }, [bar]);
}

/**
 * The formatting bar: a block's style, emphasis and code, lists, a quote and
 * a divider. In the body's head on a wide screen; on a phone it rides above
 * the keyboard while the writing has the focus.
 */
export function BodyFormatBar(props: {
  view: EditorView | null;
  /** Whether the writing has the focus: on a phone, when the bar shows. */
  writing: boolean;
  attaching?: boolean | undefined;
  onComment?: (() => void) | undefined;
  modeLabel?: string;
  onToggleMode?: () => void;
}): ReactElement {
  const { view } = props;
  const bar = useRef<HTMLDivElement | null>(null);
  useAboveKeyboard(bar);
  const kind = view
    ? blockKindAt(view.state, view.state.selection.main.head)
    : "text";
  return (
    <div
      ref={bar}
      role="toolbar"
      aria-label="Formatting"
      {...stylex.props(f.bar, props.writing && f.barWriting)}
      data-format-bar=""
      data-writing={props.writing ? "" : undefined}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          {...stylex.props(f.tool, f.style)}
          aria-label={`Style: ${STYLE_LABEL[kind]}`}
          onMouseDown={(event) => event.preventDefault()}
        >
          <span {...stylex.props(f.styleWide)}>{STYLE_LABEL[kind]}</span>
          <span {...stylex.props(f.styleNarrow)} aria-hidden="true">
            Aa
          </span>
          <span aria-hidden="true">▾</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {(["text", "heading", "subheading"] as const).map((option) => (
            <DropdownMenuItem
              key={option}
              onSelect={() =>
                apply(view, (state) =>
                  setBlock(
                    state,
                    // Choosing Text from a heading clears it.
                    option === "text" ? kind : option,
                  ),
                )
              }
            >
              {STYLE_LABEL[option]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <span {...stylex.props(f.separator)} aria-hidden="true" />
      <Tool
        label="Bold"
        shortcut="⌘B"
        onRun={() => apply(view, (state) => toggleInline(state, "**"))}
      >
        <b>B</b>
      </Tool>
      <Tool
        label="Italic"
        shortcut="⌘I"
        onRun={() => apply(view, (state) => toggleInline(state, "*"))}
      >
        <i {...stylex.props(f.italic)}>I</i>
      </Tool>
      <span {...stylex.props(f.wideOnly)}>
        <Tool
          label="Strikethrough"
          shortcut="⌘⇧X"
          onRun={() => apply(view, (state) => toggleInline(state, "~~"))}
        >
          <s>S</s>
        </Tool>
        <Tool
          label="Code"
          shortcut="⌘E"
          onRun={() => apply(view, (state) => toggleInline(state, "`"))}
        >
          <span {...stylex.props(f.code)}>{"</>"}</span>
        </Tool>
      </span>
      <Tool
        label="Link"
        shortcut="⌘K"
        onRun={() => {
          if (view) openLinkPicker(view);
        }}
      >
        <LinkIcon />
      </Tool>
      <span {...stylex.props(f.separator, f.wideOnly)} aria-hidden="true" />
      {/* On phones the / menu has these blocks. Leave room for Done. */}
      <span {...stylex.props(f.wideOnly)}>
        <Tool
          label="Bulleted list"
          onRun={() => apply(view, (state) => setBlock(state, "bullet"))}
        >
          <BulletIcon />
        </Tool>
        <Tool
          label="Numbered list"
          onRun={() => apply(view, (state) => setBlock(state, "numbered"))}
        >
          <NumberedIcon />
        </Tool>
        <Tool
          label="Checklist"
          onRun={() => apply(view, (state) => setBlock(state, "checklist"))}
        >
          <ChecklistIcon />
        </Tool>
        <Tool
          label="Quote"
          onRun={() => apply(view, (state) => setBlock(state, "quote"))}
        >
          <QuoteIcon />
        </Tool>
        <Tool
          label="Image"
          onRun={() => {
            if (view) openImagePicker(view);
          }}
        >
          <ImageIcon />
        </Tool>
        <Tool label="Divider" onRun={() => apply(view, insertDivider)}>
          <DividerIcon />
        </Tool>
      </span>
      {/* On a phone: the / menu, and Done to put the keyboard away. */}
      <span {...stylex.props(f.phoneOnly)}>
        {props.onComment ? (
          <Tool
            label={
              props.attaching
                ? "Use these words for the comment"
                : "Comment on these words"
            }
            onRun={props.onComment}
          >
            <span {...stylex.props(f.askLabel)}>
              {props.attaching ? "Use words" : "Comment"}
            </span>
          </Tool>
        ) : (
          <>
            {props.onToggleMode && props.modeLabel && (
              <Tool label={props.modeLabel} onRun={props.onToggleMode}>
                M↓
              </Tool>
            )}
            <Tool
              label="More blocks"
              onRun={() => {
                if (!view) return;
                const line = view.state.doc.lineAt(
                  view.state.selection.main.head,
                );
                const insert = line.text.trim() ? "\n/" : "/";
                const at = line.text.trim() ? line.to : line.from;
                view.dispatch({
                  changes: {
                    from: at,
                    to: line.text.trim() ? at : line.to,
                    insert,
                  },
                  selection: { anchor: at + insert.length },
                });
                view.focus();
                startCompletion(view);
              }}
            >
              /
            </Tool>
          </>
        )}
        <button
          type="button"
          {...stylex.props(f.done)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => view?.contentDOM.blur()}
        >
          Done
        </button>
      </span>
    </div>
  );
}

/**
 * Selected words get a small bar beside them: bold, italic, a quote, and
 * Ask about them. A wide screen only: a phone has its own selection menu.
 */
export function BodySelectionBar(props: {
  view: EditorView | null;
  host: RefObject<HTMLElement | null>;
  attaching?: boolean | undefined;
  /** Comment on the selected words, where the entry can be commented on. */
  onComment?: (() => void) | undefined;
}): ReactElement | null {
  const { view, host } = props;
  const canAsk = useStudioCanAsk();
  const [place, setPlace] = useState<{ top: number; left: number } | null>(
    null,
  );
  // Selected words in the focused writing, and where they start.
  const range = view?.state.selection.main;
  const from =
    view !== null && view.hasFocus && range !== undefined && !range.empty
      ? range.from
      : null;
  const shown = from !== null;
  useEffect(() => {
    if (view === null || from === null || !host.current) {
      setPlace(null);
      return;
    }
    const start = view.coordsAtPos(from);
    const frame = host.current.getBoundingClientRect();
    if (!start) {
      setPlace(null);
      return;
    }
    setPlace({
      top: start.top - frame.top - 44,
      left: start.left - frame.left,
    });
  }, [view, from, host]);
  if (!shown || !place) return null;
  return (
    <div
      role="toolbar"
      aria-label="Selected words"
      {...stylex.props(f.selectionBar)}
      style={{ top: place.top, left: place.left }}
      data-selection-bar=""
    >
      <Tool
        label="Bold"
        shortcut="⌘B"
        onRun={() => apply(view, (state) => toggleInline(state, "**"))}
      >
        <b>B</b>
      </Tool>
      <Tool
        label="Italic"
        shortcut="⌘I"
        onRun={() => apply(view, (state) => toggleInline(state, "*"))}
      >
        <i {...stylex.props(f.italic)}>I</i>
      </Tool>
      <Tool
        label="Link"
        shortcut="⌘K"
        onRun={() => {
          if (view) openLinkPicker(view);
        }}
      >
        <LinkIcon />
      </Tool>
      <Tool
        label="Quote"
        onRun={() => apply(view, (state) => setBlock(state, "quote"))}
      >
        <QuoteIcon />
      </Tool>
      {canAsk && (
        <Tool label="Ask about these words" onRun={openStudioAsk}>
          <span {...stylex.props(f.askLabel)}>Ask</span>
        </Tool>
      )}
      {props.onComment && (
        <Tool
          label={
            props.attaching
              ? "Use these words for the comment"
              : "Comment on these words"
          }
          onRun={props.onComment}
        >
          <span {...stylex.props(f.askLabel)}>
            {props.attaching ? "Use words" : "Comment"}
          </span>
        </Tool>
      )}
    </div>
  );
}
