/**
 * Docs home script, served at /scripts/docs-home.js and loaded on every page;
 * it measures the header and keeps overflowing code keyboard accessible.
 * On the home page it also adds:
 *   1. The filaments from what you bring, through the brain, to where it
 *      shows up, drawn when the three columns sit side by side.
 *   2. Routes: pointing at, focusing or clicking a node lights its route
 *      and shows its caption; clicking keeps it. The draft's route
 *      shows first.
 * With reduced motion the filaments appear at once.
 */
(function () {
  var SVG = "http://www.w3.org/2000/svg";

  // [from, to, kind]: "root" for intake and destinations, "" for the fine
  // filaments that bind files to the brain.
  var EDGES = [
    ["in-draft", "f-note", "root"],
    ["in-pdf", "f-paper", "root"],
    ["in-link", "f-link", "root"],
    ["in-photo", "f-image", "root"],
    ["f-note", "core", ""],
    ["f-paper", "core", ""],
    ["f-link", "core", ""],
    ["f-image", "core", ""],
    ["core", "f-post", ""],
    ["f-post", "out-site", "root"],
    ["core", "out-chat", "root"],
    ["core", "out-ai", "root"],
    ["core", "out-brains", "root"],
  ];

  var INTAKE = [
    "in-draft>f-note",
    "in-pdf>f-paper",
    "in-link>f-link",
    "in-photo>f-image",
    "f-note>core",
    "f-paper>core",
    "f-link>core",
    "f-image>core",
  ];

  var ROUTES = {
    draft: [
      "in-draft>f-note",
      "f-note>core",
      "core>out-chat",
      "core>f-post",
      "f-post>out-site",
    ],
    pdf: ["in-pdf>f-paper", "f-paper>core", "core>out-chat", "core>out-ai"],
    link: ["in-link>f-link", "f-link>core", "core>out-chat", "core>out-ai"],
    photo: [
      "in-photo>f-image",
      "f-image>core",
      "core>f-post",
      "f-post>out-site",
    ],
    chat: INTAKE.concat(["core>out-chat"]),
    ai: INTAKE.concat(["core>out-ai"]),
    brains: INTAKE.concat(["core>out-brains"]),
    site: [
      "in-draft>f-note",
      "f-note>core",
      "in-photo>f-image",
      "f-image>core",
      "core>f-post",
      "f-post>out-site",
    ],
  };

  // Markdown links use heading fragments, but the shared renderer strips IDs.
  // Leave existing targets intact and number repeated headings in reading order.
  function headingWords(text) {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}_\s-]/gu, "");
  }

  function linkHeadings() {
    document
      .querySelectorAll(".docs-article__body :is(h2,h3,h4,h5,h6):not([id])")
      .forEach(function (heading) {
        var words = headingWords(heading.textContent);
        var slug = words.replace(/\s+/g, "-");
        if (!slug) return;
        var id = slug;
        var suffix = 0;
        while (document.getElementById(id)) id = slug + "-" + ++suffix;
        heading.id = id;
        // Repository links replace spaces individually: `add` / `remove`
        // is #add--remove there but #add-remove in the handbook.
        var fragment = words.replace(/\s/g, "-");
        if (fragment !== slug && !document.getElementById(fragment)) {
          var anchor = document.createElement("span");
          anchor.id = fragment;
          heading.prepend(anchor);
        }
      });
  }

  // Keep the native table and header associations. Where columns no longer
  // fit, repeat each heading visually next to its value, not for speech.
  // Matrices of short marks are useful side by side, even on a phone.
  function labelTables() {
    document
      .querySelectorAll(".docs-article__body table, .guide-prose table")
      .forEach(function (table) {
        var wrap = document.createElement("div");
        wrap.className = "ds-table";
        table.before(wrap);
        wrap.appendChild(table);
        var headers = table.querySelectorAll("thead > tr:only-child > th");
        var rows = Array.from(table.querySelectorAll("tbody > tr"));
        if (
          headers.length < 2 ||
          table.querySelector("[rowspan], [colspan], table") ||
          rows.some(function (row) {
            return row.children.length !== headers.length;
          })
        )
          return;
        if (
          headers.length > 2 &&
          rows.every(function (row) {
            return Array.from(row.children)
              .slice(1)
              .every(function (cell) {
                return cell.textContent.trim().length <= 1;
              });
          })
        )
          return;
        wrap.dataset.columns = headers.length;
        rows.forEach(function (row) {
          headers.forEach(function (header, i) {
            var label = document.createElement("span");
            label.className = "ds-cell-label";
            label.setAttribute("aria-hidden", "true");
            label.textContent = header.textContent;
            row.children[i].prepend(label);
          });
        });
      });
  }

  function measureHandbook() {
    var bar = document.querySelector(".ds-bar");
    var site = document.querySelector(".ds-site");
    // Preserve any tabindex the author set. A font swap can change scrollWidth
    // without changing the width that ResizeObserver sees.
    var blocks = document.querySelectorAll(
      ".docs-article__body pre:not([tabindex]), .guide-prose pre:not([tabindex]), .ds-table",
    );
    function measure() {
      if (site && bar)
        site.style.setProperty("--ds-bar-height", bar.offsetHeight + "px");
      if (!blocks.length) return;
      var rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      blocks.forEach(function (block) {
        var columns = Number(block.dataset.columns);
        if (columns) {
          block.firstElementChild.classList.toggle(
            "ds-rows",
            block.clientWidth < (columns === 2 ? 31 : 48) * rem,
          );
        }
        if (block.scrollWidth > block.clientWidth) block.tabIndex = 0;
        else block.removeAttribute("tabindex");
      });
    }
    measure();
    if (typeof ResizeObserver === "function") {
      var observer = new ResizeObserver(measure);
      if (bar) observer.observe(bar);
      blocks.forEach(function (block) {
        observer.observe(block);
      });
    }
    if (document.fonts) document.fonts.ready.then(measure);
  }

  // On a phone the stage rail is the guide's table of contents. Move the
  // actual links, not a second copy that can fall out of sync on rotation.
  function placeStages() {
    var rail = document.querySelector("[data-guide-rail]");
    var opening = document.querySelector("[data-guide-opening]");
    if (!rail || !opening) return;
    var stages = rail.parentElement;
    var narrow = window.matchMedia("(width < 1000px), (max-height: 540px)");
    function place() {
      if (narrow.matches) opening.appendChild(rail);
      else if (rail.parentElement !== stages) stages.prepend(rail);
    }
    place();
    narrow.addEventListener("change", place);
  }

  // Index only what was rendered with the directory. The article links still
  // work on older Brains and when the browser doesn't run this script.
  function searchText(text) {
    return text
      .toLowerCase()
      .replace(/\bback[ -]?ups?\b/g, "backup")
      .replace(/\broll[ -]?back\b/g, "rollback")
      .replace(/\b(restore|recovery)\b/g, "recover")
      .replace(/\bhand[ -]?(off|over)\b/g, "handover")
      .replace(/\b(sign(ing)?|log(ging)?)[ -]?in\b/g, "signin")
      .replace(/\b(offboarding|departing)\b/g, "leaving")
      .replace(/\b(privacy|private)\b/g, "visibility")
      .replace(/\bbudget\b/g, "spending")
      .replace(/\bwebsites?\b/g, "site")
      .replace(/\b(publishing|published)\b/g, "publish")
      .replace(/[^\p{L}\p{N}_]+/gu, " ")
      .trim();
  }

  function directoryEntry(row) {
    var link = row.matches("a") ? row : row.querySelector("a");
    var title = (
      link.querySelector("h3, p:not(.guide-label)") || link
    ).textContent.trim();
    var seen = new Set();
    var sections = JSON.parse(row.dataset.sections || "[]").map(
      function (part) {
        var slug = part[2] || headingWords(part[0]).replace(/\s+/g, "-");
        var id = slug;
        var n = 0;
        while (seen.has(id)) id = slug + "-" + ++n;
        seen.add(id);
        return {
          label: part[0],
          id: id,
          heading: searchText(part[0]),
          prose: searchText(part[1]),
        };
      },
    );
    return {
      row: row,
      title: title,
      href: link.getAttribute("href"),
      text: searchText(row.textContent),
      sections: sections,
    };
  }

  // Prefer the exact title or heading, then a heading containing all terms,
  // then a description or section introduction. Show one hit per article.
  function bestSection(entry, query) {
    var terms = query.split(" ");
    function matches(text) {
      return terms.every(function (term) {
        return text.includes(term);
      });
    }
    var title = searchText(entry.title);
    var topic = searchText(entry.href.split("/").pop());
    var score =
      title === query || topic === query
        ? 10
        : matches(title)
          ? 7
          : matches(entry.text)
            ? 4
            : 0;
    var best;
    entry.sections.forEach(function (section) {
      var heading = section.heading;
      var rank =
        heading === query
          ? 9
          : (" " + heading + " ").includes(" " + query + " ")
            ? 8
            : matches(heading)
              ? 6
              : matches(title + " " + heading)
                ? 5
                : matches(heading + " " + section.prose)
                  ? 2
                  : 0;
      // When several headings contain the phrase, favor the article that
      // opens with it over a later aside (e.g. Shared vs Shared setup).
      if (rank === 8 && section === entry.sections[0]) rank += 0.5;
      if (rank > score) {
        score = rank;
        best = section;
      }
    });
    // For a single task word, prefer a procedure to the field of the same
    // name in a schema. Keep exact article names and multi-term lookups.
    if (
      score > 2 &&
      score < 10 &&
      terms.length === 1 &&
      (entry.href.endsWith("-reference") || entry.href.endsWith("-model"))
    )
      score -= 2;
    return {
      score: score,
      href: entry.href + (best ? "#" + best.id : ""),
      title: entry.title,
      section: best && best.label,
    };
  }

  function showMatches(list, hits) {
    list.replaceChildren();
    hits
      .sort(function (a, b) {
        return b.score - a.score;
      })
      .forEach(function (hit) {
        var item = document.createElement("li");
        var link = document.createElement("a");
        link.href = hit.href;
        link.textContent = hit.section || hit.title;
        if (hit.section) {
          var source = document.createElement("span");
          source.textContent = hit.title;
          link.prepend(source);
        }
        item.appendChild(link);
        list.appendChild(item);
      });
  }

  function filterList(field, rows, onChange, results) {
    if (!field || !rows.length) return;
    var input = field.querySelector("input");
    var clear = field.querySelector("button");
    var status = field.querySelector("[role=status]");
    var entries = rows.map(function (row) {
      return results
        ? directoryEntry(row)
        : { row: row, text: row.textContent.toLowerCase() };
    });
    function update() {
      var query = input.value.trim().toLowerCase();
      var terms = query.split(/\s+/);
      var found = 0;
      var hits = [];
      var normalized = results && searchText(query);
      entries.forEach(function (entry) {
        if (results && query) {
          var hit = normalized && bestSection(entry, normalized);
          if (hit && hit.score) hits.push(hit);
          entry.row.hidden = !hit || !hit.score;
        } else {
          entry.row.hidden = !terms.every(function (term) {
            return entry.text.includes(term);
          });
        }
        if (!entry.row.hidden) found++;
      });
      if (results) showMatches(results, hits);
      clear.hidden = !input.value;
      status.textContent = !found
        ? status.dataset.empty
        : query
          ? found + " / " + rows.length
          : "";
      if (onChange) onChange(!!query);
    }
    input.addEventListener("input", update);
    input.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.isComposing || !input.value.trim())
        return;
      var first = results
        ? results.querySelector("a")
        : rows.find(function (row) {
            return !row.hidden;
          });
      if (first) {
        event.preventDefault();
        (first.matches("a") ? first : first.querySelector("a")).click();
      }
    });
    clear.addEventListener("click", function () {
      input.value = "";
      update();
      input.focus();
    });
    field.hidden = false;
    update();
    return update;
  }

  function directory() {
    var field = document.querySelector(".ds-directory .ds-filter");
    if (!field) return;
    var groups = document.querySelectorAll("#sections article, .guide-home");
    var rows = document.querySelectorAll(
      "#sections article > ol > li, .guide-home .guide-card",
    );
    var main = field.closest("main");
    var results = document.createElement("ol");
    results.className = "ds-results";
    field.after(results);
    var update = filterList(
      field,
      Array.from(rows),
      function (active) {
        main.classList.toggle("is-filtering", active);
        groups.forEach(function (group) {
          group.hidden = !group.querySelector(
            "li:not([hidden]), .guide-card:not([hidden])",
          );
        });
      },
      results,
    );
    // A browser may restore the field after initial layout on Back.
    if (update) window.addEventListener("pageshow", update);
  }

  function contents() {
    var menu = document.getElementById("ds-contents");
    if (!menu || !menu.showPopover) return;
    var targets = document.querySelectorAll(
      ".docs-article__body :is(h2,h3)[id], .guide-stage[id]",
    );
    if (!targets.length) return;
    var list = menu.querySelector("ol");
    targets.forEach(function (target) {
      var row = document.createElement("li");
      var link = document.createElement("a");
      link.href = "#" + target.id;
      link.textContent = target.matches(".guide-stage")
        ? target.querySelector("h3").textContent
        : target.textContent;
      if (target.tagName === "H3") row.className = "ds-subheading";
      row.appendChild(link);
      list.appendChild(row);
    });
    var update =
      targets.length > 9 &&
      filterList(menu.querySelector(".ds-filter"), Array.from(list.children));
    menu.addEventListener("beforetoggle", function (event) {
      if (event.newState !== "open") return;
      if (update) {
        menu.querySelector("input").value = "";
        update();
      }
      var current = -1;
      targets.forEach(function (target, i) {
        if (target.getBoundingClientRect().top <= window.innerHeight * 0.35)
          current = i;
      });
      list.querySelectorAll("a").forEach(function (link, i) {
        if (i === current) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    });
    menu.addEventListener("toggle", function (event) {
      if (event.newState !== "open") return;
      var current = list.querySelector("[aria-current]");
      if (current)
        current.scrollIntoView({ block: "nearest", behavior: "instant" });
      else menu.scrollTop = 0;
    });
    menu.addEventListener("click", function (event) {
      if (event.target.closest("a") && menu.matches(":popover-open"))
        menu.hidePopover();
    });
    menu.hidden = false;
    document.querySelector(".ds-contents-toggle").hidden = false;
  }

  // A Brain without a canonical domain cites local entries by id but has
  // no absolute URLs. Handbook ids are their slugs. Keep authored links,
  // fragments and peer sources intact, including on restored conversations.
  function linkHandbookSources(desk) {
    var box = desk.querySelector("[data-ask-box]");
    if (!box) return;
    var observer = new window.MutationObserver(function () {
      box
        .querySelectorAll("[data-ask-source]:not([data-ask-brain])")
        .forEach(function (row) {
          var match = /^(doc|guide):([a-z0-9-]+)$/.exec(row.dataset.askSource);
          if (!match || row.querySelector("a")) return;
          var title = row.querySelector("span:last-child");
          if (!title || !title.textContent) return;
          var link = document.createElement("a");
          link.href = "/" + match[1] + "s/" + match[2];
          link.textContent = title.textContent;
          title.replaceChildren(link);
        });
    });
    observer.observe(box, { childList: true, subtree: true });
  }

  // Carry only the public article path in the link. Keep its actual title
  // in this tab, never a question, selection or the page's search string.
  function askAboutPage() {
    var desk = document.querySelector(".da-desk");
    var key = "handbook-reading";
    if (!desk) {
      if (!document.querySelector(".ds-ask-page")) return;
      document.addEventListener("click", function (event) {
        if (!event.target.closest('a[href^="/ask-docs?page="]')) return;
        try {
          window.sessionStorage.setItem(
            key,
            JSON.stringify({
              path: window.location.pathname,
              title: document.title,
            }),
          );
        } catch (_) {
          /* Storage is optional. */
        }
      });
      return;
    }
    linkHandbookSources(desk);
    var page = new URLSearchParams(window.location.search).get("page");
    if (!page || !/^\/(docs|guides)\/[a-z0-9-]{1,96}$/.test(page)) return;
    var title = page.split("/")[2].replace(/-/g, " ");
    try {
      var from = JSON.parse(window.sessionStorage.getItem(key));
      if (from && from.path === page && from.title) title = from.title;
    } catch (_) {
      /* A shared link works without a remembered title. */
    }
    var back = desk.querySelector(".da-back");
    back.href = page;
    back.append(title);
    back.hidden = false;
    var field = desk.querySelector("textarea");
    if (!field.value) field.value = desk.dataset.about + " “" + title + "”. ";
  }

  function init() {
    askAboutPage();
    linkHeadings();
    directory();
    contents();
    labelTables();
    measureHandbook();
    placeStages();
    var brain = document.getElementById("docs-home-brain");
    if (!brain) return;

    var svg = brain.querySelector("svg");
    var caption = brain.querySelector(".dh-caption");
    var storyLine = brain.querySelector(".dh-caption__story");
    var items = Array.prototype.slice.call(
      brain.querySelectorAll("[data-story]"),
    );
    var wide = window.matchMedia("(min-width: 1000px)");
    var still = window.matchMedia("(prefers-reduced-motion: reduce)");
    var captions = {};
    try {
      captions = JSON.parse(caption.getAttribute("data-captions") || "{}");
    } catch (_error) {
      // Without captions the routes still light; the first caption stays.
      captions = {};
    }

    // The caption sits between the two rows of touch targets. Size that
    // row to the longest translation so a choice never moves the controls.
    Object.values(captions).forEach(function (text) {
      var measure = document.createElement("span");
      measure.className = "dh-caption__measure";
      measure.setAttribute("aria-hidden", "true");
      measure.textContent = text;
      caption.appendChild(measure);
    });
    brain.classList.add("is-interactive");

    var pinned = "draft";
    var shown = "draft";
    var grown = false;

    function centre(name, box) {
      var node = brain.querySelector('[data-node="' + name + '"]');
      var r = node.getBoundingClientRect();
      return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
    }

    function filament(a, b) {
      var from = a[0] <= b[0] ? a : b;
      var to = a[0] <= b[0] ? b : a;
      var bend = Math.max(Math.abs(to[0] - from[0]) * 0.45, 40);
      return (
        "M" +
        from[0] +
        "," +
        from[1] +
        " C" +
        (from[0] + bend) +
        "," +
        from[1] +
        " " +
        (to[0] - bend) +
        "," +
        to[1] +
        " " +
        to[0] +
        "," +
        to[1]
      );
    }

    function show(name) {
      shown = name;
      var route = ROUTES[name] || [];
      var nodes = { core: true };
      route.forEach(function (key) {
        key.split(">").forEach(function (node) {
          nodes[node] = true;
        });
      });

      Array.prototype.slice
        .call(svg.querySelectorAll("path"))
        .forEach(function (path) {
          var lit = route.indexOf(path.getAttribute("data-edge")) !== -1;
          path.classList.toggle("lit", lit);
          // Lit filaments on top of the rest.
          if (lit) svg.appendChild(path);
        });
      items.forEach(function (item) {
        var node = item.querySelector("[data-node]").getAttribute("data-node");
        item.classList.toggle("lit", nodes[node] === true);
        item.setAttribute(
          "aria-pressed",
          String(item.getAttribute("data-story") === pinned),
        );
      });
      if (captions[name]) storyLine.textContent = captions[name];
    }

    function grow() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (wide.matches) {
        var box = brain.getBoundingClientRect();
        EDGES.forEach(function (edge, index) {
          var path = document.createElementNS(SVG, "path");
          path.setAttribute(
            "d",
            filament(centre(edge[0], box), centre(edge[1], box)),
          );
          path.setAttribute("data-edge", edge[0] + ">" + edge[1]);
          if (edge[2]) path.classList.add(edge[2]);
          svg.appendChild(path);

          // The one moment of motion: filaments draw in on first load.
          if (!grown && !still.matches) {
            var length = path.getTotalLength();
            path.style.strokeDasharray = String(length);
            path.style.strokeDashoffset = String(length);
            path.getBoundingClientRect();
            path.style.transition =
              "stroke-dashoffset 1.1s cubic-bezier(0.3, 0.6, 0.2, 1) " +
              index * 70 +
              "ms";
            path.style.strokeDashoffset = "0";
            setTimeout(
              function () {
                path.style.transition = "";
                path.style.strokeDasharray = "";
                path.style.strokeDashoffset = "";
              },
              1200 + index * 70,
            );
          }
        });
      }
      grown = true;
      show(shown);
    }

    items.forEach(function (item) {
      var name = item.getAttribute("data-story");
      function pin() {
        pinned = name;
        show(name);
        // A short landscape can show the choices but not the answer.
        // Only a deliberate activation may scroll, never focus or hover.
        if (!wide.matches) {
          storyLine.scrollIntoView({ block: "nearest", behavior: "instant" });
        }
      }
      item.addEventListener("mouseenter", function () {
        if (wide.matches) show(name);
      });
      item.addEventListener("focus", function () {
        show(name);
      });
      item.addEventListener("mouseleave", function () {
        show(pinned);
      });
      item.addEventListener("blur", function () {
        show(pinned);
      });
      item.addEventListener("click", pin);
    });

    if (typeof ResizeObserver === "function") {
      new ResizeObserver(function () {
        if (grown) grow();
      }).observe(brain);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(grow);
    } else {
      grow();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
