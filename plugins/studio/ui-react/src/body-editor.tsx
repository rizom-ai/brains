/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { isRecord } from "@brains/utils/is-record";
import { bodyStyles as s } from "./studio-body.styles";
import {
  HighlightStyle,
  LanguageDescription,
  LanguageSupport,
  LRLanguage,
  syntaxHighlighting,
} from "@codemirror/language";
import { parser as cssParser } from "@lezer/css";
import { parser as htmlParser } from "@lezer/html";
import { parser as javascriptParser } from "@lezer/javascript";
import { parser as jsonParser } from "@lezer/json";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
  type ChangeSpec,
  type Extension,
} from "@codemirror/state";
import { EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { diffChars } from "diff";
import { defaultKeymap, historyKeymap } from "@codemirror/commands";
import { autocompletion } from "@codemirror/autocomplete";
import { toggleInline, type InlineMark } from "./body-formatting";
import { bodyHistory, updateBody } from "./body-undo";
import { slashCompletions } from "./body-slash";
import { OPEN_WIKI_LINK_EVENT, WikiLink } from "./body-wikilink";
import {
  BodyLinkPicker,
  openLinkPicker,
  PICK_LINK_EVENT,
  type LinkableEntry,
} from "./body-link-picker";
import { BodyFormatBar, BodySelectionBar } from "./body-format-bar";
import { useWritingPosition } from "./use-writing-position";
import {
  commentMarkExtension,
  OPEN_COMMENT_EVENT,
  showCommentMarks,
  type CommentMarks,
} from "./comment-marks";
import { commentMarks, DRAFT_MARK, selectedPassage } from "./comment-model";
import { usePreviewComments, type BodyComments } from "./comment-preview";
import { BodyImagePicker } from "./body-image-picker";
import {
  imagePasteAndDrop,
  insertImages,
  PICK_IMAGE_EVENT,
  type BodyImageSource,
  type BodyImageUploadHost,
} from "./body-images";
import { useBodyImageUploads } from "./use-body-image-uploads";
import { tags } from "@lezer/highlight";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { StudioMarkdown } from "./studio-markdown";
import { livePreview, type LoadImage } from "./body-live-preview";
import { foldNoteHeader, noteSelection } from "./note-writing";

/** The writing, drawn as it reads, or its plain Markdown. */
export type BodyMode = "write" | "markdown";

const externalDocumentSync = Annotation.define<boolean>();

// Source reads like the document it makes: headings at their size in the
// display face, emphasis as emphasis, and only code in monospace.
const studioMarkdownHighlightStyle = HighlightStyle.define([
  {
    tag: tags.heading1,
    fontFamily: "var(--console-display)",
    fontSize: "var(--studio-h1-size, 1.75em)",
    lineHeight: "var(--studio-h1-leading, inherit)",
    fontWeight: "600",
    color: "var(--console-text)",
  },
  {
    tag: tags.heading2,
    fontFamily: "var(--console-display)",
    fontSize: "1.4em",
    fontWeight: "600",
    color: "var(--console-text)",
  },
  {
    tag: tags.heading3,
    fontFamily: "var(--console-display)",
    fontSize: "1.18em",
    fontWeight: "600",
    color: "var(--console-text)",
  },
  { tag: tags.heading, color: "var(--console-text)", fontWeight: "600" },
  {
    tag: tags.monospace,
    fontFamily: "var(--console-mono)",
    fontSize: "0.86em",
  },
  { tag: tags.meta, color: "var(--console-text-muted)" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strong, fontWeight: "600" },
  {
    tag: [tags.link, tags.url],
    color: "var(--console-text)",
    textDecoration: "underline",
  },
  { tag: tags.quote, color: "var(--console-text-dim)" },
  // Code reads in the colors the rendered page gives it.
  {
    tag: [tags.keyword, tags.bool, tags.null, tags.operator],
    color: "color-mix(in srgb, var(--console-accent) 55%, var(--console-text))",
  },
  {
    tag: [tags.string, tags.regexp],
    color: "color-mix(in srgb, var(--console-ok) 55%, var(--console-text))",
  },
  {
    tag: tags.number,
    color: "color-mix(in srgb, var(--console-warn) 45%, var(--console-text))",
  },
  {
    tag: tags.comment,
    color:
      "color-mix(in srgb, var(--console-text-dim) 70%, var(--console-text))",
    fontStyle: "italic",
  },
  {
    tag: [tags.typeName, tags.propertyName, tags.tagName, tags.attributeName],
    fontWeight: "600",
  },
  // Marks (`#`, `**`, `>`) are faint where they show: they shape the
  // writing, they are not the writing.
  {
    tag: tags.processingInstruction,
    // Quiet, still readable: a list's numbers stay in view.
    color: "var(--console-text-dim)",
    fontFamily: "var(--console-mono)",
    fontSize: "0.82em",
    fontWeight: "400",
  },
]);

/** Fenced code is read in its own language, as the rendered page reads it. */
const codeLanguages = (
  [
    [
      "TypeScript",
      ["ts", "typescript"],
      javascriptParser.configure({ dialect: "ts" }),
    ],
    ["TSX", ["tsx"], javascriptParser.configure({ dialect: "ts jsx" })],
    ["JavaScript", ["js", "javascript"], javascriptParser],
    ["JSX", ["jsx"], javascriptParser.configure({ dialect: "jsx" })],
    ["CSS", ["css"], cssParser],
    ["HTML", ["html"], htmlParser],
    ["JSON", ["json"], jsonParser],
  ] as const
).map(([name, alias, parser]) =>
  LanguageDescription.of({
    name,
    alias: [...alias],
    support: new LanguageSupport(LRLanguage.define({ parser })),
  }),
);

const inline =
  (mark: InlineMark) =>
  (view: EditorView): boolean => {
    view.dispatch(toggleInline(view.state, mark));
    return true;
  };

/** The shortcuts a writer expects, before CodeMirror's own. */
const formattingKeymap = keymap.of([
  // ⌘K with words selected links them; with none it is Studio's search.
  {
    key: "Mod-k",
    run: (view: EditorView): boolean => {
      if (view.state.selection.main.empty) return false;
      openLinkPicker(view);
      return true;
    },
  },
  { key: "Mod-b", run: inline("**") },
  { key: "Mod-i", run: inline("*") },
  { key: "Mod-e", run: inline("`") },
  { key: "Mod-Shift-x", run: inline("~~") },
]);

const bodyEditorBaseExtensions: Extension[] = [
  markdown({ base: markdownLanguage, codeLanguages, extensions: [WikiLink] }),
  syntaxHighlighting(studioMarkdownHighlightStyle),
  EditorView.lineWrapping,
  EditorView.contentAttributes.of({ tabindex: "0" }),
  // Undo and redo, and the keys every editor has. ⌘/ shows the Markdown, so
  // CodeMirror's comment toggle on it is left out.
  bodyHistory,
  commentMarkExtension,
  formattingKeymap,
  keymap.of([
    ...historyKeymap,
    ...defaultKeymap.filter((binding) => binding.key !== "Mod-/"),
  ]),
];

function viewExtensions(
  live: boolean,
  loadImage: LoadImage | undefined,
  header: string,
): Extension[] {
  return [
    // Keep the completion state alive across a switch: its typing timer can
    // still fire just after the writer opens Markdown.
    autocompletion({
      override: live ? [slashCompletions] : [],
      icons: false,
      activateOnTyping: live,
      aboveCursor: false,
    }),
    EditorView.contentAttributes.of({
      "aria-label": live ? "Writing" : "Markdown source",
    }),
    ...(live
      ? [foldNoteHeader(header), livePreview(loadImage ? { loadImage } : {})]
      : []),
  ];
}

export interface SelectionRange {
  from: number;
  to: number;
}

export function createBodyEditorState(
  value: string,
  extensions: Extension[] = [],
): EditorState {
  return EditorState.create({
    doc: value,
    extensions: [...bodyEditorBaseExtensions, ...extensions],
  });
}

/** Let CodeMirror map the selection through the edits, including when a
 * teammate changed both sides of a passage. Bound work for large rewrites. */
export function bodyChanges(before: string, after: string): ChangeSpec {
  let start = 0,
    end = 0;
  const length = Math.min(before.length, after.length);
  while (start < length && before[start] === after[start]) start++;
  while (end < length - start && before.at(-1 - end) === after.at(-1 - end))
    end++;
  const to = before.length - end;
  const insert = after.slice(start, after.length - end);
  const parts =
    start < to && insert.length
      ? diffChars(before.slice(start, to), insert, { maxEditLength: 512 })
      : undefined;
  if (!parts) return { from: start, to, insert };
  const changes: ChangeSpec[] = [];
  let from = start;
  for (const part of parts) {
    if (part.added) changes.push({ from, insert: part.value });
    else {
      const next = from + part.value.length;
      if (part.removed) changes.push({ from, to: next });
      from = next;
    }
  }
  return changes;
}

function replaceBodyEditorDocument(
  view: EditorView,
  value: string,
  saved: boolean,
): void {
  const current = view.state.doc.toString();
  if (current === value) return;
  view.dispatch({
    changes: bodyChanges(current, value),
    annotations: [
      externalDocumentSync.of(true),
      Transaction.addToHistory.of(!saved),
    ],
    // The saved entry includes the folded YAML too.
    filter: false,
  });
}

function CodeMirrorBodySource(props: {
  value: string;
  saved: boolean;
  header: string;
  /** The writing drawn as it reads; otherwise the plain Markdown. */
  live: boolean;
  /** Loads an image entry's bytes, to draw it in the writing. */
  loadImage?: LoadImage | undefined;
  /** The view, once made, for the formatting bar to act on. */
  onView?: ((view: EditorView | null) => void) | undefined;
  /** The commented passages to mark, and the thread in view. */
  comments?: CommentMarks | undefined;
  /** Called as the cursor, selection or focus moves, to redraw the bar. */
  onActivity?: (() => void) | undefined;
  /** Uploads pasted or dropped image files as image entries. */
  imageUploads: BodyImageUploadHost;
  onChange: (value: string) => void;
  onSelectionChange?: (selection: SelectionRange | null) => void;
  readOnly: boolean;
}): ReactElement {
  const { value, live, onChange, onSelectionChange, readOnly } = props;
  const loadImageRef = useRef(props.loadImage);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const initialValueRef = useRef(value);
  const initialReadOnlyRef = useRef(readOnly);
  const readOnlyCompartmentRef = useRef(new Compartment());
  const viewCompartmentRef = useRef(new Compartment());
  const initialLiveRef = useRef(live);
  const initialHeaderRef = useRef(props.header);
  const onChangeRef = useRef(onChange);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const onViewRef = useRef(props.onView);
  const onActivityRef = useRef(props.onActivity);
  const imageUploadsRef = useRef(props.imageUploads);
  useEffect(() => {
    onViewRef.current = props.onView;
    onActivityRef.current = props.onActivity;
    imageUploadsRef.current = props.imageUploads;
  }, [props.onView, props.onActivity, props.imageUploads]);

  const publishSelection = useCallback((view: EditorView): void => {
    const range = view.state.selection.main;
    onSelectionChangeRef.current?.(
      range.empty ? null : { from: range.from, to: range.to },
    );
  }, []);

  useEffect(() => {
    onChangeRef.current = onChange;
    onSelectionChangeRef.current = onSelectionChange;
  }, [onChange, onSelectionChange]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const view = new EditorView({
      parent: host,
      dispatchTransactions: updateBody,
      state: createBodyEditorState(initialValueRef.current, [
        viewCompartmentRef.current.of(
          viewExtensions(
            initialLiveRef.current,
            loadImageRef.current,
            initialHeaderRef.current,
          ),
        ),
        readOnlyCompartmentRef.current.of([
          EditorState.readOnly.of(initialReadOnlyRef.current),
          EditorView.editable.of(!initialReadOnlyRef.current),
        ]),
        EditorView.updateListener.of((update: ViewUpdate) => {
          if (!update.docChanged) return;
          if (
            update.transactions.some(
              (transaction): boolean =>
                transaction.annotation(externalDocumentSync) === true,
            )
          ) {
            return;
          }
          onChangeRef.current(update.state.doc.toString());
        }),
        EditorView.updateListener.of((update: ViewUpdate) => {
          if (!update.selectionSet && !update.docChanged) return;
          publishSelection(update.view);
        }),
        EditorView.updateListener.of((update: ViewUpdate) => {
          if (update.selectionSet || update.docChanged || update.focusChanged)
            onActivityRef.current?.();
        }),
        imagePasteAndDrop({
          upload: (file) => imageUploadsRef.current.upload(file),
          started: (id, count) => imageUploadsRef.current.started(id, count),
          settled: (id, failure) =>
            imageUploadsRef.current.settled(id, failure),
          left: (files) => imageUploadsRef.current.left(files),
        }),
        EditorView.domEventHandlers({
          keyup: (_event, view): false => {
            publishSelection(view);
            return false;
          },
          mouseup: (_event, view): false => {
            window.setTimeout(() => publishSelection(view), 0);
            return false;
          },
          touchend: (_event, view): false => {
            window.setTimeout(() => publishSelection(view), 0);
            return false;
          },
        }),
      ]),
    });
    viewRef.current = view;
    onViewRef.current?.(view);

    return (): void => {
      view.destroy();
      if (viewRef.current === view) viewRef.current = null;
      onViewRef.current?.(null);
    };
  }, [publishSelection]);

  // Sync before the parent records the document for this saved revision.
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    replaceBodyEditorDocument(view, value, props.saved);
  }, [value, props.saved]);

  // After the document: marks are places in the text that is shown now.
  const { comments } = props;
  const revealed = useRef<string | null>(null);
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !comments) return;
    showCommentMarks(view, comments, revealed.current !== comments.active);
    revealed.current = comments.active;
  }, [comments]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: readOnlyCompartmentRef.current.reconfigure([
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
      ]),
    });
  }, [readOnly]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const start = props.header.length;
    view.dispatch({
      effects: viewCompartmentRef.current.reconfigure(
        viewExtensions(live, loadImageRef.current, props.header),
      ),
      ...(view.state.selection.main.from < start
        ? { selection: { anchor: start } }
        : {}),
    });
  }, [live, props.header]);

  return (
    // CodeMirror's editable content carries the "Markdown source" name; a
    // name on this host div, which has no role, is not allowed.
    <div ref={hostRef} {...stylex.props(s.source)} data-editor="codemirror6" />
  );
}

/** The quiet way to the plain Markdown, and back to the writing. */
export const MARKDOWN_TOGGLE_LABEL: Record<BodyMode, string> = {
  write: "Show Markdown",
  markdown: "Show the writing",
};

/** One mode switch and count, either beside the wide tools or in the phone footer. */
export function BodyTools(props: {
  value: string;
  noteHeader?: string | undefined;
  mode: BodyMode;
  onModeChange: (mode: BodyMode) => void;
  docked?: boolean;
}): ReactElement {
  const { value, noteHeader, mode, onModeChange, docked } = props;
  const counted =
    noteHeader === undefined
      ? value
      : value.slice(noteHeader.length).replace(/^#[ \t]+/, "");
  const words = counted.trim() ? counted.trim().split(/\s+/).length : 0;
  return (
    <>
      <span {...stylex.props(docked ? s.dockCount : s.metadata)}>
        {words.toLocaleString()} {words === 1 ? "word" : "words"}
      </span>
      <button
        type="button"
        {...stylex.props(s.markdownToggle, docked && s.dockToggle)}
        aria-pressed={mode === "markdown"}
        aria-label="Markdown"
        aria-keyshortcuts="Control+/ Meta+/"
        title={`${MARKDOWN_TOGGLE_LABEL[mode]} (Ctrl+/ or ⌘/)`}
        data-markdown-toggle=""
        onClick={() => onModeChange(mode === "write" ? "markdown" : "write")}
      >
        <span
          style={{ display: "var(--studio-mode-icon, inline)" }}
          aria-hidden="true"
        >
          M↓
        </span>
        <span style={{ display: "var(--studio-mode-name, none)" }}>
          Markdown
        </span>
      </button>
    </>
  );
}

/**
 * Markdown body editor. It opens on the writing: CodeMirror draws the
 * Markdown as it reads (live preview), the bytes untouched. The plain
 * Markdown is one quiet step away, by M↓ or ⌘/.
 */
export function BodyEditor(props: {
  revision?: string | undefined;
  value: string;
  mode: BodyMode;
  onChange: (value: string) => void;
  onModeChange: (mode: BodyMode) => void;
  /** Studio's phone footer already has the count and mode switch. */
  docked?: boolean;
  /** The passage selected in the source, for Ask to be about. */
  onSelectionChange?:
    | ((selection: { from: number; to: number; text: string } | null) => void)
    | undefined;
  readOnly?: boolean;
  /** The document's title, which its preview need not repeat. */
  documentTitle?: string | undefined;
  /** A raw note retains this prefix in its Markdown, outside the prose. */
  noteHeader?: string | undefined;
  /** Loads an image entry's bytes, to draw it in the writing. */
  loadImage?: LoadImage | undefined;
  /** The brain's images and upload, to add images to the writing. */
  images?: BodyImageSource | undefined;
  /** Images uploaded too late: the writing they were pasted in is gone. */
  onImagesLeft?: BodyImageUploadHost["left"] | undefined;
  /** Comments on passages of the body, where the entry has them. */
  comments?: BodyComments | undefined;
  /** Finding entries to link to, and opening one a link names. */
  links?:
    | {
        findEntries: (query: string) => Promise<LinkableEntry[]>;
        open: (target: string) => void;
      }
    | undefined;
}): ReactElement {
  const {
    value,
    mode,
    onChange,
    onModeChange,
    onSelectionChange,
    readOnly = false,
  } = props;
  const next: BodyMode = mode === "write" ? "markdown" : "write";
  const header = props.noteHeader ?? "";
  const prose = value.slice(header.length);
  const rawNote = props.noteHeader !== undefined;
  const crlf = rawNote && value.includes("\r\n");
  // The formatting bars act on the editor, and redraw as its cursor moves.
  const [view, setView] = useState<EditorView | null>(null);
  useWritingPosition(view, props.revision);
  const [, setActivity] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const editable = !readOnly;
  const [picking, setPicking] = useState(false);
  const [linking, setLinking] = useState(false);
  // The bar, ⌘K and a ⌘-click on a link ask from inside the editor.
  const links = props.links;
  useEffect(() => {
    const host = root.current;
    if (!host || !links) return;
    const pick = (): void => setLinking(true);
    const open = (event: Event): void => {
      const detail: unknown =
        event instanceof CustomEvent ? event.detail : undefined;
      const target = isRecord(detail) ? detail["target"] : undefined;
      if (typeof target === "string" && target) links.open(target);
    };
    host.addEventListener(PICK_LINK_EVENT, pick);
    host.addEventListener(OPEN_WIKI_LINK_EVENT, open);
    return (): void => {
      host.removeEventListener(PICK_LINK_EVENT, pick);
      host.removeEventListener(OPEN_WIKI_LINK_EVENT, open);
    };
  }, [links]);
  // The text the editor shows, which the commented passages are found in.
  const shown = crlf ? value.replaceAll("\r\n", "\n") : value;
  const { comments } = props;
  const commentThreads = comments?.threads;
  // Finding a changed passage again is work: typing does not wait for it.
  const markedText = useDeferredValue(shown);
  const commentDraft = comments?.draft ?? null;
  const places = useMemo(
    () =>
      commentThreads
        ? commentMarks(markedText, commentThreads, commentDraft)
        : undefined,
    [markedText, commentThreads, commentDraft],
  );
  // The words being commented on stand out while the comment is written.
  const activeComment = commentDraft ? DRAFT_MARK : (comments?.active ?? null);
  const marks = useMemo(
    () => (places ? { marks: places, active: activeComment } : undefined),
    [places, activeComment],
  );
  const onActivateComment = comments?.onActivate;
  useEffect(() => {
    const host = root.current;
    if (!host || !onActivateComment) return;
    const open = (event: Event): void => {
      const detail: unknown =
        event instanceof CustomEvent ? event.detail : undefined;
      const id = isRecord(detail) ? detail["id"] : undefined;
      if (typeof id === "string") onActivateComment(id);
    };
    host.addEventListener(OPEN_COMMENT_EVENT, open);
    return (): void => host.removeEventListener(OPEN_COMMENT_EVENT, open);
  }, [onActivateComment]);
  const preview = useRef<HTMLDivElement | null>(null);
  const reading = readOnly && mode === "write";
  const passage =
    comments && view?.hasFocus && !view.state.selection.main.empty
      ? selectedPassage(view.state.doc.toString(), view.state.selection.main)
      : undefined;
  const onComment =
    comments && passage ? (): void => comments.onBegin(passage) : undefined;
  usePreviewComments(preview, reading ? comments : undefined);
  const { said: imageStatus, putAway, follow } = useBodyImageUploads();
  const imageUploads: BodyImageUploadHost = {
    ...follow,
    upload: (file) =>
      props.images
        ? props.images.upload(file)
        : Promise.reject(new Error("images cannot be added here")),
    left: (files) => props.onImagesLeft?.(files),
  };
  // The bar and the / menu ask for the picker from inside the editor.
  useEffect(() => {
    const host = root.current;
    if (!host || !props.images) return;
    const pick = (): void => setPicking(true);
    host.addEventListener(PICK_IMAGE_EVENT, pick);
    return (): void => host.removeEventListener(PICK_IMAGE_EVENT, pick);
  }, [props.images]);
  return (
    <div
      ref={root}
      {...stylex.props(s.root)}
      data-body-mode={mode}
      onKeyDown={(event) => {
        // ⌘/ (Ctrl+/) switches between the writing and its Markdown.
        if (
          event.key === "/" &&
          (event.metaKey || event.ctrlKey) &&
          !event.altKey &&
          !event.shiftKey
        ) {
          event.preventDefault();
          onModeChange(next);
        }
      }}
    >
      <header
        {...stylex.props(s.toolbar, props.docked && !imageStatus && s.docked)}
      >
        {editable && (
          <BodyFormatBar
            view={view}
            writing={view?.hasFocus ?? false}
            onComment={onComment}
            attaching={comments?.attaching}
            {...(props.docked && {
              modeLabel: MARKDOWN_TOGGLE_LABEL[mode],
              onToggleMode: () => onModeChange(next),
            })}
          />
        )}
        {imageStatus && (
          <span {...stylex.props(s.imageStatus)} role="status">
            {imageStatus}
          </span>
        )}
        {!props.docked && (
          <BodyTools
            value={value}
            noteHeader={props.noteHeader}
            mode={mode}
            onModeChange={onModeChange}
          />
        )}
      </header>
      {editable && mode === "markdown" && header && (
        <p {...stylex.props(s.sourceHint)}>
          Saving can reformat YAML and remove comments. Change access in
          Details.
        </p>
      )}
      {editable && mode === "write" && (
        <BodySelectionBar
          view={view}
          host={root}
          onComment={onComment}
          attaching={comments?.attaching}
        />
      )}
      <div {...stylex.props(s.panes)}>
        {readOnly && mode === "write" ? (
          <div
            ref={preview}
            {...stylex.props(s.preview)}
            data-studio-preview=""
            tabIndex={0}
            role="region"
            aria-label="Rendered document"
          >
            <StudioMarkdown
              presentation="document"
              documentTitle={props.documentTitle}
            >
              {prose}
            </StudioMarkdown>
          </div>
        ) : (
          <CodeMirrorBodySource
            saved={props.revision !== undefined}
            value={shown}
            comments={marks}
            header={mode === "write" ? header.replaceAll("\r\n", "\n") : ""}
            live={mode === "write"}
            loadImage={props.loadImage}
            imageUploads={imageUploads}
            onView={setView}
            onActivity={() => {
              setActivity((count) => count + 1);
              // Words selected where the writer is are a passage to comment
              // on, kept by its words as the editor shows them. Once the
              // writer is elsewhere, they are no longer what is selected.
              if (view && comments) {
                comments.onSelect(
                  view.hasFocus
                    ? (selectedPassage(
                        view.state.doc.toString(),
                        view.state.selection.main,
                      ) ?? null)
                    : null,
                );
              }
            }}
            onChange={(nextValue) =>
              onChange(crlf ? nextValue.replaceAll("\n", "\r\n") : nextValue)
            }
            onSelectionChange={(range) => {
              const selected =
                range && crlf ? noteSelection(value, range) : range;
              onSelectionChange?.(
                selected
                  ? {
                      ...selected,
                      text: value.slice(selected.from, selected.to),
                    }
                  : null,
              );
            }}
            readOnly={readOnly}
          />
        )}
      </div>
      {editable && links && linking && view && (
        <BodyLinkPicker
          view={view}
          host={root}
          findEntries={links.findEntries}
          onClose={() => setLinking(false)}
        />
      )}
      {editable && props.images && (
        <BodyImagePicker
          open={picking}
          onOpenChange={setPicking}
          source={props.images}
          onChoose={(images) => {
            if (!view) return;
            putAway();
            view.dispatch(insertImages(view.state, images));
            view.focus();
          }}
        />
      )}
    </div>
  );
}
