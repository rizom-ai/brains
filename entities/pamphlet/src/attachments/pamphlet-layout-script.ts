/**
 * The pamphlet's own layout, run in the page before it is printed. It turns
 * the text's marks into the house style's blocks: a `##` heading is a
 * section's label, `###` headings under it are cards, `{.dark}` on a label
 * makes the section a dark block, `{.highlight}` and `{.artwork}` a field
 * of the theme's highlight or artwork color, `{.columns}` sets its cards
 * as plain columns, `{.name}` on a card shows the theme's pictogram of
 * that name outside a dark block, a paragraph in italics alone is a statement, a quote's last line
 * starting with a dash is its byline, and a `#` heading starts a new page
 * under a page title.
 *
 * It flows those blocks onto A4 pages after the first page's head, splitting
 * plain sections between paragraphs or words where a page ends and moving
 * cards, dark blocks and statements whole. It tries type scales from the
 * largest down and keeps the first that fills exactly the pages the pamphlet
 * asks for, or else the page count nearest its text, with the last page
 * nearly full. When none does, it refuses the render with the words to cut
 * or add, so the text can be edited to fit. The outcome is
 * `globalThis.brainMediaReady`, which the renderer awaits before printing.
 */
export const pamphletLayoutScript = `(function () {
  var root = document.querySelector("[data-pamphlet]");
  if (!root) return;
  var minScale = Number(root.getAttribute("data-min-scale"));
  var maxScale = Number(root.getAttribute("data-max-scale"));
  var step = Number(root.getAttribute("data-scale-step"));
  var statedPages = Number(root.getAttribute("data-pages")) || null;
  var title = root.getAttribute("data-title") || "";
  var minFill = 0.9;
  var aimFill = 0.95;
  var maxPages = Number(root.getAttribute("data-max-pages"));
  var minSplitWords = 6;
  var sources = root.querySelector(".pamphlet-sources");
  var head = sources.querySelector(".pamphlet-head");
  var source = sources.querySelector(".pamphlet-source");

  function slice(list) { return Array.prototype.slice.call(list); }
  function words(text) {
    return (text || "").split(/\\s+/).filter(function (w) { return w.length > 0; });
  }
  var totalWords = words(source.textContent).length;

  function element(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  // --- The theme's drawings ----------------------------------------------------

  /** An image the theme draws, such as its wordmark: --brand-<name>, as url(). */
  function themeImage(name) {
    var value = getComputedStyle(document.documentElement).getPropertyValue("--brand-" + name).trim();
    var match = /^url\\(\\s*(['"]?)(.+?)\\1\\s*\\)$/.exec(value);
    return match ? match[2] : null;
  }

  function image(src, className, alt) {
    var img = element("img", className);
    img.setAttribute("src", src);
    img.setAttribute("alt", alt);
    return img;
  }

  // The masthead signed with the theme's wordmark, and its mark set large
  // beside the title, when the theme draws them; the brand typed otherwise.
  (function sign() {
    var wordmark = themeImage("wordmark");
    var label = head.querySelector(".pamphlet-wordmark");
    if (wordmark && label) {
      var name = label.textContent;
      label.textContent = "";
      label.appendChild(image(wordmark, "pamphlet-wordmark-img", name));
    }
    var mark = themeImage("mark");
    if (mark) {
      var joint = element("div", "pamphlet-joint");
      joint.appendChild(image(mark, "", ""));
      head.classList.add("pamphlet-head-art");
      head.appendChild(joint);
    }
  })();

  // --- The text's marks, as the house style's blocks -----------------------

  var CARD_CODE = /^([A-Za-z]{0,2}\\d{1,2})[.:]?$/;
  var MODIFIERS = /\\s*\\{\\s*((?:\\.[\\w-]+\\s*)+)\\}\\s*$/;

  function marked(text) {
    var match = MODIFIERS.exec(text);
    return {
      text: (match ? text.slice(0, match.index) : text).trim(),
      mods: match ? match[1].split(/\\s+/).filter(Boolean).map(function (m) { return m.slice(1); }) : []
    };
  }

  function isStatement(el) {
    var only = el.firstElementChild;
    return el.tagName === "P" && el.children.length === 1 && only.tagName === "EM" &&
      el.textContent.trim() === only.textContent.trim();
  }

  function section(label) {
    var heading = label === null ? { text: null, mods: [] } : marked(label);
    return { kind: "section", label: heading.text, mods: heading.mods, items: [], cards: [] };
  }

  var specs = slice(source.children).reduce(function (acc, el) {
    if (el.tagName === "H1") {
      acc.specs.push({ kind: "title", text: el.textContent.trim() });
      acc.current = null;
    } else if (el.tagName === "H2") {
      acc.current = section(el.textContent);
      acc.specs.push(acc.current);
    } else if (isStatement(el)) {
      acc.specs.push({ kind: "statement", el: el });
      acc.current = null;
    } else {
      if (!acc.current) {
        acc.current = section(null);
        acc.specs.push(acc.current);
      }
      if (el.tagName === "H3") {
        acc.current.cards.push({ title: el.textContent.trim(), items: [] });
      } else if (acc.current.cards.length > 0) {
        acc.current.cards[acc.current.cards.length - 1].items.push(el);
      } else {
        acc.current.items.push(el);
      }
    }
    return acc;
  }, { specs: [], current: null }).specs;

  /** A copy of a block of the text, a quote dressed with its byline. */
  function dressed(el) {
    var copy = el.cloneNode(true);
    if (copy.tagName === "BLOCKQUOTE") {
      copy.classList.add("pamphlet-quote");
      var last = copy.lastElementChild;
      if (last && last !== copy.firstElementChild && /^[\\u2014\\u2013-]\\s/.test(last.textContent.trim())) {
        last.classList.add("pamphlet-by");
      }
    }
    return copy;
  }

  var firstSection = specs.filter(function (spec) { return spec.kind === "section"; })[0];

  function sectionBlock(spec) {
    var dark = spec.mods.indexOf("dark") >= 0;
    var columns = spec.mods.indexOf("columns") >= 0;
    var field = spec.mods.indexOf("highlight") >= 0 ? " pamphlet-highlight-field"
      : spec.mods.indexOf("artwork") >= 0 ? " pamphlet-artwork-field" : "";
    var block = element("div", "pamphlet-block" + (dark ? " pamphlet-night" : "") + field);
    if (spec.label) block.appendChild(element("div", "pamphlet-label", spec.label));
    spec.items.forEach(function (item, i) {
      var copy = dressed(item);
      if (spec === firstSection && i === 0 && copy.tagName === "P") copy.classList.add("pamphlet-lede");
      block.appendChild(copy);
    });
    if (spec.cards.length > 0) {
      var grid = element("div", "pamphlet-cards" + (columns ? " pamphlet-columns" : ""));
      grid.style.setProperty("--cards", String(spec.cards.length));
      spec.cards.forEach(function (card, i) {
        var box = element("div", "pamphlet-card");
        var heading = marked(card.title);
        // A card marked with a pictogram the theme draws shows it; one titled
        // with a code, such as A1, is numbered by it.
        // Pictograms are drawn for the page, not for a dark block.
        var glyph = dark ? null : heading.mods.map(function (m) { return themeImage("glyph-" + m); }).filter(Boolean)[0];
        var codeMatch = CARD_CODE.exec(heading.text);
        var code = codeMatch !== null;
        if (glyph) box.appendChild(image(glyph, "pamphlet-glyph", ""));
        else if (code) box.appendChild(element("div", "pamphlet-num", codeMatch[1]));
        else if (!columns && !dark) box.appendChild(element("div", "pamphlet-num", (i < 9 ? "0" : "") + (i + 1)));
        if (!code) box.appendChild(element("div", "pamphlet-card-title", heading.text));
        card.items.forEach(function (item) { box.appendChild(dressed(item)); });
        grid.appendChild(box);
      });
      block.appendChild(grid);
    } else if (!dark && !field) {
      block.setAttribute("data-splittable", "");
    }
    // A label with nothing under it introduces what follows: keep them together.
    if (spec.items.length === 0 && spec.cards.length === 0) block.setAttribute("data-keep-next", "");
    return block;
  }

  var blocks = specs.map(function (spec) {
    if (spec.kind === "title") {
      var pageTitle = element("h2", "pamphlet-ptitle", spec.text);
      pageTitle.setAttribute("data-break", "");
      return pageTitle;
    }
    if (spec.kind === "statement") {
      var statement = spec.el.cloneNode(true);
      statement.classList.add("pamphlet-statement");
      return statement;
    }
    return sectionBlock(spec);
  });

  // --- Pages ------------------------------------------------------------------

  function pages() { return slice(root.querySelectorAll(".pamphlet-page")); }

  function newPage() {
    var page = element("section", "pamphlet-page");
    var frame = element("div", "pamphlet-frame");
    var flow = element("div", "pamphlet-flow");
    frame.appendChild(flow);
    page.appendChild(frame);
    var foot = element("footer", "pamphlet-foot");
    foot.appendChild(element("span", "pamphlet-foot-title", title));
    foot.appendChild(element("span", "pamphlet-folio", ""));
    page.appendChild(foot);
    root.insertBefore(page, sources);
    return flow;
  }

  function fits(flow) {
    return flow.offsetHeight <= flow.parentNode.clientHeight;
  }

  function textNodes(node) {
    if (node.nodeType === 3) return [node];
    return slice(node.childNodes).reduce(function (all, child) {
      return all.concat(textNodes(child));
    }, []);
  }

  /** A copy of a paragraph keeping only its words from 'from' up to 'to'. */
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
  function mostWordsThatFit(flow, container, paragraph, low, high) {
    if (low >= high) return low;
    var mid = Math.ceil((low + high) / 2);
    var part = sliceWords(paragraph, 0, mid);
    container.appendChild(part);
    var ok = fits(flow);
    container.removeChild(part);
    return ok ? mostWordsThatFit(flow, container, paragraph, mid, high) : mostWordsThatFit(flow, container, paragraph, low, mid - 1);
  }

  /**
   * Puts as much of a plain section on the page as fits, splitting a
   * paragraph at a word, and returns the rest to carry over without its
   * label; or nothing, when no text of it fits.
   */
  function splitSection(flow, block) {
    var part = block.cloneNode(false);
    flow.appendChild(part);
    var children = slice(block.children);
    var stop = children.reduce(function (found, child, i) {
      if (found) return found;
      var copy = child.cloneNode(true);
      part.appendChild(copy);
      if (fits(flow)) return null;
      part.removeChild(copy);
      if (child.tagName !== "P") return { carried: null, rest: children.slice(i) };
      var count = words(child.textContent).length;
      var n = Math.min(mostWordsThatFit(flow, part, child, 0, count), count - minSplitWords);
      if (n < minSplitWords) return { carried: null, rest: children.slice(i) };
      part.appendChild(sliceWords(child, 0, n));
      return { carried: sliceWords(child, n, count), rest: children.slice(i + 1) };
    }, null);
    var text = slice(part.children).filter(function (c) { return !c.classList.contains("pamphlet-label"); });
    if (!stop || text.length === 0) {
      flow.removeChild(part);
      return null;
    }
    var tail = block.cloneNode(false);
    tail.classList.add("pamphlet-cont");
    if (stop.carried) tail.appendChild(stop.carried);
    stop.rest.forEach(function (child) { tail.appendChild(child.cloneNode(true)); });
    return { tail: tail };
  }

  /** The start of a block, to keep a page title or a lone label with what it introduces. */
  function opening(block) {
    var start = block.cloneNode(false);
    slice(block.children).slice(0, 2).forEach(function (child) {
      start.appendChild(child.tagName === "P" ? sliceWords(child, 0, 20) : child.cloneNode(true));
    });
    return start;
  }

  function holdsText(flow) {
    return slice(flow.children).some(function (child) { return !child.classList.contains("pamphlet-head"); });
  }

  /** Place one block, returning the flow the next block goes into. */
  function place(flow, block, follower, state) {
    if (block.hasAttribute("data-break") && holdsText(flow)) return place(newPage(), block, follower, state);
    flow.appendChild(block);
    var introduces = block.hasAttribute("data-break") || block.hasAttribute("data-keep-next");
    var probe = introduces && follower ? opening(follower) : null;
    if (probe) flow.appendChild(probe);
    var ok = fits(flow);
    if (probe) flow.removeChild(probe);
    if (ok) return flow;
    flow.removeChild(block);
    var split = block.hasAttribute("data-splittable") ? splitSection(flow, block) : null;
    if (split) return place(newPage(), split.tail, follower, state);
    if (flow.children.length === 0) {
      flow.appendChild(block);
      state.oversized = true;
      return flow;
    }
    return place(newPage(), block, follower, state);
  }

  function layout(scale) {
    pages().forEach(function (page) { root.removeChild(page); });
    root.style.setProperty("--pamphlet-scale", String(scale));
    var state = { oversized: false };
    var first = newPage();
    first.appendChild(head.cloneNode(true));
    var last = blocks.reduce(function (flow, block, i) {
      return place(flow, block.cloneNode(true), blocks[i + 1] || null, state);
    }, first);
    var laidOut = pages();
    laidOut.forEach(function (page, i) {
      page.querySelector(".pamphlet-folio").textContent = (i + 1) + " / " + laidOut.length;
    });
    return {
      scale: scale,
      pages: laidOut.length,
      fill: last.offsetHeight / last.parentNode.clientHeight,
      oversized: state.oversized
    };
  }

  // --- Spreading --------------------------------------------------------------

  /** Half the 0.95em gap between two blocks, in px of 10pt type at a scale. */
  function spreadCap(scale) { return 0.475 * (40 / 3) * scale; }

  function isField(block) {
    return ["pamphlet-highlight-field", "pamphlet-artwork-field", "pamphlet-night"].some(function (name) {
      return block.classList.contains(name);
    });
  }

  /**
   * Shares the space left at a page's foot between its blocks, each gap
   * growing by at most half its own size. What is left beyond that stays at
   * the foot, unless the page closes on a field: then it goes above the
   * field, which sits on the foot.
   */
  function spread(flow, scale) {
    var blocks = slice(flow.children).filter(function (child) { return child.classList.contains("pamphlet-block"); });
    var leftover = flow.parentNode.clientHeight - flow.offsetHeight;
    if (blocks.length < 2 || leftover <= 0) return;
    var gaps = blocks.length - 1;
    var each = Math.min(leftover / gaps, spreadCap(scale));
    flow.style.setProperty("--pamphlet-spread", each + "px");
    var rest = leftover - each * gaps;
    var last = blocks[gaps];
    if (rest < 1 || flow.lastElementChild !== last || !isField(last)) return;
    var spacer = element("div", "pamphlet-spacer");
    spacer.style.height = rest + "px";
    flow.insertBefore(spacer, last);
  }

  // --- Fitting ----------------------------------------------------------------

  function used(result) { return result.pages - 1 + result.fill; }

  function scales() {
    var count = Math.round((maxScale - minScale) / step) + 1;
    return Array.apply(null, Array(count)).map(function (_, i) {
      return Math.round((maxScale - i * step) * 1000) / 1000;
    });
  }

  function targetPages() {
    if (statedPages) return Math.max(1, Math.round(statedPages));
    return Math.max(1, Math.min(maxPages, Math.round(used(layout(1)))));
  }

  function plural(n) { return n + (n === 1 ? " page" : " pages"); }

  function wordsToCut(result, target) {
    var aim = target - 1 + aimFill;
    var u = used(result);
    if (u <= aim) return null;
    return { words: Math.max(1, Math.round(totalWords - (totalWords / u) * aim)), pages: target };
  }

  function wordsToAdd(result, target) {
    var aim = target - 1 + aimFill;
    var u = used(result);
    if (u >= aim) return null;
    return { words: Math.max(1, Math.round((totalWords / u) * aim - totalWords)), pages: target };
  }

  /** Why the text does not fit, and the edits that would make it. */
  function refusal(atSmallest, atLargest, target) {
    if (atSmallest.oversized) {
      return {
        reason: "A block in this pamphlet is taller than a page; shorten it or split it.",
        details: { words: totalWords, cut: null, add: null, oversized: true }
      };
    }
    var cut = wordsToCut(atSmallest, target);
    var add = wordsToAdd(atLargest, target);
    // Larger type spills onto an extra page before the last page fills,
    // as when a page title forces a break: only more words fill it.
    if (!cut && !add && atSmallest.pages === target) add = wordsToAdd(atSmallest, target);
    // Between two type sizes, neither fills the pages: a small cut does.
    if (!cut && !add) cut = wordsToCut(atLargest, target) || { words: Math.max(1, Math.round(totalWords * 0.03)), pages: target };
    var options = [
      cut ? "cut about " + cut.words + " words" : null,
      add ? "add about " + add.words + " words" : null
    ].filter(Boolean);
    return {
      reason: "This text doesn't fill exactly " + plural(target) + ": at its smallest type it takes " +
        plural(atSmallest.pages) + ", at its largest " + plural(atLargest.pages) + ". " +
        "Edit it to " + options.join(", or ") + " to fill " + plural(target) + ".",
      details: { words: totalWords, cut: cut, add: add, oversized: false }
    };
  }

  function run() {
    var target = targetPages();
    // The last layout tried stays on the page: the first that fits.
    var fitting = scales().reduce(function (found, scale) {
      if (found) return found;
      var result = layout(scale);
      return !result.oversized && result.pages === target && result.fill >= minFill ? result : null;
    }, null);
    if (fitting) {
      pages().forEach(function (page) { spread(page.querySelector(".pamphlet-flow"), fitting.scale); });
      return { ok: true, pages: fitting.pages, scale: fitting.scale };
    }
    var atLargest = layout(maxScale);
    var atSmallest = layout(minScale);
    var refused = refusal(atSmallest, atLargest, target);
    return { ok: false, reason: refused.reason, details: refused.details };
  }

  /**
   * Measures only once the fonts it prints in have loaded. The text waits
   * hidden, so no font is asked for until a first layout sets it; fallback
   * fonts are wider, and a fit measured in them prints short.
   */
  function fontsLoaded() {
    var loaded = document.readyState === "complete" ? Promise.resolve() : new Promise(function (resolve) {
      window.addEventListener("load", resolve);
    });
    return loaded.then(function () {
      layout(maxScale);
      return document.fonts && document.fonts.ready ? document.fonts.ready : null;
    });
  }

  globalThis.brainMediaReady = fontsLoaded().then(run).catch(function (error) {
    return { ok: false, reason: "The pamphlet could not be laid out: " + (error && error.message ? error.message : String(error)) };
  });
})();`;
