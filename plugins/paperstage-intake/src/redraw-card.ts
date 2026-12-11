import {
  INKED_PATH,
  ONE_INK_STAGES,
  PAPERSTAGE_STAGES,
  drawFamily,
} from "@brains/paperstage-format";
import { DRAW_PATH } from "./draw";
import { DRAWINGS_PATH, REDRAW_PATH } from "./redraw";

/** The family each stage's pictures are drawn in, for the editor's script; any other is cut paper. */
const PICTURE_FAMILIES: Readonly<Record<string, string>> = Object.fromEntries(
  PAPERSTAGE_STAGES.map((stage) => [stage, drawFamily(stage)]),
);

/**
 * The card under the stages in How it looks: shown when the talk's pictures
 * are in another family than the stage just picked.
 */
export function redrawCard(): string {
  return `<div class="ps-redraw" data-redraw hidden role="status"><p class="ps-redraw__say" data-redraw-say></p><div class="ps-redraw__acts"><button type="button" class="ps-redraw__go" data-redraw-go></button><button type="button" class="ps-redraw__keep" data-redraw-keep>Keep them</button></div></div>`;
}

export const REDRAW_CSS: string = `
.ps-redraw { margin: 0.6rem 0 0.2rem; padding: 0.7rem 0.8rem; border-radius: 0.75rem;
  background: color-mix(in srgb, var(--color-brand, #c45a08) 10%, var(--color-bg-card, #fffdf8));
  border: 1px solid color-mix(in srgb, var(--color-brand, #c45a08) 30%, transparent); }
.ps-redraw[hidden] { display: none; }
.ps-redraw__say { margin: 0 0 0.55rem; font-size: 0.9rem; font-weight: 600; }
.ps-redraw__acts { display: flex; flex-wrap: wrap; gap: 0.45rem; }
.ps-redraw__acts[hidden] { display: none; }
.ps-redraw__go, .ps-redraw__keep { font: 600 0.85rem/1 var(--font-sans, system-ui, sans-serif); padding: 0.55rem 0.9rem;
  border-radius: 999px; cursor: pointer; border: 1px solid var(--color-brand, #c45a08); }
.ps-redraw__go { background: var(--color-brand, #c45a08); color: #fff; }
.ps-redraw__keep { background: transparent; color: var(--color-brand, #c45a08); }
`;

/**
 * The editor's side of drawing a talk's pictures in another family: it
 * reads which family each picture is in and the drawings it has, shows
 * every picture in the stage's family where it has a drawing, and offers
 * to draw the rest. Runs inside the editor's script, after the modes, so
 * it shares its outline, its stage and its email gate.
 */
/**
 * The family of each stage's pictures, and the pictures a stage shows, early
 * in the editor's script: it plays before the rest is set up. The stage, the
 * strip under it and picking a picture on it all use the same pictures.
 */
export const REDRAW_LOGIC: string = `
  const PICTURE_FAMILIES = ${JSON.stringify(PICTURE_FAMILIES)};
  const familyOf = (look) => PICTURE_FAMILIES[look] ?? "cut-paper";
  // A one-ink stage's pictures come already in its ink, from the brain.
  const ONE_INK = ${JSON.stringify(ONE_INK_STAGES)};
  // What a stage shows for each picture: the built-in pieces in its art; on
  // one ink a served picture inked by the brain; elsewhere a picture's
  // drawing in the stage's family, where it has one.
  const picturesFor = (look, pieces, served, families, cutout) => {
    const oneInk = ONE_INK.includes(look);
    const family = familyOf(look);
    const images = Object.fromEntries(pieces.map((id) => [id, cutout(look, id)]));
    for (const [id, address] of Object.entries(served))
      images[id] = oneInk ? "${INKED_PATH}/" + look + "/" + id + ".webp" : address;
    if (oneInk) return images;
    for (const id of Object.keys(images)) {
      const drawing = families[id]?.drawings?.[family];
      if (drawing) images[id] = drawing;
    }
    return images;
  };
`;

export const REDRAW_SCRIPT: string = `
  const FAMILY_IS = { "cut-paper": "cut paper", print: "prints", flat: "flat" };
  const FAMILY_AS = { "cut-paper": "cut paper", print: "prints", flat: "flat" };
  const ACTOR_SRC = /<!--\\s*\\.actor\\b[^>]*?\\bsrc="([^"]+)"/g;
  const outlineIds = () => [...new Set([...text.value.matchAll(ACTOR_SRC)].map((match) => match[1]))];
  const redrawCard = form.querySelector("[data-redraw]");
  const redrawSay = redrawCard?.querySelector("[data-redraw-say]");
  const redrawActs = redrawCard?.querySelector(".ps-redraw__acts");
  const redrawGo = redrawCard?.querySelector("[data-redraw-go]");
  const redrawKeep = redrawCard?.querySelector("[data-redraw-keep]");
  // The families kept as they are, for this visit.
  const kept = new Set();
  let redrawing = null;
  const asked = new Set();
  // Which family each picture of the outline is in, and its drawings.
  const readFamilies = () => {
    const ids = outlineIds().filter((id) => !asked.has(id));
    if (ids.length === 0) return Promise.resolve();
    ids.forEach((id) => asked.add(id));
    return fetch("${DRAWINGS_PATH}?ids=" + ids.map(encodeURIComponent).join(","), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : { pieces: {} }))
      .then(({ pieces }) => {
        Object.assign(families, pieces);
        if (Object.keys(pieces).length > 0) play();
        else showRedraw();
      })
      .catch(() => ids.forEach((id) => asked.delete(id)));
  };
  const needing = (family) =>
    outlineIds().filter((id) => families[id] && families[id].family !== family && !families[id].drawings[family]);
  const showRedraw = () => {
    if (!redrawCard) return;
    if (redrawing) return;
    const look = named();
    const family = familyOf(look);
    const ids = ONE_INK.includes(look) || kept.has(family) ? [] : needing(family);
    redrawCard.hidden = ids.length === 0;
    if (ids.length === 0) return;
    const from = [...new Set(ids.map((id) => families[id].family))];
    const n = ids.length;
    const what = from.length === 1 ? FAMILY_IS[from[0]] : "in other styles";
    redrawSay.textContent = n + (n === 1 ? " picture is " : " pictures are ") + what;
    redrawGo.textContent = "Draw " + n + " as " + FAMILY_AS[family];
    redrawActs.hidden = false;
  };
  const redrawTell = (say) => {
    redrawSay.textContent = say;
    redrawActs.hidden = true;
    redrawCard.hidden = false;
  };
  const drawingArrived = (family, from, url) => {
    if (families[from]) families[from].drawings[family] = url;
    play();
  };
  // Asks while the job is alive (WAIT_LOGIC): a queue of visitors' drawings
  // can keep a redraw waiting for its turn for minutes.
  const waitDrawing = (id, since) =>
    new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => fetch("${DRAW_PATH}/" + id, { cache: "no-store" }))
      .then(
        (response) => (response.ok ? response.json() : { status: "failed" }),
        () => ({ status: "offline" }),
      )
      .then((answer) => {
        if (answer.status === "drawn") return answer.url;
        if (answer.status === "failed" || Date.now() - since > WAIT_LIMIT_MS) return null;
        return waitDrawing(id, since);
      })
      .catch(() => null);
  const redraw = (family) => {
    const ids = needing(family);
    if (ids.length === 0) return showRedraw();
    redrawing = family;
    redrawTell("Drawing " + ids.length + " as " + FAMILY_AS[family] + "…");
    fetch("${REDRAW_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ids, family, stage: named() }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (!ok && answer.error === "email-needed") {
          redrawing = null;
          redrawCard.hidden = true;
          pendingRedraw = family;
          openSheet(drawer);
          return askEmail();
        }
        if (!ok) {
          redrawing = null;
          return redrawTell(DRAW_SAYS[answer.error] ?? DRAW_SAYS.failed);
        }
        const coming = answer.drawings.filter((one) => one.status === "drawing");
        answer.drawings.filter((one) => one.status === "drawn").forEach((one) => drawingArrived(family, one.from, one.url));
        let done = 0;
        let failed = 0;
        const total = coming.length;
        const progress = () => {
          if (redrawing === family && total > 0) redrawTell("Drawing " + total + " as " + FAMILY_AS[family] + "… " + done + " of " + total + " done");
        };
        progress();
        return Promise.all(
          coming.map((one) =>
            waitDrawing(one.id, Date.now()).then((url) => {
              done += 1;
              if (url) drawingArrived(family, one.from, url);
              else failed += 1;
              progress();
            }),
          ),
        ).then(() => {
          redrawing = null;
          if (answer.stopped) return redrawTell(DRAW_SAYS[answer.stopped] ?? DRAW_SAYS.failed);
          if (failed > 0) return redrawTell(failed === 1 ? DRAW_SAYS.failed : failed + " didn't work; they aren't counted. Try again.");
          showRedraw();
        });
      })
      .catch(() => {
        redrawing = null;
        redrawTell(DRAW_SAYS.failed);
      });
  };
  redrawGo?.addEventListener("click", () => redraw(familyOf(named())));
  redrawKeep?.addEventListener("click", () => {
    kept.add(familyOf(named()));
    showRedraw();
  });
  onVerified.push(() => {
    if (!pendingRedraw) return;
    const family = pendingRedraw;
    pendingRedraw = null;
    redraw(family);
  });
  afterPlay.push(() => {
    readFamilies();
    showRedraw();
  });
`;
