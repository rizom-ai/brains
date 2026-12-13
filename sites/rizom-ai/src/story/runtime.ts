/**
 * The story pages' runtime: the reading line decides the current chapter,
 * which sets the drawing's stage and lights the reading thread. The pure
 * function is exported for tests and inlined into the shipped script, so
 * there is one source for the reading line.
 */
import { ASK_ROOM_SCRIPT } from "@brains/site-atlas";

/** The index of the last chapter whose top has passed the reading line, clamped to the stages a drawing has. */
export function currentChapter(
  tops: readonly number[],
  line: number,
  stageCount: number = Number.POSITIVE_INFINITY,
): number {
  const passed = tops.reduce(
    (current, top, i) => (top <= line ? i : current),
    0,
  );
  return Math.min(passed, Math.max(0, stageCount - 1));
}

/**
 * Where the reading line falls: 45% down the viewport beside the drawing, or
 * just under the drawing's strip where the stylesheet stacks it above the
 * chapters (`--strip` on the figure), so a chapter that lands at the strip's
 * bottom is the one being read. Inlined into the shipped script, so it names
 * nothing from this module.
 */
export function readingLine(
  viewportHeight: number,
  stripBottom: number | null,
): number {
  const beside = 0.45;
  return stripBottom === null ? viewportHeight * beside : stripBottom + 1;
}

export const storyRuntimeScript: string =
  ASK_ROOM_SCRIPT +
  `(function () {
  ${currentChapter.toString()}
  ${readingLine.toString()}
  function init() {
    var story = document.querySelector(".story");
    if (!story) return;
    var chapters = Array.prototype.slice.call(story.querySelectorAll(".chapter"));
    if (!chapters.length) return;
    var figure = story.querySelector(".figure");
    var stageCount = figure ? Number(figure.dataset.stages || chapters.length) : chapters.length;
    var rail = document.querySelector(".rail");
    var railNodes = [];
    var railRoot, railSpark, railSvg;
    if (rail) {
      railSvg = rail.querySelector(".rail__svg");
      railRoot = rail.querySelector(".rail__root");
      railSpark = rail.querySelector(".rail__spark");
      var list = rail.querySelector(".rail__nodes");
      chapters.forEach(function (chapter, i) {
        if (!chapter.id) chapter.id = "chapter-" + (i + 1);
        var name = chapter.querySelector(".eyebrow") || chapter.querySelector("h2, h1");
        var text = chapter.dataset.title || (name ? name.textContent.trim() : "");
        var li = document.createElement("li");
        li.className = "rail__node";
        li.innerHTML = '<a href="#' + chapter.id + '"><span class="rail__dot"></span><span class="rail__name"></span></a>';
        li.querySelector(".rail__name").textContent = text || "Top";
        list.appendChild(li);
        railNodes.push(li);
      });
    }
    var railLength = railRoot ? railRoot.getTotalLength() : 0;
    function railPoint(t) {
      return railRoot.getPointAtLength(Math.min(1, Math.max(0, t)) * railLength);
    }
    function placeRail() {
      if (!rail) return;
      var box = railSvg.viewBox.baseVal, rect = railSvg.getBoundingClientRect();
      var max = document.documentElement.scrollHeight - innerHeight;
      chapters.forEach(function (chapter, i) {
        var t = max > 0 ? (chapter.getBoundingClientRect().top + scrollY - readingLine(innerHeight, null)) / max : 0;
        var p = railPoint(t);
        railNodes[i].style.left = (p.x / box.width) * rect.width + "px";
        railNodes[i].style.top = (p.y / box.height) * rect.height + "px";
      });
    }
    function stripBottom(forReading) {
      if (!figure) return null;
      var style = getComputedStyle(figure);
      if (!style.getPropertyValue("--strip").trim()) return null;
      // A compact drawing gives some of its track back as margin. The stage
      // threshold stays put, but controls only have to clear the visible strip.
      var reserved = forReading ? parseFloat(style.marginBottom) || 0 : 0;
      return figure.getBoundingClientRect().bottom + reserved;
    }
    var drawing = figure && figure.querySelector(".o-box");
    // The drawing is aria-hidden. Its two page labels repeat the actual
    // disclosure titles, so edits to the evidence can't leave stale artwork.
    if (drawing) {
      var sources = story.querySelectorAll("#answers .excerpt > summary");
      drawing.querySelectorAll("[data-excerpt-label]").forEach(function (label) {
        var source = sources[Number(label.dataset.excerptLabel)];
        if (!source) return;
        var title = source.textContent.trim();
        label.textContent = title.length > 14 ? title.slice(0, 13) + "…" : title;
      });
    }
    // On wide screens only, repeat the selected capture inside the drawing.
    // Keep the radios, captions and accessible original in the reading order.
    var review = story.querySelector(".studio-review");
    if (drawing && review) {
      var mirror = document.createElement("div");
      mirror.className = "studio-mirror";
      drawing.appendChild(mirror);
      var showView = function (control) {
        var panel = control && document.getElementById(control.getAttribute("aria-controls"));
        var image = panel && panel.querySelector("img");
        if (!image) return;
        mirror.dataset.view = control.labels[0]?.textContent.trim() || "";
        mirror.replaceChildren(image.cloneNode(false));
      };
      showView(review.querySelector("input:checked"));
      review.addEventListener("change", function (event) { showView(event.target); });
      review.addEventListener("click", function (event) {
        if (!event.target.matches("input")) return;
        // A phone can fit the controls but leave the changed note entirely
        // below the fold. Keep the selector above the image, even on a
        // short screen where the caption itself still needs scrolling.
        if (!mirror.firstElementChild?.offsetWidth && readingChapter.contains(review)) {
          var rect = review.getBoundingClientRect();
          var top = stripBottom() ?? (bar ? bar.getBoundingClientRect().bottom : 0);
          if (rect.top < top || rect.bottom > innerHeight) {
            review.scrollIntoView({ block: "start", behavior: "instant" });
          }
        } else if (!readingChapter.contains(review)) {
          review.closest(".chapter").scrollIntoView({ block: "start", behavior: "instant" });
        }
      });
    }
    var readingChapter;
    function caption() {
      if (!drawing || !readingChapter) return;
      var summary = readingChapter.querySelector("details.excerpt[open] > summary");
      if (summary) drawing.dataset.excerpt = summary.textContent.trim();
      else delete drawing.dataset.excerpt;
    }
    function read() {
      var line = readingLine(innerHeight, stripBottom(true));
      var tops = chapters.map(function (chapter) { return chapter.getBoundingClientRect().top; });
      var current = currentChapter(tops, line);
      var stage = currentChapter(tops, line, stageCount);
      if (figure && figure.dataset.stage !== String(stage)) figure.dataset.stage = String(stage);
      if (readingChapter !== chapters[current]) {
        readingChapter = chapters[current];
        caption();
      }
      chapters.forEach(function (chapter, i) { chapter.classList.toggle("is-current", i === current); });
      // A chapter that lights the network keeps the live drawing in view while it is read.
      story.classList.toggle("is-asked", !!(chapters[current] && chapters[current].hasAttribute("data-lights-network")));
      if (!rail) return;
      var max = document.documentElement.scrollHeight - innerHeight;
      var progress = max > 0 ? Math.min(1, scrollY / max) : 0;
      rail.style.setProperty("--read", progress.toFixed(4));
      var tip = railPoint(progress);
      railSpark.setAttribute("cx", tip.x);
      railSpark.setAttribute("cy", tip.y);
      railNodes.forEach(function (node, i) {
        node.classList.toggle("is-passed", i < current);
        if (node.classList.contains("is-current") !== (i === current)) {
          node.classList.toggle("is-current", i === current);
          if (i === current) node.firstElementChild.setAttribute("aria-current", "location");
          else node.firstElementChild.removeAttribute("aria-current");
        }
      });
    }
    // A wrapping navigation row changes both the sticky strip and the
    // landing position of chapter links. Measure it before the first read.
    var bar = document.querySelector(".bar");
    function layout() {
      if (bar) document.documentElement.style.setProperty("--bar-height", bar.getBoundingClientRect().height + "px");
      placeRail();
      read();
    }
    layout();
    if (typeof ResizeObserver !== "undefined") {
      var sizes = new ResizeObserver(layout);
      if (bar) sizes.observe(bar);
      // Opening evidence and changes to font metrics move later chapters.
      var words = story.querySelector(".chapters");
      if (words) sizes.observe(words);
    }
    // A sibling closing can lift the open note behind the sticky drawing.
    // Only move if the excerpt no longer fits in the visible reading area.
    story.addEventListener("toggle", function (event) {
      var note = event.target;
      if (!note.matches("details.excerpt")) return;
      caption();
      // A disclosure already open in the HTML also fires toggle on load.
      // Don't pull a visitor away from the opening or a deep link.
      if (note.open && readingChapter.contains(note)) {
        var top = stripBottom() ?? (bar ? bar.getBoundingClientRect().bottom : 0);
        // A summary behind sticky content is technically in the viewport,
        // so the browser may do nothing with block:nearest. Honor its margin.
        var obscured = note.getBoundingClientRect().top < top;
        note.scrollIntoView({ block: obscured ? "start" : "nearest", behavior: "instant" });
      }
    }, true);
    addEventListener("scroll", read, { passive: true });
    addEventListener("resize", layout);
    addEventListener("load", layout);
  }
  // The homepage's drawings listen to the Ask room: an answer's sources name
  // the brains whose published memory they came from (the room matches them
  // to the opening's dots, keyed by brain, and tells the page), and those
  // brains light in every drawing while the rest dim. A source the room
  // matched to no brain is this brain's own and lights the center. Pointing
  // works both ways: a listed source lights its brain, a brain flags its
  // listed sources. Leads, the lending of the drawing to a phone's open
  // conversation and the tap on a lit dot are the room's.
  function listen() {
    // The opening draws the network, and a chapter may draw it again beside
    // its own words: every drawing answers the same events.
    var layers = Array.prototype.slice.call(document.querySelectorAll(".net-layer"));
    if (!layers.length) return;
    function all(selector) {
      return layers.reduce(function (found, layer) { return found.concat(Array.prototype.slice.call(layer.querySelectorAll(selector))); }, []);
    }
    var marks = all(".net-mark[data-brain]");
    var threads = all(".net-thread[data-brain]");
    var replies = all(".net-reply[data-brain]");
    var names = all(".net-name[data-brain]");
    var sourceBrain = {};
    function light(id, on) {
      [marks, threads, replies, names].forEach(function (list) {
        list.forEach(function (el) { if (el.getAttribute("data-brain") === id) el.classList.toggle("is-lit", on); });
      });
    }
    function hot(id, on) {
      marks.concat(threads).forEach(function (el) { if (el.getAttribute("data-brain") === id) el.classList.toggle("is-hot", on); });
    }
    document.addEventListener("ask:cited", function (event) {
      var detail = event.detail || {};
      var lit = {};
      sourceBrain = {};
      (detail.cited || []).forEach(function (entry) {
        lit[entry.key] = true;
        sourceBrain[entry.source.id] = entry.key;
      });
      marks.forEach(function (m) { light(m.getAttribute("data-brain"), !!lit[m.getAttribute("data-brain")]); });
      var rizom = (detail.unmatched || []).length > 0 && (detail.sources || []).length > 0;
      layers.forEach(function (layer) {
        layer.classList.toggle("has-replies", Object.keys(lit).length > 0);
        layer.classList.toggle("is-rizom", rizom);
      });
    });
    function listed(target) {
      var row = target && target.closest ? target.closest("[data-ask-source]") : null;
      return row ? row : null;
    }
    function point(event, on) {
      var row = listed(event.target);
      if (row) { var id = sourceBrain[row.getAttribute("data-ask-source")]; if (id) hot(id, on); return; }
      var mark = event.target && event.target.closest ? event.target.closest(".net-mark[data-brain]") : null;
      if (!mark) return;
      var brain = mark.getAttribute("data-brain");
      hot(brain, on);
      Object.keys(sourceBrain).forEach(function (key) {
        if (sourceBrain[key] !== brain) return;
        Array.prototype.forEach.call(document.querySelectorAll("[data-ask-source]"), function (row) {
          if (row.getAttribute("data-ask-source") !== key) return;
          if (on) row.setAttribute("data-ask-hot", ""); else row.removeAttribute("data-ask-hot");
        });
      });
    }
    // "Asked before": an open question's kept sources light the drawing the
    // way a fresh answer's do; with no question open, the drawing rests.
    function askedSources() {
      var open = document.querySelector("details[data-ask-answer][open]");
      if (!open) return [];
      try { var kept = JSON.parse(open.getAttribute("data-ask-answer") || "[]"); return Array.isArray(kept) ? kept : []; } catch (e) { return []; }
    }
    document.addEventListener("toggle", function (event) {
      var target = event.target;
      if (!target || !target.hasAttribute || !target.hasAttribute("data-ask-answer")) return;
      document.dispatchEvent(new CustomEvent("ask:sources", { detail: { sources: askedSources() } }));
    }, true);
    document.addEventListener("mouseover", function (e) { point(e, true); });
    document.addEventListener("mouseout", function (e) { point(e, false); });
    document.addEventListener("focusin", function (e) { point(e, true); });
    document.addEventListener("focusout", function (e) { point(e, false); });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { init(); listen(); });
  } else {
    init();
    listen();
  }
})();
`;
