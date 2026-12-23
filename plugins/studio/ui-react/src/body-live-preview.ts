import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  type Range,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";

type SyntaxNode = ReturnType<typeof syntaxTree>["topNode"];
import { OPEN_WIKI_LINK_EVENT } from "./body-wikilink";

/**
 * Live preview: the Markdown reads as it will be read. Marks (`**`, `#`,
 * `[…](…)`, `>`) are drawn away except on the lines being written, bullets
 * and checkboxes stand in for their marks, and a rule is a rule. Nothing
 * here changes the document: it only decides what to draw.
 */
export interface LiveMark {
  from: number;
  to: number;
  kind:
    "hide" | "bullet" | "task" | "rule" | "link" | "quote" | "code" | "image";
  /** A checklist item's state, for its box. */
  checked?: boolean;
  /** An image's address and words, to draw it. */
  src?: string;
  alt?: string;
  /** What a link to an entry names, to follow it. */
  target?: string;
  /** Where any other link leads, as written. */
  href?: string;
}

const ENTITY_IMAGE = "entity://image/";

/** The image entry an address names, or null for any other address. */
export function entityImageId(src: string): string | null {
  return src.startsWith(ENTITY_IMAGE) && src.length > ENTITY_IMAGE.length
    ? decodeURIComponent(src.slice(ENTITY_IMAGE.length))
    : null;
}

/** Loads an image entry's bytes, as the rendered page does. */
export type LoadImage = (id: string, signal: AbortSignal) => Promise<Blob>;

/** The lines the selection touches, where the marks stay in view. */
export function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let line = first; line <= last; line += 1) lines.add(line);
  }
  return lines;
}

const INLINE_MARKS = new Set(["EmphasisMark", "StrikethroughMark"]);

export function liveMarks(
  state: EditorState,
  active: ReadonlySet<number>,
  from: number = 0,
  to: number = state.doc.length,
): LiveMark[] {
  const tree = ensureSyntaxTree(state, to, 200) ?? syntaxTree(state);
  const marks: LiveMark[] = [];
  const isActive = (position: number): boolean =>
    active.has(state.doc.lineAt(position).number);
  const followedBySpace = (position: number): number =>
    state.doc.sliceString(position, position + 1) === " " ? 1 : 0;
  const hide = (start: number, end: number): void => {
    if (end > start && !isActive(start))
      marks.push({ from: start, to: end, kind: "hide" });
  };
  const eachLine = (node: SyntaxNode, kind: "quote" | "code"): void => {
    const first = state.doc.lineAt(node.from).number;
    const last = state.doc.lineAt(node.to).number;
    for (let line = first; line <= last; line += 1) {
      const start = state.doc.line(line).from;
      marks.push({ from: start, to: start, kind });
    }
  };

  tree.iterate({
    from,
    to,
    enter: (ref): false | undefined => {
      const node = ref.node;
      const parent = node.parent?.name;
      switch (node.name) {
        // An image is drawn as itself off the line being written.
        case "Image": {
          const url = node.getChild("URL");
          if (url && !isActive(node.from)) {
            const label = node.getChildren("LinkMark");
            marks.push({
              from: node.from,
              to: node.to,
              kind: "image",
              src: state.doc.sliceString(url.from, url.to),
              alt:
                label.length >= 2
                  ? state.doc.sliceString(
                      label[0]?.to ?? 0,
                      label[1]?.from ?? 0,
                    )
                  : "",
            });
          }
          return false;
        }
        // Tables are drawn whole.
        case "Table":
          return false;
        // A link to an entry reads as its words, or what it names.
        case "WikiLink": {
          if (isActive(node.from)) return false;
          const target = node.getChild("WikiLinkTarget");
          const words = node.getChild("WikiLinkWords");
          if (!target) return false;
          const shown = words ?? target;
          hide(node.from, shown.from);
          hide(shown.to, node.to);
          marks.push({
            from: shown.from,
            to: shown.to,
            kind: "link",
            target: state.doc.sliceString(target.from, target.to),
          });
          return false;
        }
        case "HeaderMark":
          if (parent?.startsWith("ATXHeading"))
            hide(node.from, node.to + followedBySpace(node.to));
          return undefined;
        case "CodeMark":
          if (parent === "InlineCode") hide(node.from, node.to);
          return undefined;
        case "Link": {
          const labelEnd = node.getChildren("LinkMark")[1];
          const url = node.getChild("URL");
          const href = url && state.doc.sliceString(url.from, url.to);
          if (labelEnd)
            marks.push({
              from: node.firstChild?.to ?? node.from,
              to: labelEnd.from,
              kind: "link",
              ...(href && { href }),
            });
          return undefined;
        }
        case "LinkMark":
        case "URL":
        case "LinkTitle":
          if (parent === "Link" || parent === "Autolink")
            hide(node.from, node.to);
          return undefined;
        case "QuoteMark":
          hide(node.from, node.to + followedBySpace(node.to));
          return undefined;
        case "Blockquote":
          eachLine(node, "quote");
          return undefined;
        case "FencedCode":
          eachLine(node, "code");
          // Its fences and language are marks: drawn away off the cursor's
          // line, the first and last lines stay as the block's margin.
          for (const mark of [
            ...node.getChildren("CodeMark"),
            ...node.getChildren("CodeInfo"),
          ])
            hide(mark.from, mark.to);
          return false;
        case "ListMark": {
          const item = node.parent;
          if (item?.parent?.name !== "BulletList") return;
          const task = node.nextSibling?.name === "Task";
          if (isActive(node.from)) return;
          if (task) hide(node.from, node.to + followedBySpace(node.to));
          else marks.push({ from: node.from, to: node.to, kind: "bullet" });
          return undefined;
        }
        case "TaskMarker":
          if (!isActive(node.from))
            marks.push({
              from: node.from,
              to: node.to,
              kind: "task",
              checked: /x/i.test(state.doc.sliceString(node.from, node.to)),
            });
          return undefined;
        case "HorizontalRule":
          if (!isActive(node.from))
            marks.push({ from: node.from, to: node.to, kind: "rule" });
          return undefined;
        default:
          if (INLINE_MARKS.has(node.name)) hide(node.from, node.to);
          return undefined;
      }
    },
  });
  return marks.sort(
    (left, right) => left.from - right.from || left.to - right.to,
  );
}

class BulletWidget extends WidgetType {
  override eq(): boolean {
    return true;
  }
  toDOM(): HTMLElement {
    const bullet = document.createElement("span");
    bullet.className = "cm-live-bullet";
    bullet.textContent = "•";
    return bullet;
  }
}

class TaskWidget extends WidgetType {
  readonly checked: boolean;
  readonly position: number;
  constructor(checked: boolean, position: number) {
    super();
    this.checked = checked;
    this.position = position;
  }
  override eq(other: TaskWidget): boolean {
    return other.checked === this.checked && other.position === this.position;
  }
  toDOM(view: EditorView): HTMLElement {
    const box = document.createElement("span");
    box.className = "cm-live-task";
    box.setAttribute("role", "checkbox");
    box.setAttribute("aria-checked", String(this.checked));
    box.setAttribute("aria-label", this.checked ? "Done" : "Not done");
    box.textContent = this.checked ? "✓" : "";
    box.addEventListener("mousedown", (event) => {
      event.preventDefault();
      // Ticking writes the box's mark: "[ ]" becomes "[x]", and back.
      view.dispatch({
        changes: {
          from: this.position + 1,
          to: this.position + 2,
          insert: this.checked ? " " : "x",
        },
      });
    });
    return box;
  }
  override ignoreEvent(): boolean {
    return false;
  }
}

class ImageWidget extends WidgetType {
  readonly src: string;
  readonly alt: string;
  readonly load: LoadImage | undefined;
  private release: (() => void) | undefined;
  constructor(src: string, alt: string, load: LoadImage | undefined) {
    super();
    this.src = src;
    this.alt = alt;
    this.load = load;
  }
  override eq(other: ImageWidget): boolean {
    return other.src === this.src && other.alt === this.alt;
  }
  toDOM(): HTMLElement {
    const figure = document.createElement("span");
    figure.className = "cm-live-image";
    const image = document.createElement("img");
    image.alt = this.alt;
    figure.append(image);
    if (this.alt) {
      const caption = document.createElement("span");
      caption.className = "cm-live-image-caption";
      caption.textContent = this.alt;
      figure.append(caption);
    }
    const id = entityImageId(this.src);
    if (id && this.load) {
      // An image entry shows its own bytes, never its stored Markdown.
      const controller = new AbortController();
      let url: string | undefined;
      this.release = (): void => {
        controller.abort();
        if (url) URL.revokeObjectURL(url);
      };
      void this.load(id, controller.signal).then(
        (blob) => {
          if (controller.signal.aborted || !blob.type.startsWith("image/"))
            return;
          url = URL.createObjectURL(blob);
          image.src = url;
        },
        () => undefined,
      );
    } else if (/^https?:\/\//i.test(this.src)) image.src = this.src;
    return figure;
  }
  override destroy(): void {
    this.release?.();
  }
}

class RuleWidget extends WidgetType {
  override eq(): boolean {
    return true;
  }
  toDOM(): HTMLElement {
    const rule = document.createElement("span");
    rule.className = "cm-live-rule";
    rule.setAttribute("role", "separator");
    return rule;
  }
}

const hidden = Decoration.replace({});
const bullet = Decoration.replace({ widget: new BulletWidget() });
const rule = Decoration.replace({ widget: new RuleWidget() });
const link = Decoration.mark({ class: "cm-live-link" });
const quote = Decoration.line({ class: "cm-live-quote" });
const code = Decoration.line({ class: "cm-live-code" });

/** The entry an `entity://` address names, as a link to an entry names it. */
function entityTarget(href: string): string | undefined {
  const parts = /^entity:\/\/([^/]+)\/(.+)$/.exec(href)?.slice(1);
  try {
    return parts?.map(decodeURIComponent).join("/");
  } catch {
    // Not an address anyone made: it leads nowhere.
    return undefined;
  }
}

/** The web page a link leads to, or a page of this brain; nothing else. */
export function linkedPage(href: string, base: string): string | undefined {
  if (!/^(?:https?:\/\/|\/(?!\/))/i.test(href)) return undefined;
  return URL.canParse(href, base) ? new URL(href, base).href : undefined;
}

function followable({ target, href = "" }: LiveMark): Decoration | undefined {
  const entry = target ?? entityTarget(href);
  const page = linkedPage(href, window.location.href);
  if (!entry && !page) return undefined;
  return Decoration.mark({
    class: "cm-live-link",
    attributes: {
      ...(entry ? { "data-wiki-target": entry } : { "data-page": page ?? "" }),
      title: "⌘-click to open",
    },
  });
}

function decorate(
  view: EditorView,
  load: LoadImage | undefined,
): DecorationSet {
  const active = view.hasFocus ? activeLines(view.state) : new Set<number>();
  const ranges: Range<Decoration>[] = view.visibleRanges.flatMap((visible) =>
    liveMarks(view.state, active, visible.from, visible.to).flatMap(
      (mark): Range<Decoration>[] => {
        switch (mark.kind) {
          case "hide":
            return [hidden.range(mark.from, mark.to)];
          case "bullet":
            return [bullet.range(mark.from, mark.to)];
          case "rule":
            return [rule.range(mark.from, mark.to)];
          case "link":
            if (mark.to <= mark.from) return [];
            return [
              followable(mark)?.range(mark.from, mark.to) ??
                link.range(mark.from, mark.to),
            ];
          case "quote":
            return [quote.range(mark.from)];
          case "code":
            return [code.range(mark.from)];
          case "image":
            return [
              Decoration.replace({
                widget: new ImageWidget(mark.src ?? "", mark.alt ?? "", load),
              }).range(mark.from, mark.to),
            ];
          case "task":
            return [
              Decoration.replace({
                widget: new TaskWidget(mark.checked === true, mark.from),
              }).range(mark.from, mark.to),
            ];
        }
      },
    ),
  );
  return Decoration.set(ranges, true);
}

export interface TableBlock {
  from: number;
  to: number;
  rows: string[][];
  align: Array<"left" | "center" | "right">;
}

/** A table row's cells: the text between its pipes, outer pipes optional. */
function tableCells(line: string): string[] {
  const cells = line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/);
  return cells.map((cell) => cell.trim());
}

/** Tables to draw as tables: every one the selection is not in. */
export function tableBlocks(state: EditorState): TableBlock[] {
  const tree =
    ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state);
  const blocks: TableBlock[] = [];
  tree.iterate({
    enter: (ref): false | undefined => {
      if (ref.name !== "Table") return undefined;
      const from = state.doc.lineAt(ref.from).from;
      const to = state.doc.lineAt(ref.to).to;
      const touched = state.selection.ranges.some(
        (range) => range.from <= to && range.to >= from,
      );
      if (touched) return false;
      const lines = state.doc.sliceString(from, to).split("\n");
      const align = tableCells(lines[1] ?? "").map((cell) =>
        /^:-+:$/.test(cell) ? "center" : /-+:$/.test(cell) ? "right" : "left",
      );
      const rows = [lines[0] ?? "", ...lines.slice(2)]
        .filter((line) => line.trim())
        .map(tableCells);
      blocks.push({ from, to, rows, align });
      return false;
    },
  });
  return blocks;
}

class TableWidget extends WidgetType {
  readonly block: TableBlock;
  constructor(block: TableBlock) {
    super();
    this.block = block;
  }
  override eq(other: TableWidget): boolean {
    return (
      other.block.from === this.block.from &&
      JSON.stringify(other.block.rows) === JSON.stringify(this.block.rows) &&
      other.block.align.join() === this.block.align.join()
    );
  }
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement("div");
    wrap.className = "cm-live-table";
    wrap.tabIndex = 0;
    wrap.setAttribute("role", "region");
    wrap.setAttribute("aria-label", "Table, select to edit");
    const table = document.createElement("table");
    this.block.rows.forEach((row, index) => {
      const tr = document.createElement("tr");
      row.forEach((cell, column) => {
        const td = document.createElement(index === 0 ? "th" : "td");
        td.textContent = cell;
        td.style.textAlign = this.block.align[column] ?? "left";
        tr.append(td);
      });
      (index === 0
        ? (table.tHead ?? table.createTHead())
        : (table.tBodies[0] ?? table.createTBody())
      ).append(tr);
    });
    wrap.append(table);
    // Pressing the table opens its Markdown, where it is edited.
    const edit = (event: Event): void => {
      event.preventDefault();
      view.dispatch({ selection: { anchor: this.block.from } });
      view.focus();
    };
    // A press by mouse, pen or finger: pointer events cover all three.
    wrap.addEventListener("pointerdown", edit);
    wrap.addEventListener("keydown", (event) => {
      if (event.key === "Enter") edit(event);
    });
    return wrap;
  }
  override ignoreEvent(): boolean {
    return true;
  }
}

const tables = StateField.define<DecorationSet>({
  create: (state) => drawTables(state),
  update: (drawn, transaction) =>
    transaction.docChanged ||
    transaction.selection !== undefined ||
    syntaxTree(transaction.startState) !== syntaxTree(transaction.state)
      ? drawTables(transaction.state)
      : drawn,
  provide: (field) => EditorView.decorations.from(field),
});

function drawTables(state: EditorState): DecorationSet {
  return Decoration.set(
    tableBlocks(state).map((block) =>
      Decoration.replace({ widget: new TableWidget(block), block: true }).range(
        block.from,
        block.to,
      ),
    ),
  );
}

/** The writing view: Markdown drawn as it reads, the bytes untouched. */
export function livePreview(
  options: { loadImage?: LoadImage } = {},
): Extension {
  return [tables, livePreviewMarks(options.loadImage), followLinks];
}

/** ⌘-click (Ctrl-click) on a link to an entry opens it; a plain click edits. */
const followLinks = EditorView.domEventHandlers({
  mousedown: (event, view): boolean => {
    if (!(event.metaKey || event.ctrlKey) || event.button !== 0) return false;
    if (!(event.target instanceof Element)) return false;
    const page = event.target.closest("[data-page]")?.getAttribute("data-page");
    if (page) {
      event.preventDefault();
      // In a tab of its own: what is being written here stays open.
      window.open(page, "_blank", "noopener,noreferrer");
      return true;
    }
    const target = event.target
      .closest("[data-wiki-target]")
      ?.getAttribute("data-wiki-target");
    if (!target) return false;
    event.preventDefault();
    view.dom.dispatchEvent(
      new CustomEvent(OPEN_WIKI_LINK_EVENT, {
        bubbles: true,
        detail: { target },
      }),
    );
    return true;
  },
});

function livePreviewMarks(load: LoadImage | undefined): Extension {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = decorate(view, load);
      }
      update(update: ViewUpdate): void {
        if (
          update.docChanged ||
          update.selectionSet ||
          update.viewportChanged ||
          update.focusChanged ||
          syntaxTree(update.startState) !== syntaxTree(update.state)
        )
          this.decorations = decorate(update.view, load);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  );
}
