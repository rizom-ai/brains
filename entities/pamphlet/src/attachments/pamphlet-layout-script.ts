/**
 * The pamphlet's own layout, run in the page before it is printed. It flows
 * the essay's blocks into fixed text frames between the cover and the back,
 * splitting paragraphs and lists where a frame ends, keeping headings with
 * what follows and quotes whole. It tries type scales from the largest down
 * and keeps the first whose text pages, with cover and back, make a multiple
 * of four and leave the last page at least half full. When none does, it
 * refuses the render with the words to cut or add, so the text can be edited
 * to fit. The outcome is `globalThis.brainMediaReady`, which the renderer
 * awaits before printing.
 */
export const pamphletLayoutScript = `(function () {
  var root = document.querySelector("[data-pamphlet]");
  if (!root) return;
  var minScale = Number(root.getAttribute("data-min-scale"));
  var maxScale = Number(root.getAttribute("data-max-scale"));
  var step = Number(root.getAttribute("data-scale-step"));
  var title = root.getAttribute("data-title") || "";
  var minFill = 0.5;
  var maxTextPages = 62;
  var minSplitWords = 6;
  var foldableCounts = Array.apply(null, Array(Math.floor((maxTextPages + 2) / 4)))
    .map(function (_, i) { return i * 4 + 2; });
  var source = root.querySelector(".pamphlet-source");
  var back = root.querySelector(".pamphlet-back");
  var blocks = Array.prototype.slice.call(source.children);

  function words(text) {
    return (text || "").split(/\\s+/).filter(function (w) { return w.length > 0; });
  }
  var totalWords = words(source.textContent).length;
  var opening = blocks.findIndex(function (block) { return block.tagName === "P"; });

  function isHeading(el) { return /^H[1-6]$/.test(el.tagName); }
  function isList(el) { return el.tagName === "UL" || el.tagName === "OL"; }
  function isProse(el) { return el.tagName === "P"; }

  function element(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function newPage() {
    var folio = root.querySelectorAll(".pamphlet-page").length;
    var page = element("section", "pamphlet-page pamphlet-text " + (folio % 2 === 0 ? "verso" : "recto"));
    var rail = element("aside", "pamphlet-rail");
    rail.appendChild(element("span", "pamphlet-running", title));
    rail.appendChild(element("span", "pamphlet-folio", String(folio)));
    var margins = element("div", "pamphlet-margins");
    var frame = element("div", "pamphlet-frame");
    var flow = element("div", "pamphlet-flow");
    frame.appendChild(flow);
    margins.appendChild(frame);
    page.appendChild(rail);
    page.appendChild(margins);
    root.insertBefore(page, back);
    return flow;
  }

  function fits(flow) {
    return flow.offsetHeight <= flow.parentNode.clientHeight;
  }

  function textNodes(node) {
    if (node.nodeType === 3) return [node];
    return Array.prototype.slice.call(node.childNodes).reduce(function (all, child) {
      return all.concat(textNodes(child));
    }, []);
  }

  /** A copy of a block keeping only its words from 'from' up to 'to'. */
  function sliceWords(block, from, to) {
    var copy = block.cloneNode(true);
    textNodes(copy).reduce(function (index, textNode) {
      var parts = textNode.nodeValue.split(/(\\s+)/);
      var kept = parts.reduce(function (acc, part) {
        if (part.length === 0) return acc;
        if (/^\\s+$/.test(part)) {
          return { text: acc.inRange ? acc.text + part : acc.text, index: acc.index, inRange: acc.inRange };
        }
        var inRange = acc.index >= from && acc.index < to;
        return { text: inRange ? acc.text + part : acc.text, index: acc.index + 1, inRange: inRange };
      }, { text: "", index: index, inRange: index >= from && index < to });
      textNode.nodeValue = kept.text;
      return kept.index;
    }, 0);
    return copy;
  }

  /** The most words of a paragraph that fit on the page, by bisection. */
  function mostWordsThatFit(flow, block, low, high) {
    if (low >= high) return low;
    var mid = Math.ceil((low + high) / 2);
    var head = sliceWords(block, 0, mid);
    flow.appendChild(head);
    var ok = fits(flow);
    flow.removeChild(head);
    return ok ? mostWordsThatFit(flow, block, mid, high) : mostWordsThatFit(flow, block, low, mid - 1);
  }

  function splitProse(flow, block) {
    var count = words(block.textContent).length;
    // Leave enough words to carry over rather than move the whole paragraph.
    var n = Math.min(mostWordsThatFit(flow, block, 0, count), count - minSplitWords);
    if (n < minSplitWords) return null;
    var head = sliceWords(block, 0, n);
    head.classList.add("pamphlet-split");
    var tail = sliceWords(block, n, count);
    tail.classList.add("pamphlet-cont");
    return { head: head, tail: tail };
  }

  function splitList(flow, block) {
    var items = Array.prototype.slice.call(block.children);
    var head = block.cloneNode(false);
    flow.appendChild(head);
    var placed = items.reduce(function (count, item, i) {
      if (count < i) return count;
      head.appendChild(item.cloneNode(true));
      if (fits(flow)) return count + 1;
      head.removeChild(head.lastChild);
      return count;
    }, 0);
    flow.removeChild(head);
    if (placed === 0 || placed === items.length) return null;
    var tail = block.cloneNode(false);
    items.slice(placed).forEach(function (item) { tail.appendChild(item.cloneNode(true)); });
    if (block.tagName === "OL") tail.setAttribute("start", String(Number(block.getAttribute("start") || 1) + placed));
    return { head: head, tail: tail };
  }

  /** Place one block, returning the flow the next block goes into. */
  function place(flow, block, follower, state) {
    flow.appendChild(block);
    var probe = null;
    if (isHeading(block) && follower) {
      probe = sliceWords(follower, 0, 20);
      flow.appendChild(probe);
    }
    var ok = fits(flow);
    if (probe) flow.removeChild(probe);
    if (ok) return flow;
    flow.removeChild(block);
    var split = isProse(block) ? splitProse(flow, block) : isList(block) ? splitList(flow, block) : null;
    if (split) {
      flow.appendChild(split.head);
      return place(newPage(), split.tail, follower, state);
    }
    if (flow.children.length === 0) {
      flow.appendChild(block);
      state.oversized = true;
      return flow;
    }
    return place(newPage(), block, follower, state);
  }

  function clear() {
    Array.prototype.slice.call(root.querySelectorAll(".pamphlet-text")).forEach(function (page) {
      root.removeChild(page);
    });
  }

  function layout(scale) {
    clear();
    root.style.setProperty("--pamphlet-scale", String(scale));
    var state = { oversized: false };
    var last = blocks.reduce(function (flow, block, i) {
      var copy = block.cloneNode(true);
      if (i === opening) copy.classList.add("pamphlet-opening");
      return place(flow, copy, blocks[i + 1] || null, state);
    }, newPage());
    var pages = root.querySelectorAll(".pamphlet-text").length;
    return {
      scale: scale,
      textPages: pages,
      fill: last.offsetHeight / last.parentNode.clientHeight,
      oversized: state.oversized
    };
  }

  function foldable(textPages) { return (textPages + 2) % 4 === 0; }

  function fitsBooklet(result) {
    return !result.oversized && result.textPages <= maxTextPages &&
      foldable(result.textPages) && result.fill >= minFill;
  }

  function wordsToCut(result) {
    var used = result.textPages - 1 + result.fill;
    var target = foldableCounts
      .filter(function (n) { return n < used; }).pop();
    if (!target) return null;
    var perPage = totalWords / used;
    return { words: Math.max(1, Math.round(totalWords - perPage * (target - 0.1))), pages: target };
  }

  function wordsToAdd(result) {
    var used = result.textPages - 1 + result.fill;
    var target = foldableCounts
      .filter(function (n) { return n > used; })[0];
    if (!target) return null;
    var perPage = totalWords / used;
    return { words: Math.max(1, Math.round(perPage * (target - 1 + minFill + 0.1) - totalWords)), pages: target };
  }

  /** Why the text does not fit, and the edits that would make it. */
  function refusal(atSmallest, atLargest) {
    if (atSmallest.oversized) {
      return {
        reason: "A block in this pamphlet is taller than a page; shorten it or split it.",
        details: { words: totalWords, cut: null, add: null, oversized: true }
      };
    }
    var cut = wordsToCut(atSmallest);
    var add = wordsToAdd(atLargest);
    var options = [
      cut ? "cut about " + cut.words + " words to fit " + cut.pages + " text pages" : null,
      add ? "add about " + add.words + " words to fill " + add.pages + " text pages" : null
    ].filter(Boolean);
    return {
      reason: "This text doesn't fit a folded pamphlet: at its smallest type it takes " +
        atSmallest.textPages + " text pages, and with the cover and back a pamphlet needs a multiple of four pages. " +
        "Edit it to " + options.join(", or ") + ".",
      details: { words: totalWords, cut: cut, add: add, oversized: false }
    };
  }

  function scales() {
    var count = Math.round((maxScale - minScale) / step) + 1;
    return Array.apply(null, Array(count)).map(function (_, i) {
      return Math.round((maxScale - i * step) * 1000) / 1000;
    });
  }

  function run() {
    // The last layout tried stays on the page: the first that fits.
    var fitting = scales().reduce(function (found, scale) {
      if (found) return found;
      var result = layout(scale);
      return fitsBooklet(result) ? result : null;
    }, null);
    if (fitting) {
      return { ok: true, pages: fitting.textPages + 2, scale: fitting.scale };
    }
    var atLargest = layout(maxScale);
    var atSmallest = layout(minScale);
    var refused = refusal(atSmallest, atLargest);
    return { ok: false, reason: refused.reason, details: refused.details };
  }

  var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  globalThis.brainMediaReady = fontsReady.then(run).catch(function (error) {
    return { ok: false, reason: "The pamphlet could not be laid out: " + (error && error.message ? error.message : String(error)) };
  });
})();`;
