import { escapeHtml } from "@brains/utils/string-utils";
import { sheetClose } from "./modes";

/** Each kind of screen drawn small, for the phone's rows. */
const PICTURES: Readonly<Record<string, string>> = {
  claim:
    '<rect width="64" height="40" fill="#f3e8d0"/><rect x="16" y="9" width="32" height="5" fill="#1d1626"/><rect x="22" y="18" width="20" height="3" fill="#8a7f72"/><circle cx="44" cy="31" r="5" fill="#c9772e"/>',
  context:
    '<rect width="64" height="40" fill="#f3e8d0"/><path d="M0 40V28c14-8 26-8 40-2s18 2 24-2v16z" fill="#7e8f5a"/><rect x="18" y="8" width="28" height="4" fill="#1d1626"/><path d="M10 22v8M14 18v12" stroke="#6b4a2e" stroke-width="3"/>',
  counter:
    '<rect width="64" height="40" fill="#f3e8d0"/><rect x="8" y="8" width="22" height="24" fill="#fffaf0" stroke="#1d1626" stroke-width="1.5"/><rect x="34" y="8" width="22" height="24" fill="#1d1626"/><path d="M28 36c6 3 10 3 16-1" stroke="#c9772e" stroke-width="2" fill="none"/>',
  detail:
    '<rect width="64" height="40" fill="#f3e8d0"/><rect x="14" y="10" width="36" height="22" fill="#e0cda6"/><rect x="10" y="6" width="36" height="22" fill="#fffaf0" stroke="#1d1626" stroke-width="1.5"/><rect x="15" y="12" width="20" height="3" fill="#1d1626"/>',
  clear:
    '<rect width="64" height="40" fill="#f3e8d0"/><path d="M14 30l36-20" stroke="#c9772e" stroke-width="3" stroke-linecap="round"/><circle cx="18" cy="14" r="4" fill="none" stroke="#8a7f72" stroke-dasharray="2 2"/><circle cx="46" cy="28" r="4" fill="none" stroke="#8a7f72" stroke-dasharray="2 2"/>',
};

/** What a screen can do, each in the words a visitor reads it in. */
const KINDS = [
  ["claim", "Plain", "Its pictures go when the next screen comes."],
  [
    "context",
    "Sets the scene",
    "Its pictures stay on behind the screens after it.",
  ],
  ["counter", "Two sides", "It turns over: the back says the other side."],
] as const;

const VIEWS = [
  ["down", "Look down", "The scenery tilts to the ground."],
  ["level", "Look level", "Back to the horizon."],
  ["up", "Look up", "The scenery sinks; the sky opens."],
] as const;

const card = (
  attrs: string,
  name: string,
  words: string,
  picture?: string,
): string =>
  `<button type="button" class="ps-screen__card" ${attrs} aria-pressed="false">${picture ? `<svg class="ps-screen__pic" viewBox="0 0 64 40" aria-hidden="true">${PICTURES[picture] ?? ""}</svg>` : ""}<b>${escapeHtml(name)}</b><small>${escapeHtml(words)}</small></button>`;

/**
 * "Screen": what the screen the caret is in does, named for it, its current
 * settings shown pressed, and what a tap changed said as the stage shows it.
 * The editor's script fills and acts on it.
 */
export function screenPanel(): string {
  const kinds = KINDS.map(([kind, name, words]) =>
    card(`data-screen-kind="${kind}"`, name, words, kind),
  ).join("");
  const views = VIEWS.map(([view, name, words]) =>
    card(`data-screen-view="${view}"`, name, words),
  ).join("");
  return `<div class="ps-editor__pictures ps-editor__effects" id="ps-editor-effects" data-effects hidden>
<p class="ps-screen__name"><span>This screen</span><strong data-screen-name></strong>${sheetClose()}</p>
<p class="ps-screen__say" data-screen-say aria-live="polite" hidden></p>
<div class="ps-screen__cards">${kinds}${card("data-screen-detail", "Detail behind it", "More for whoever opens it; skipped when presenting.", "detail")}${card("data-screen-clear", "Start clean", "Takes every kept picture off as this screen comes.", "clear")}<div class="ps-screen__views">${views}<p class="ps-screen__look" data-screen-look-note hidden></p></div></div>
</div>`;
}

export const SCREEN_CSS = `
.ps-editor__effects { align-items: stretch; }
.ps-screen__name { flex: none; display: grid; align-content: center; gap: 0.2rem; margin: 0; max-width: 11rem; }
.ps-screen__name span { font: 600 0.68rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.07em; text-transform: uppercase;
  color: var(--color-text-muted, #443c54); }
.ps-screen__name strong { font: 700 0.95rem/1.2 var(--font-heading, Georgia, serif); overflow: hidden; text-overflow: ellipsis; }
.ps-screen__cards { flex: 1; min-width: 0; display: flex; gap: 0.45rem; }
.ps-screen__views { display: contents; }
.ps-screen__card { flex: 1 1 0; min-width: 7.5rem; display: grid; align-content: start; gap: 0.25rem; text-align: left; cursor: pointer;
  padding: 0.5rem 0.65rem; border: 2px solid color-mix(in srgb, var(--color-text, #18132a) 25%, transparent); background: transparent; color: inherit; }
.ps-screen__card b { font: 700 0.85rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-screen__card small { font: 500 0.74rem/1.3 var(--font-sans, system-ui, sans-serif); color: var(--color-text-muted, #443c54); }
.ps-screen__card:hover, .ps-screen__card:focus-visible { border-color: var(--color-accent, #b8410c); }
.ps-screen__card[aria-pressed="true"] { border-color: var(--color-accent, #b8410c); background: color-mix(in srgb, var(--color-accent, #b8410c) 12%, transparent); }
.ps-screen__card[aria-pressed="true"] b::after { content: " ✓"; color: var(--color-accent, #b8410c); }
.ps-screen__card:disabled { opacity: 0.45; cursor: default; border-color: color-mix(in srgb, var(--color-text, #18132a) 25%, transparent); }
.ps-screen__card[hidden], .ps-screen__say[hidden], .ps-screen__look[hidden] { display: none; }
.ps-screen__say { margin: 0.6rem 0 0; padding: 0.5rem 0.7rem; border-radius: 0.5rem; background: color-mix(in srgb, var(--color-accent, #b8410c) 12%, transparent);
  font: 600 0.88rem/1.3 var(--font-sans, system-ui, sans-serif); }
.ps-screen__look { grid-column: 1 / -1; margin: 0.4rem 0 0; color: var(--color-text-muted, #443c54); font: 500 0.82rem/1.35 var(--font-sans, system-ui, sans-serif); }
`;

/**
 * The script that runs "Screen" inside the editor's own: it reads and sets
 * the caret's screen through the outline logic and the undoable rewrite.
 */
export const SCREEN_SCRIPT: string = String.raw`
  const screenName = effects?.querySelector("[data-screen-name]");
  const lookNote = effects?.querySelector("[data-screen-look-note]");
  // What runs once a setting is written and played: the stage shows it.
  const screenSet = [];
  // The stages whose own scenery a look moves: the format's, as each says.
  let sceneryStages = null;
  const withScenery = () => {
    if (sceneryStages) return sceneryStages;
    sceneryStages = [];
    for (const tile of form.querySelectorAll("[data-stage-tile]")) {
      const probe = document.createElement("div");
      probe.className = "paperstage";
      probe.dataset.stage = tile.dataset.stageTile;
      probe.hidden = true;
      document.body.append(probe);
      if (getComputedStyle(probe).getPropertyValue("--ps-flats").trim() === "on") sceneryStages.push(tile.textContent.trim());
      probe.remove();
    }
    return sceneryStages;
  };
  // A look moves the stage's scenery and the pictures standing on the screen.
  const hasScenery = () => Boolean(window.paperstage?.hasSet) || standing(text.value, here()).length > 0;
  const fillScreen = () => {
    if (!effects || !screenName) return;
    const settings = screenSettings(text.value, here());
    // The opening has no back, nothing behind it and nothing before it to clear.
    const opening = settings.screen === 0;
    screenName.textContent = settings.label || (opening ? "The opening" : "");
    const role = typeof settings.attrs.role === "string" ? settings.attrs.role : "claim";
    const scenery = hasScenery();
    effects.querySelectorAll(".ps-screen__card").forEach((button) => {
      const kind = button.dataset.screenKind;
      const view = button.dataset.screenView;
      button.hidden = opening && (kind === "counter" || button.hasAttribute("data-screen-detail") || button.hasAttribute("data-screen-clear"));
      button.disabled = Boolean(view) && !scenery;
      const on = kind ? role === kind
        : view ? settings.attrs.view === view
        : button.hasAttribute("data-screen-detail") ? settings.details > 0
        : button.hasAttribute("data-screen-clear") ? settings.attrs.clear === true
        : false;
      button.setAttribute("aria-pressed", String(on));
    });
    if (lookNote) {
      const stages = withScenery();
      lookNote.hidden = scenery;
      lookNote.textContent = "Look moves the pictures on this screen; add one first." +
        (stages.length ? " Or pick a stage with scenery: " + stages.join(", ") + "." : "");
    }
  };
  afterInspect.push(fillScreen);
  effectsToggle?.addEventListener("click", fillScreen);
  effects?.addEventListener("click", (event) => {
    const button = event.target.closest(".ps-screen__card");
    if (!button || button.disabled) return;
    const at = here();
    const was = window.paperstage?.screens?.[screenAt(text.value, at).screen]?.viewIs ?? "level";
    const shown = () => screenSet.forEach((run) => run(button, was));
    const pressed = button.getAttribute("aria-pressed") === "true";
    const kind = button.dataset.screenKind;
    const view = button.dataset.screenView;
    if (button.hasAttribute("data-screen-detail")) {
      const spot = detailSpot(text.value, at);
      const block = "\n\n### More on this\n\nWhat a curious reader opens.";
      return rewrite(text.value.slice(0, spot) + block + text.value.slice(spot), spot + block.length - 28);
    }
    const changes = kind ? { role: kind === "claim" ? null : kind }
      : view ? { view: pressed ? null : view }
      : { clear: pressed ? null : true };
    const done = setScreenAttrs(text.value, at, changes);
    if (!done) return;
    if (kind !== "counter") {
      rewrite(done.text, done.caret);
      return shown();
    }
    // A screen that turns over gets a back to write, unless it has one.
    const body = bodyOf(done.text, screenAt(done.text, done.caret).screen);
    if (BACK_LINE.test(done.text.slice(body.start, body.end))) {
      rewrite(done.text, done.caret);
      return shown();
    }
    let end = body.end;
    while (end > body.start && /\s/.test(done.text[end - 1])) end -= 1;
    const back = "\n\n<!-- .back -->\n\nWhat the other side of this screen says.";
    rewrite(done.text.slice(0, end) + back + done.text.slice(end), end + back.length);
    shown();
  });
`;
