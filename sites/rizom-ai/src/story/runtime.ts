/**
 * The story pages' runtime: the reading line decides the current chapter,
 * which sets the drawing's stage and lights the reading thread. The pure
 * function is exported for tests and inlined into the shipped script, so
 * there is one source for the reading line.
 */
import { ASK_ROOM_SCRIPT } from "@brains/site-atlas";
import { machineSource } from "@brains/utils/state-machine";
import {
  etchNetwork,
  fanNetwork,
  listenToNetwork,
  spaceNetwork,
} from "./mycelium";
import {
  networkLightsMachine,
  networkTurnMachine,
} from "./network-lights-machine";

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
    var sequence = figure || story;
    var stageCount = Number(sequence.dataset.stages || chapters.length);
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
    function stripBottom() {
      if (!figure || !getComputedStyle(figure).getPropertyValue("--strip").trim()) return null;
      var bottom = figure.getBoundingClientRect().bottom;
      // Once the drawing has left with its last chapter, read the rest normally.
      return bottom > (bar ? bar.getBoundingClientRect().bottom : 0) ? bottom : null;
    }
    // Keep the actual inline selector and the selected screenshot together.
    var review = story.querySelector(".studio-review");
    if (review) review.addEventListener("click", function (event) {
      if (!event.target.matches("input")) return;
      var rect = review.getBoundingClientRect();
      var top = bar ? bar.getBoundingClientRect().bottom : 0;
      if (rect.top < top || rect.bottom > innerHeight) {
        review.scrollIntoView({ block: "start", behavior: "instant" });
      }
    });
    var exchange = story.querySelector(".exchange");
    if (exchange) exchange.addEventListener("change", function (event) {
      exchange.classList.add("replaying");
      var rect = exchange.getBoundingClientRect();
      var top = bar ? bar.getBoundingClientRect().bottom : 0;
      if (rect.top < top || rect.bottom > innerHeight) {
        if (rect.height + top + 8 <= innerHeight) {
          exchange.scrollIntoView({ block: "start", behavior: "instant" });
        } else if (event.target.classList.contains("private")) {
          exchange.scrollIntoView({ block: "end", behavior: "instant" });
        } else {
          exchange.querySelector("label").scrollIntoView({ block: "start", behavior: "instant" });
        }
      }
    });
    var readingChapter;
    function read() {
      var strip = stripBottom();
      var line = readingLine(innerHeight, strip);
      var tops = chapters.map(function (chapter) { return chapter.getBoundingClientRect().top; });
      var current = currentChapter(tops, line);
      if (sequence.dataset.stages) {
        var stage = String(currentChapter(tops, line, stageCount));
        if (sequence.dataset.stage !== stage) sequence.dataset.stage = stage;
      }
      readingChapter = chapters[current];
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
    // Native focus scrolling can still leave a control under the bar on
    // Shift+Tab. Check its visible label, not the one-pixel radio.
    if (sequence.dataset.stages) story.addEventListener("focusin", function (event) {
      var control = event.target;
      if (!control.matches(":focus-visible") || !control.closest(".chapter")) return;
      var edge = stripBottom() ?? (bar ? bar.getBoundingClientRect().bottom : 0);
      var target = control.labels?.[0] || control;
      var rect = target.getBoundingClientRect();
      if (rect.top < edge + 4 || rect.bottom > innerHeight - 4) {
        // An entire article preview can be taller than the reading area.
        target.scrollIntoView({ block: figure ? "start" : "center", behavior: "instant" });
      }
    });
    // A sibling closing can lift the open note behind the bar.
    // Only move if the excerpt no longer fits in the visible reading area.
    story.addEventListener("toggle", function (event) {
      var note = event.target;
      if (!note.matches("details.excerpt")) return;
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
  function listen() {
    (${listenToNetwork.toString()})(${fanNetwork.toString()}, ${spaceNetwork.toString()}, ${machineSource(networkTurnMachine)}, ${machineSource(networkLightsMachine)});
    (${etchNetwork.toString()})();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { init(); listen(); });
  } else {
    init();
    listen();
  }
})();
`;
