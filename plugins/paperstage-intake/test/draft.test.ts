import { describe, expect, it } from "bun:test";
import { formDefinitionSchema } from "@brains/forms";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";
import { DRAFT_LOGIC } from "../src/draft";
import { PASTE_FORM } from "../src";

interface Guard {
  start(): boolean;
  done(): void;
  readonly busy: boolean;
}

interface DraftLogic {
  KEPT_DRAFT: string;
  keptDraftKey: (edit: string) => string;
  unsaved: (value: string, baseline: string) => boolean;
  keptDraftFor: (saved: unknown, edit: string, now: number) => string | null;
  draftToKeep: (markdown: string, edit: string, now: number) => unknown;
  makeGuard: () => Guard;
  writeFailTo: (fromStarter: boolean, typed: boolean) => "starter" | "drawer";
}

const logic: DraftLogic = new Function(
  `${DRAFT_LOGIC}; return { KEPT_DRAFT, keptDraftKey, unsaved, keptDraftFor, draftToKeep, makeGuard, writeFailTo };`,
)();

const DAY = 86_400_000;
const now = 1_800_000_000_000;

const editor = (): string =>
  renderEditor(formDefinitionSchema.parse(PASTE_FORM.definition), {
    token: "t",
  });

describe("the draft kept in this browser", () => {
  it("is work not yet made only when it has words and differs from what was made or opened", () => {
    expect(logic.unsaved("", "")).toBe(false);
    expect(logic.unsaved("  \n", "")).toBe(false);
    expect(logic.unsaved("# Mine", "")).toBe(true);
    expect(logic.unsaved("# Made", "# Made")).toBe(false);
    expect(logic.unsaved("# Made, changed", "# Made")).toBe(true);
  });

  it("comes back for the same editor: a new talk's for a new talk, an edit's for that edit", () => {
    const fresh = logic.draftToKeep("# Mine", "", now);
    expect(logic.keptDraftFor(fresh, "", now + DAY)).toBe("# Mine");
    expect(logic.keptDraftFor(fresh, "a".repeat(64), now)).toBeNull();
    const edit = logic.draftToKeep("# Edited", "b".repeat(64), now);
    expect(logic.keptDraftFor(edit, "b".repeat(64), now)).toBe("# Edited");
    expect(logic.keptDraftFor(edit, "", now)).toBeNull();
    expect(logic.keptDraftKey("")).toBe(logic.KEPT_DRAFT);
    expect(logic.keptDraftKey("b".repeat(64))).not.toBe(logic.KEPT_DRAFT);
  });

  it("is not brought back when it is old, empty or not a draft at all", () => {
    expect(
      logic.keptDraftFor(
        logic.draftToKeep("# Mine", "", now),
        "",
        now + 31 * DAY,
      ),
    ).toBeNull();
    expect(
      logic.keptDraftFor(logic.draftToKeep("   ", "", now), "", now),
    ).toBeNull();
    expect(logic.keptDraftFor(null, "", now)).toBeNull();
    expect(logic.keptDraftFor("# Mine", "", now)).toBeNull();
    expect(logic.keptDraftFor({ markdown: 3, at: now }, "", now)).toBeNull();
    expect(logic.keptDraftFor({ markdown: "# Mine" }, "", now)).toBeNull();
  });

  it("is kept as it is typed, brought back on load, and asks before leaving unsaved work", () => {
    expect(EDITOR_SCRIPT).toContain("keepDraft()");
    expect(EDITOR_SCRIPT).toContain('addEventListener("pagehide", keepDraft)');
    const leave = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf('addEventListener("beforeunload"'),
    );
    expect(leave.slice(0, 300)).toContain("unsaved(text.value, baseline)");
    expect(EDITOR_SCRIPT).toContain("keptDraftFor(");
  });

  it("says a draft came back, with a way to start over", () => {
    const html = editor();
    expect(html).toContain("data-draft-back");
    expect(html).toContain("data-draft-fresh");
  });

  it("lets no browser fill the outline in from its own memory over the kept draft", () => {
    expect(editor()).toMatch(
      /<textarea name="markdown"[^>]*autocomplete="off"/,
    );
  });
});

describe("Make, pressed twice", () => {
  it("goes once: a second press while the first is on its way does nothing", () => {
    const guard = logic.makeGuard();
    expect(guard.start()).toBe(true);
    expect(guard.busy).toBe(true);
    expect(guard.start()).toBe(false);
    guard.done();
    expect(guard.busy).toBe(false);
    expect(guard.start()).toBe(true);
  });

  it("disables the Make buttons while it goes, and frees them when it fails or the page comes back", () => {
    expect(EDITOR_SCRIPT).toContain("making.start()");
    expect(EDITOR_SCRIPT).toContain("button.disabled = on");
    expect(EDITOR_SCRIPT).toContain('addEventListener("pageshow"');
  });
});

describe("a draft that could not be written", () => {
  it("goes back to the start screen when it was asked for there and nothing was typed since", () => {
    expect(logic.writeFailTo(true, false)).toBe("starter");
    expect(logic.writeFailTo(true, true)).toBe("drawer");
    expect(logic.writeFailTo(false, false)).toBe("drawer");
  });

  it("says why on the start screen, keeping the topic in its field", () => {
    const back = EDITOR_SCRIPT.slice(
      EDITOR_SCRIPT.indexOf("backToStarter = (message)"),
    ).slice(0, 900);
    expect(back).toContain("openStarter()");
    expect(back).toContain("say.textContent = message");
    expect(back).not.toContain("ask.value =");
  });
});

describe("the editor script", () => {
  it("parses", () => {
    expect(() => new Function(EDITOR_SCRIPT)).not.toThrow();
  });
});
