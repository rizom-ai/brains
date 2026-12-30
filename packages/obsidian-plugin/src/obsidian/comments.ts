import {
  MarkdownView,
  Notice,
  TFile,
  editorInfoField,
  type Editor,
  type Plugin,
} from "obsidian";
import type { EditorView } from "@codemirror/view";
import { locatePassage } from "@brains/utils/passage-anchor";
import type { CommentPassage } from "@brains/vault-sync";
import { commentMarking } from "./comment-marks";
import {
  NoteComments,
  commentMarks,
  markedThreads,
  selectedPassage,
  type CommentsBrain,
} from "./comments-model";
import { COMMENTS_VIEW, CommentsView } from "./comments-view";
import { Soon } from "./soon";

/** How long after the last keystroke the passages are found again. */
const FIND_AGAIN_MS = 1_000;

/** The words selected in an editor, as a passage of the note's whole text. */
function selectedIn(editor: Editor): CommentPassage | undefined {
  return selectedPassage(editor.getValue(), {
    from: editor.posToOffset(editor.getCursor("from")),
    to: editor.posToOffset(editor.getCursor("to")),
  });
}

/**
 * Comments on the open note: a panel beside it with the threads, the
 * commented passages marked in its editor, and "Comment on selection" as a
 * command and in the editor's menu. Hands back the comments, to be read
 * again when the brain says they changed.
 */
export function commentOnNotes(
  plugin: Plugin,
  brain: CommentsBrain,
): NoteComments {
  const { workspace } = plugin.app;
  /** The editors that are open, of any note. */
  const editors = new Set<EditorView>();

  const panels = (): CommentsView[] =>
    workspace
      .getLeavesOfType(COMMENTS_VIEW)
      .flatMap((leaf) =>
        leaf.view instanceof CommentsView ? [leaf.view] : [],
      );

  /** The editor that shows a note: the one last used, when it is that note's. */
  const noteView = (path: string | undefined): MarkdownView | undefined =>
    [
      workspace.getMostRecentLeaf(),
      ...workspace.getLeavesOfType("markdown"),
    ].flatMap((leaf) =>
      leaf?.view instanceof MarkdownView &&
      path !== undefined &&
      leaf.view.file?.path === path
        ? [leaf.view]
        : [],
    )[0];

  /** Mark the open note's passages in its editors, and no other note's. */
  const paint = (): void => {
    const { path, threads, proposals, active } = comments.shown;
    const marked = markedThreads(threads, proposals, active);
    for (const view of editors) {
      const shows =
        path !== undefined &&
        view.state.field(editorInfoField, false)?.file?.path === path;
      const marks = shows
        ? commentMarks(view.state.doc.toString(), marked)
        : [];
      if (marks.length === 0 && marking.marksOf(view.state).length === 0) {
        continue;
      }
      view.dispatch({ effects: marking.mark({ marks, active }) });
    }
  };

  const draw = (): void => {
    paint();
    for (const panel of panels()) panel.render();
  };

  const comments = new NoteComments(brain, draw);

  /** Open the panel in the right sidebar, and hand it back. */
  const open = async (): Promise<CommentsView | undefined> => {
    const existing = workspace.getLeavesOfType(COMMENTS_VIEW)[0];
    const leaf = existing ?? workspace.getRightLeaf(false);
    if (!leaf) return undefined;
    if (!existing) {
      await leaf.setViewState({ type: COMMENTS_VIEW, active: true });
    }
    await workspace.revealLeaf(leaf);
    return leaf.view instanceof CommentsView ? leaf.view : undefined;
  };

  /** A while after the last edit, or after an editor opened: find the passages again. */
  const drawSoon = new Soon(draw, FIND_AGAIN_MS, {
    set: (run, ms): number => window.setTimeout(run, ms),
    clear: (id): void => window.clearTimeout(id),
  });
  plugin.register(() => drawSoon.stop());

  const marking = commentMarking({
    press: (threadId, view): void => {
      comments.look(threadId);
      // The cursor stays in the note, where it was put.
      void open().then(() => view.focus());
    },
    opened: (view): void => {
      editors.add(view);
      drawSoon.ask();
    },
    closed: (view): void => {
      editors.delete(view);
    },
    edited: (): void => drawSoon.ask(),
  });
  plugin.registerEditorExtension(marking.extension);

  plugin.registerView(
    COMMENTS_VIEW,
    (leaf) =>
      new CommentsView(leaf, comments, {
        text: (): string | undefined =>
          noteView(comments.shown.path)?.editor.getValue(),
        selected: (): CommentPassage | undefined => {
          const view = noteView(comments.shown.path);
          return view ? selectedIn(view.editor) : undefined;
        },
        reveal: (thread): void => {
          const view = noteView(comments.shown.path);
          const range = view
            ? locatePassage(view.editor.getValue(), thread.passage)
            : undefined;
          if (!view || !range) return;
          const from = view.editor.offsetToPos(range.from);
          const to = view.editor.offsetToPos(range.to);
          workspace.setActiveLeaf(view.leaf, { focus: true });
          view.editor.setSelection(from, to);
          view.editor.scrollIntoView({ from, to }, true);
        },
      }),
  );

  /** Start a thread about the words selected in a note. */
  const compose = async (editor: Editor, file: TFile): Promise<void> => {
    const passage = selectedIn(editor);
    if (!passage) {
      new Notice(
        "These words cannot be commented on. Select some words, 2,000 characters at most.",
      );
      return;
    }
    void comments.show(file.path);
    comments.compose(passage);
    (await open())?.write();
  };

  plugin.addCommand({
    id: "show-comments",
    name: "Show the comments on this note",
    callback: () => void open(),
  });
  plugin.addCommand({
    id: "comment-selection",
    name: "Comment on selection",
    editorCheckCallback: (checking, editor, info) => {
      const { file } = info;
      if (editor.getSelection().trim() === "" || !file) return false;
      if (!checking) void compose(editor, file);
      return true;
    },
  });
  plugin.registerEvent(
    workspace.on("editor-menu", (menu, editor, info) => {
      const { file } = info;
      if (editor.getSelection().trim() === "" || !file) return;
      menu.addItem((item) =>
        item
          .setTitle("Comment on selection")
          .setIcon("message-square-plus")
          .onClick(() => void compose(editor, file)),
      );
    }),
  );

  // The comments follow the note that is open.
  const follow = (file: TFile | null): void =>
    void comments.show(file?.extension === "md" ? file.path : undefined);
  plugin.registerEvent(workspace.on("file-open", follow));
  plugin.registerEvent(
    plugin.app.vault.on("rename", (file, oldPath) => {
      if (!(file instanceof TFile)) return;
      comments.moved(oldPath, file.path);
      if (oldPath === comments.shown.path) follow(file);
    }),
  );
  workspace.onLayoutReady(() => follow(workspace.getActiveFile()));

  return comments;
}
