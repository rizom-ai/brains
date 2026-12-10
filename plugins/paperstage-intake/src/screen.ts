import { escapeHtml } from "@brains/utils/string-utils";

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

const card = (attrs: string, name: string, words: string): string =>
  `<button type="button" class="ps-screen__card" ${attrs} aria-pressed="false"><b>${escapeHtml(name)}</b><small>${escapeHtml(words)}</small></button>`;

/**
 * "Screen": what the screen the caret is in does, named for it, its current
 * settings shown pressed. The editor's script fills and acts on it.
 */
export function screenPanel(): string {
  const kinds = KINDS.map(([kind, name, words]) =>
    card(`data-screen-kind="${kind}"`, name, words),
  ).join("");
  const views = VIEWS.map(([view, name, words]) =>
    card(`data-screen-view="${view}"`, name, words),
  ).join("");
  return `<div class="ps-editor__pictures ps-editor__effects" id="ps-editor-effects" data-effects hidden>
<p class="ps-screen__name"><span>This screen</span><strong data-screen-name></strong></p>
<div class="ps-screen__cards">${kinds}${card("data-screen-detail", "Detail behind it", "More for whoever opens it; skipped when presenting.")}${card("data-screen-clear", "Start clean", "Takes every kept picture off as this screen comes.")}${views}</div>
</div>`;
}

export const SCREEN_CSS = `
.ps-editor__effects { align-items: stretch; }
.ps-screen__name { flex: none; display: grid; align-content: center; gap: 0.2rem; margin: 0; max-width: 11rem; }
.ps-screen__name span { font: 600 0.68rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.07em; text-transform: uppercase;
  color: var(--color-text-muted, #443c54); }
.ps-screen__name strong { font: 700 0.95rem/1.2 var(--font-heading, Georgia, serif); overflow: hidden; text-overflow: ellipsis; }
.ps-screen__cards { flex: 1; min-width: 0; display: flex; gap: 0.45rem; }
.ps-screen__card { flex: 1 1 0; min-width: 7.5rem; display: grid; align-content: start; gap: 0.25rem; text-align: left; cursor: pointer;
  padding: 0.5rem 0.65rem; border: 2px solid color-mix(in srgb, var(--color-text, #18132a) 25%, transparent); background: transparent; color: inherit; }
.ps-screen__card b { font: 700 0.85rem/1.2 var(--font-sans, system-ui, sans-serif); }
.ps-screen__card small { font: 500 0.74rem/1.3 var(--font-sans, system-ui, sans-serif); color: var(--color-text-muted, #443c54); }
.ps-screen__card:hover, .ps-screen__card:focus-visible { border-color: var(--color-accent, #b8410c); }
.ps-screen__card[aria-pressed="true"] { border-color: var(--color-accent, #b8410c); background: color-mix(in srgb, var(--color-accent, #b8410c) 12%, transparent); }
.ps-screen__card[aria-pressed="true"] b::after { content: " ✓"; color: var(--color-accent, #b8410c); }
.ps-screen__card:disabled { opacity: 0.45; cursor: default; border-color: color-mix(in srgb, var(--color-text, #18132a) 25%, transparent); }
@media (max-width: 760px) {
  .ps-editor__effects { display: grid; gap: 0.6rem; }
  .ps-screen__name { max-width: none; }
  .ps-screen__cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .ps-screen__card { min-width: 0; }
}
`;

/**
 * The script that runs "Screen" inside the editor's own: it reads and sets
 * the caret's screen through the outline logic and the undoable rewrite.
 */
export const SCREEN_SCRIPT: string = String.raw`
  const screenName = effects?.querySelector("[data-screen-name]");
  const fillScreen = () => {
    if (!effects || !screenName) return;
    const settings = screenSettings(text.value, here());
    const title = settings.screen === 0;
    screenName.textContent = title ? "Put the caret under a ## heading" : settings.label;
    const role = typeof settings.attrs.role === "string" ? settings.attrs.role : "claim";
    effects.querySelectorAll(".ps-screen__card").forEach((button) => {
      button.disabled = title;
      const kind = button.dataset.screenKind;
      const view = button.dataset.screenView;
      const on = kind ? role === kind
        : view ? settings.attrs.view === view
        : button.hasAttribute("data-screen-clear") ? settings.attrs.clear === true
        : false;
      button.setAttribute("aria-pressed", String(!title && on));
    });
  };
  afterInspect.push(fillScreen);
  effectsToggle?.addEventListener("click", fillScreen);
  effects?.addEventListener("click", (event) => {
    const button = event.target.closest(".ps-screen__card");
    if (!button || button.disabled) return;
    const at = here();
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
    if (kind !== "counter") return rewrite(done.text, done.caret);
    // A screen that turns over gets a back to write, unless it has one.
    const body = bodyOf(done.text, screenAt(done.text, done.caret).screen);
    if (BACK_LINE.test(done.text.slice(body.start, body.end))) return rewrite(done.text, done.caret);
    let end = body.end;
    while (end > body.start && /\s/.test(done.text[end - 1])) end -= 1;
    const back = "\n\n<!-- .back -->\n\nWhat the other side of this screen says.";
    rewrite(done.text.slice(0, end) + back + done.text.slice(end), end + back.length);
  });
`;
