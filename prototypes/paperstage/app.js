import { parsePaperstage } from "./parse.js";
import { renderMarkdown } from "./markdown.js";
import { Paperstage, toggleTheme } from "./paperstage.js";

const app = document.getElementById("app");
const params = new URLSearchParams(location.search);
const src = params.get("src");
const PASTE_KEY = "paperstage-paste";

const CONTENTS = [
  {
    src: "showcase.md",
    label: "How a brain works",
    note: "the showcase, with cut-outs",
  },
  {
    src: "showcase-lantern.md",
    label: "How a brain works, the lantern version",
    note: "the first Rizom theatre, kept as approved on 2026-12-05",
  },
  {
    src: "local/pitch-paperstage.md",
    label: "Rizom pitch, as a paperstage",
    note: "local only",
  },
  {
    src: "local/rizom-pitch-deck.md",
    label: "Rizom pitch, as a deck",
    note: "local only",
    deck: true,
  },
];

async function load(source) {
  if (source === "paste") return sessionStorage.getItem(PASTE_KEY) ?? "";
  const response = await fetch(source);
  if (!response.ok) throw new Error(`${source}: ${response.status}`);
  return response.text();
}

function picker() {
  const links = CONTENTS.map(
    (c) =>
      `<li><a href="?src=${encodeURIComponent(c.src)}${c.deck ? "&view=deck" : ""}">${c.label}</a> — ${c.note}</li>`,
  ).join("");
  app.innerHTML = `
    <div class="picker">
      <h1>Paperstage</h1>
      <p>Presentations in layers. Screens slide aside, fold to the edge, turn over and open onto detail; cut-outs drop, hinge and stomp.</p>
      <ul>${links}</ul>
      <h2>Try your own</h2>
      <form id="paste">
        <textarea name="markdown" spellcheck="false" placeholder="# Title&#10;&#10;Opening line.&#10;&#10;## First screen&#10;..."></textarea>
        <p><button type="submit">Show the paperstage</button> <label>or open a file <input type="file" accept=".md,text/markdown,text/plain" /></label></p>
      </form>
      <h2>The format</h2>
      <table>
        <tr><td>Frontmatter <code>stage: paper</code></td><td>What it is dressed in: <code>paper</code> (lamp-lit paper), <code>night</code> (a dark room, an amber lamp), <code>site</code> (the site's own colours) or <code>rizom</code> (a dark theatre: one lamp that follows what just came on, flats and wings with an amber rim).</td></tr>
        <tr><td>Frontmatter <code>backdrop: ridges</code></td><td>Behind the curtain's title: <code>ridges</code>, <code>curtain</code> (the striped hikimaku, drawn aside to open; the default on <code>rizom</code>), <code>none</code>, or an image.</td></tr>
        <tr><td><code>&lt;!-- .screen: view="down" --&gt;</code></td><td>Where the stage looks: <code>down</code> into the ground, <code>level</code>, or <code>up</code> into the sky. The scenery and players move; the words stay. Holds until a later screen names another.</td></tr>
        <tr><td><code>depth="back"</code> on a part</td><td>Its plane: <code>back</code>, <code>middle</code> (the default) or <code>front</code>. A layer stands behind every layer of a nearer plane, whatever order they came on in.</td></tr>
        <tr><td><code>&lt;!-- .thread: from="notes" to="team" --&gt;</code></td><td>A line drawn between two named layers, growing stroke by stroke; a layer itself (<code>id</code>, <code>beat</code>, <code>keep</code>, <code>.remove</code>), shown only while both ends stand.</td></tr>
        <tr><td>Body before the first <code>##</code></td><td>The front curtain.</td></tr>
        <tr><td><code>##</code></td><td>A screen on the main path.</td></tr>
        <tr><td><code>###</code></td><td>A detail screen behind it, opened with ↓.</td></tr>
        <tr><td><code>&lt;!-- .screen: role="context" --&gt;</code></td><td>Stays on stage: folds to the edge, or <code>move="stay"</code> stays in place until a screen with <code>clear</code>.</td></tr>
        <tr><td><code>&lt;!-- .screen: role="counter" --&gt;</code></td><td>Turns over; <code>&lt;!-- .back --&gt;</code> starts the back.</td></tr>
        <tr><td><code>&lt;!-- .place: right beat="1" --&gt;</code></td><td>The text after it sits at a named anchor and comes in on a beat.</td></tr>
        <tr><td><code>&lt;!-- .actor: src="foot.svg" place="top" size="l" enter="stomp" beat="1" leave="2" --&gt;</code></td><td>A cut-out. Moves: drop, pop, slide-left, slide-right, rise, hinge, stomp, wobble, grow, peel, squash, fade, raise, turn.</td></tr>
        <tr><td><code>&lt;!-- .screen: id="files" --&gt;</code></td><td>Names a screen; otherwise it is named after its heading.</td></tr>
        <tr><td><code>&lt;!-- .recall: files --&gt;</code></td><td>Brings the named screen back to the front for one step.</td></tr>
        <tr><td><code>&lt;!-- .actor: id="head" … --&gt;</code> and <code>on="head"</code></td><td>An actor inside another, moving with it; the other may stand from an earlier screen (a puppet's arm swapped for a raised one).</td></tr>
        <tr><td><code>&gt; note:</code></td><td>Speaker notes, never shown.</td></tr>
      </table>
      <p>Keys: → space next · ← back · ↓ detail · ↑ Esc close · 0–9 jump · p present · t theme · f full screen. Touch: swipe.</p>
    </div>`;

  const form = document.getElementById("paste");
  const show = (text) => {
    sessionStorage.setItem(PASTE_KEY, text);
    location.search = "?src=paste";
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    show(form.markdown.value);
  });
  form
    .querySelector("input[type=file]")
    .addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (file) show(await file.text());
    });
}

function deck(markdown) {
  const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  const slides = [];
  let current = [];
  let fenced = false;
  for (const line of body.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    if (!fenced && /^---\s*$/.test(line)) {
      slides.push(current.join("\n"));
      current = [];
    } else current.push(line);
  }
  slides.push(current.join("\n"));
  const cleaned = slides.filter((s) => s.trim());

  let index = Math.max(0, Number(location.hash.slice(1)) - 1 || 0);
  document.body.classList.add("on-stage");
  const show = () => {
    index = Math.max(0, Math.min(cleaned.length - 1, index));
    app.innerHTML = `<div class="deck"><div class="slide">${renderMarkdown(cleaned[index])}</div></div><div class="deck-count">${index + 1} / ${cleaned.length}</div>`;
    history.replaceState(null, "", `#${index + 1}`);
  };
  document.addEventListener("keydown", (event) => {
    if (["ArrowRight", " ", "PageDown"].includes(event.key)) index++;
    else if (["ArrowLeft", "PageUp"].includes(event.key)) index--;
    else if (event.key === "t") toggleTheme();
    else return;
    event.preventDefault();
    show();
  });
  show();
}

async function main() {
  if (!src) return picker();
  let markdown;
  try {
    markdown = await load(src);
  } catch (error) {
    app.innerHTML = `<div class="picker"><h1>Not found</h1><p>${String(error.message).replace(/</g, "&lt;")}</p><p><a href="./">Back</a></p></div>`;
    return;
  }
  if (params.get("view") === "deck") return deck(markdown);

  const model = parsePaperstage(markdown);
  if (model.warnings.length)
    console.warn("Paperstage warnings:\n" + model.warnings.join("\n"));
  document.body.classList.add("on-stage");
  const base =
    src === "paste" ? location.href : new URL(src, location.href).href;
  const paperstage = new Paperstage(app, model, {
    base,
    mode: params.get("mode") === "present" ? "present" : "reading",
    stage: params.get("stage") ?? undefined,
    backdrop: params.get("backdrop") ?? undefined,
  });
  paperstage.start(decodeURIComponent(location.hash.slice(1)));
  window.paperstage = paperstage;
}

main();
