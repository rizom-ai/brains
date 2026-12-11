/**
 * "On this screen": the pictures standing on the caret's screen, under the
 * stage, those an earlier screen keeps on stage among them. Each is picked
 * from there, or taken off this screen.
 */
export function onStageStrip(): string {
  return `<section class="ps-editor__onstage" data-onstage hidden aria-label="On this screen"><span class="ps-onstage__label">On this screen</span><ul data-onstage-list></ul></section>`;
}

export const ONSTAGE_CSS = `
.ps-editor__onstage { grid-area: layers; display: flex; align-items: center; gap: 0.6rem; min-width: 0;
  padding: 0.45rem 0.8rem; border-top: 2px solid var(--color-text, #18132a); background: var(--color-bg, #f4ede0); }
.ps-editor__onstage[hidden] { display: none; }
.ps-onstage__label { flex: none; font: 600 0.68rem/1.2 var(--font-sans, system-ui, sans-serif); letter-spacing: 0.07em;
  text-transform: uppercase; color: var(--color-text-muted, #443c54); }
.ps-editor__onstage ul { display: flex; gap: 0.45rem; margin: 0; padding: 0; list-style: none; overflow-x: auto; min-width: 0; }
.ps-editor__onstage li { flex: none; display: flex; align-items: stretch; border: 2px solid transparent;
  background: var(--color-bg-muted, #ebe2cb); }
.ps-editor__onstage li.is-kept { background: transparent; border: 2px dashed color-mix(in srgb, var(--color-text, #18132a) 40%, transparent); }
.ps-editor__onstage li.is-picked { border: 2px solid var(--color-accent, #b8410c); }
.ps-onstage__pick { display: flex; align-items: center; gap: 0.4rem; border: 0; background: none; color: inherit; cursor: pointer;
  padding: 0.2rem 0.3rem 0.2rem 0.25rem; font: 600 0.78rem/1.2 var(--font-sans, system-ui, sans-serif); max-width: 14rem; }
.ps-onstage__pick img { width: 1.8rem; height: 1.3rem; object-fit: contain; flex: none; }
.ps-onstage__pick span { min-width: 4rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ps-onstage__pick small { flex: none; font-weight: 500; color: var(--color-text-muted, #443c54); white-space: nowrap; }
.ps-onstage__off { border: 0; background: none; color: var(--color-accent, #b8410c); cursor: pointer; padding: 0 0.45rem;
  font: 700 1rem/1 var(--font-sans, system-ui, sans-serif); }
`;

/**
 * The script that runs the strip inside the editor's own, after "This
 * picture": it uses the editor's outline field and undoable rewrite, and the
 * inspector's picking.
 */
export const ONSTAGE_SCRIPT: string = String.raw`
  const strip = form.querySelector("[data-onstage]");
  const stripList = strip?.querySelector("[data-onstage-list]");
  let stripItems = [];
  let stripShown = "";
  const keptFrom = (from) => {
    const label = window.paperstage?.screens?.[from]?.label;
    return from === 0 ? "Kept from the title" : label ? "Kept from “" + label + "”" : "Kept from screen " + from;
  };
  const fillStrip = () => {
    if (!strip || !stripList) return;
    stripItems = standing(text.value, here());
    // Each shown as the stage shows it: a new stage, or a drawing come in,
    // shows again, once the stage plays in it, as a flat one takes its colors.
    const played = stage.querySelector(".paperstage");
    const thumbs = stripItems.map((item) => thumbOf(item.src));
    const look = played ? getComputedStyle(played) : null;
    const tones = look ? [look.getPropertyValue("--ps-stage"), look.getPropertyValue("--ps-paper"), look.getPropertyValue("--ps-ink")] : [];
    const shown = JSON.stringify([stripItems, picked && picked.start, thumbs, tones]);
    if (shown === stripShown) return;
    stripShown = shown;
    strip.hidden = stripItems.length === 0;
    stripList.replaceChildren(
      ...stripItems.map((item, index) => {
        const row = document.createElement("li");
        if (item.from !== null) row.classList.add("is-kept");
        if (picked && picked.start === item.start) row.classList.add("is-picked");
        const pick = document.createElement("button");
        pick.type = "button";
        pick.className = "ps-onstage__pick";
        pick.dataset.onstagePick = String(index);
        const address = thumbs[index];
        if (address) {
          const thumb = document.createElement("img");
          thumb.src = address;
          thumb.alt = "";
          pick.append(thumb);
        }
        const name = document.createElement("span");
        name.textContent = item.alt || item.src || "A picture";
        pick.append(name);
        // When it is there, as a phone's chip says it.
        const when = document.createElement("em");
        when.className = "ps-onstage__when";
        const beat = Number(readActor(text.value.slice(item.start, item.end)).beat) || 0;
        when.textContent = item.from !== null ? "Kept from " + String(item.from).padStart(2, "0") : beat > 0 ? "On press " + beat : "From the start";
        pick.append(when);
        if (item.from !== null) {
          const note = document.createElement("small");
          note.textContent = "kept";
          pick.title = keptFrom(item.from);
          pick.append(note);
        }
        const off = document.createElement("button");
        off.type = "button";
        off.className = "ps-onstage__off";
        off.dataset.onstageOff = String(index);
        off.textContent = "×";
        off.title = "Take it off this screen";
        off.setAttribute("aria-label", off.title);
        row.append(pick, off);
        return row;
      }),
    );
    inkFlat(stripList, played);
  };
  afterInspect.push(fillStrip);
  stripList?.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const off = button.dataset.onstageOff;
    const item = stripItems[Number(off ?? button.dataset.onstagePick)];
    if (!item) return;
    if (off !== undefined) {
      const done = takeOff(text.value, here(), item);
      rewrite(done.text, done.caret);
      return;
    }
    placeCaret(item.end - 3);
    if (!coarse) text.focus({ preventScroll: true });
    reveal(item.start);
    inspect();
  });
`;
