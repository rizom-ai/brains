import { EXPLORER_SCRIPT } from "./explorer-script";

export const DASHBOARD_UI_SCRIPT: string = `${EXPLORER_SCRIPT}
(function () {
  function ownedBy(root, selector, rootSelector) {
    return Array.prototype.slice.call(root.querySelectorAll(selector)).filter(function (node) {
      return node.closest(rootSelector) === root;
    });
  }

  // A map wider than a phone pans; it opens on its centre the first time it
  // can be measured (a hidden tab cannot), then keeps where it was left.
  function centreMaps(root) {
    root.querySelectorAll("[data-map-pan], .proximity-pan").forEach(function (pan) {
      if (pan.hasAttribute("data-map-centred")) return;
      var overflow = pan.scrollWidth - pan.clientWidth;
      if (pan.clientWidth === 0 || overflow <= 0) return;
      pan.scrollLeft = overflow / 2;
      pan.setAttribute("data-map-centred", "");
    });
  }

  // A pan that scrolls is a named tab stop, so the keyboard reaches it and
  // the arrow keys pan it; one that fits is no tab stop at all. Each pan is
  // watched, since a tab shown or a window resized changes whether it fits.
  function syncPan(pan) {
    var label = pan.getAttribute("data-map-pan-label");
    if (!label || pan.clientWidth === 0) return;
    if (pan.scrollWidth > pan.clientWidth + 1) {
      pan.setAttribute("tabindex", "0");
      pan.setAttribute("role", "group");
      pan.setAttribute("aria-label", label);
    } else {
      pan.removeAttribute("tabindex");
      pan.removeAttribute("role");
      pan.removeAttribute("aria-label");
    }
  }

  function syncPans(root) {
    root.querySelectorAll("[data-map-pan-label]").forEach(syncPan);
  }

  function watchPans(root) {
    if (typeof ResizeObserver !== "function") return;
    var observer = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        syncPan(entry.target);
      });
    });
    root.querySelectorAll("[data-map-pan-label]").forEach(function (pan) {
      observer.observe(pan);
    });
  }

  // Text that carries meaning never renders below 11px. An SVG map scales its
  // text with its viewBox, so each label is sized for the scale the map is
  // drawn at (a hidden tab cannot be measured, so it is sized when shown).
  // A label that then runs off the map is moved back inside it; one that
  // still collides with an earlier label, or with words laid over the map,
  // is hidden rather than shrunk, since the index, legend and tooltips
  // beside each map carry the same words.
  var MAP_TEXT_FLOOR = 11;
  var MAP_TEXT_INSET = 4;

  function drawnScale(element) {
    var matrix = element.getScreenCTM ? element.getScreenCTM() : null;
    return matrix ? Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)) : 0;
  }

  function boxesOverlap(a, b) {
    return (
      a.left < b.right + 2 &&
      a.right + 2 > b.left &&
      a.top < b.bottom + 2 &&
      a.bottom + 2 > b.top
    );
  }

  // Words the page lays over a map (its coordinates, its count and legend)
  // stay put, so a label gives way to them as it does to an earlier label.
  function overlayBoxes(svg) {
    var pan = svg.closest("[data-map-pan], .proximity-pan") || svg;
    var frame = pan.parentElement;
    if (!frame) return [];
    var boxes = [];
    var walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      var element = node.parentElement;
      if (!node.textContent.trim() || !element || pan.contains(element)) continue;
      var range = document.createRange();
      range.selectNodeContents(node);
      var box = range.getBoundingClientRect();
      if (box.width && box.height) boxes.push(box);
    }
    return boxes;
  }

  function floorMapText(svg) {
    var matrix = svg.getScreenCTM ? svg.getScreenCTM() : null;
    var view = svg.viewBox && svg.viewBox.baseVal;
    if (!matrix || !view || !view.width || !drawnScale(svg)) return;
    var bounds = {
      left: matrix.e + view.x * matrix.a + MAP_TEXT_INSET,
      right: matrix.e + (view.x + view.width) * matrix.a - MAP_TEXT_INSET,
    };
    var texts = Array.prototype.slice.call(svg.querySelectorAll("text"));
    var runs = Array.prototype.slice.call(svg.querySelectorAll("text, tspan"));
    runs.forEach(function (run) {
      run.style.removeProperty("font-size");
      run.style.removeProperty("display");
    });
    texts.forEach(function (text) {
      if (!text.hasAttribute("data-map-text-x"))
        text.setAttribute("data-map-text-x", text.getAttribute("x") || "0");
      text.setAttribute("x", text.getAttribute("data-map-text-x"));
      if (text.hasAttribute('data-knowledge-label')) {
        if (!text.hasAttribute('data-map-text-y')) text.setAttribute('data-map-text-y', text.getAttribute('y'));
        text.setAttribute('y', text.getAttribute('data-map-text-y'));
      }
    });
    runs.forEach(function (run) {
      var scale = drawnScale(run);
      var size = parseFloat(window.getComputedStyle(run).fontSize);
      if (scale && size * scale < MAP_TEXT_FLOOR)
        // A hair over the floor, so rounding never draws it at 10.99px.
        run.style.setProperty("font-size", (MAP_TEXT_FLOOR * 1.001) / scale + "px");
    });
    var placed = overlayBoxes(svg);
    // Labels must never cover a selectable topic, especially on a phone.
    var pins = new Map();
    svg.querySelectorAll('.knowledge-zone-ring').forEach(function (ring) {
      var box = ring.getBoundingClientRect();
      pins.set(ring.parentElement, box);
      placed.push(box);
    });
    texts.forEach(function (text) {
      // Labels a dense map reveals only on hover or focus claim no space.
      if (text.checkVisibility && !text.checkVisibility({ opacityProperty: true })) return;
      var box = text.getBoundingClientRect();
      if (!box.width) return;
      var shift =
        box.left < bounds.left
          ? bounds.left - box.left
          : box.right > bounds.right
            ? bounds.right - box.right
            : 0;
      if (shift) {
        text.setAttribute(
          "x",
          String(parseFloat(text.getAttribute("data-map-text-x")) + shift / drawnScale(text)),
        );
        box = text.getBoundingClientRect();
      }
      function clear(candidate) {
        return candidate.left >= bounds.left - 0.5 && candidate.right <= bounds.right + 0.5 &&
          !placed.some(function (other) { return boxesOverlap(candidate, other); });
      }
      var pin = pins.get(text.parentElement);
      if (pin && !clear(box)) {
        // Try the other sides of the actual anchor before dropping its name.
        var cx = pin.left + pin.width / 2, cy = pin.top + pin.height / 2;
        var left = Math.max(bounds.left, Math.min(bounds.right - box.width, cx - box.width / 2));
        var slots = [[left, pin.top - box.height - 5], [left, pin.bottom + 5],
          [pin.left - box.width - 5, cy - box.height / 2], [pin.right + 5, cy - box.height / 2]];
        for (var slot of slots) {
          var candidate = new DOMRect(slot[0], slot[1], box.width, box.height);
          if (candidate.top < matrix.f + 4 || candidate.bottom > matrix.f + view.height * matrix.d - 4 || !clear(candidate)) continue;
          text.setAttribute('x', parseFloat(text.getAttribute('x')) + (candidate.left - box.left) / matrix.a);
          text.setAttribute('y', parseFloat(text.getAttribute('y')) + (candidate.top - box.top) / matrix.d);
          box = text.getBoundingClientRect();
          break;
        }
      }
      if (!clear(box)) {
        text.style.setProperty("display", "none");
        return;
      }
      placed.push(box);
    });
  }

  function floorMaps(root) {
    root.querySelectorAll("svg[viewBox]:has(text)").forEach(floorMapText);
  }

  function setupTabs(root) {
    var tabs = ownedBy(root, "[data-ui-tab]", "[data-ui-tabs]");
    var panels = ownedBy(root, "[data-ui-panel]", "[data-ui-tabs]");
    var useHash = root.hasAttribute("data-ui-tabs-hash");
    var stateAttribute = root.getAttribute("data-ui-tabs-state-attribute");
    var fallback = root.getAttribute("data-ui-tabs-default") || "";
    if (!tabs.length || !panels.length) return;

    function panelExists(value) {
      return panels.some(function (panel) {
        return panel.getAttribute("data-ui-panel") === value;
      });
    }

    function resolveValue() {
      var hashValue = useHash ? window.location.hash.replace(/^#/, "") : "";
      if (hashValue && panelExists(hashValue)) return hashValue;
      if (fallback && panelExists(fallback)) return fallback;
      return panels[0].getAttribute("data-ui-panel") || "";
    }

    function activate(value, updateHash) {
      root.setAttribute("data-ui-tabs-active", value);
      if (stateAttribute) root.setAttribute(stateAttribute, value);

      tabs.forEach(function (tab) {
        var active = tab.getAttribute("data-ui-tab") === value;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", active ? "true" : "false");
        tab.setAttribute("tabindex", active ? "0" : "-1");
        if (tab.hasAttribute("aria-pressed")) {
          tab.setAttribute("aria-pressed", active ? "true" : "false");
        }
      });

      panels.forEach(function (panel) {
        var active = panel.getAttribute("data-ui-panel") === value;
        panel.classList.toggle("is-active", active);
        panel.toggleAttribute("hidden", !active);
      });
      floorMaps(document);
      centreMaps(document);
      syncPans(document);

      if (useHash && updateHash && window.history && window.history.pushState) {
        window.history.pushState(null, "", "#" + value);
      }
    }

    root.addEventListener("click", function (event) {
      var target = event.target;
      var tab = target && target.closest ? target.closest("[data-ui-tab]") : null;
      if (!tab || tab.closest("[data-ui-tabs]") !== root) return;
      var value = tab.getAttribute("data-ui-tab");
      if (!value || !panelExists(value)) return;
      event.preventDefault();
      activate(value, true);
    });

    root.addEventListener("keydown", function (event) {
      var target = event.target;
      var tab = target && target.closest ? target.closest("[data-ui-tab]") : null;
      if (!tab || tab.closest("[data-ui-tabs]") !== root) return;

      var tabList = tab.closest('[role="tablist"]');
      var vertical = tabList && tabList.getAttribute("aria-orientation") === "vertical";
      var currentIndex = tabs.indexOf(tab);
      var nextIndex = currentIndex;

      if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else if ((!vertical && event.key === "ArrowRight") || (vertical && event.key === "ArrowDown")) {
        nextIndex = (currentIndex + 1) % tabs.length;
      } else if ((!vertical && event.key === "ArrowLeft") || (vertical && event.key === "ArrowUp")) {
        nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      } else {
        return;
      }

      var nextTab = tabs[nextIndex];
      var nextValue = nextTab && nextTab.getAttribute("data-ui-tab");
      if (!nextTab || !nextValue || !panelExists(nextValue)) return;
      event.preventDefault();
      nextTab.focus();
      activate(nextValue, true);
    });

    root.classList.add("ui-tabs-ready");
    activate(resolveValue(), false);

    if (useHash) {
      window.addEventListener("hashchange", function () {
        activate(resolveValue(), false);
      });
      if (window.location.hash && typeof window.scrollTo === "function") {
        window.addEventListener("load", function () {
          window.scrollTo(0, 0);
        }, { once: true });
      }
    }
  }

  function parseFilterValues(item) {
    var raw = item.getAttribute("data-ui-filter-values");
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function setupFilter(root) {
    var controls = ownedBy(root, "[data-ui-filter-value]", "[data-ui-filter]");
    var items = ownedBy(root, "[data-ui-filter-values]", "[data-ui-filter]");
    var emptyStates = ownedBy(root, "[data-ui-filter-empty]", "[data-ui-filter]");
    var tools = ownedBy(root, "[data-ui-filter-tools]", "[data-ui-filter]")[0] || null;
    var search = ownedBy(root, "[data-ui-filter-search]", "[data-ui-filter]")[0] || null;
    var toggle = ownedBy(root, "[data-ui-filter-toggle]", "[data-ui-filter]")[0] || null;
    var toggleLabel = ownedBy(root, "[data-ui-filter-toggle-label]", "[data-ui-filter]")[0] || null;
    var allValue = root.getAttribute("data-ui-filter-all") || "all";
    var fallback = root.getAttribute("data-ui-filter-default") || allValue;
    var visibleLimit = Number(root.getAttribute("data-ui-filter-visible-options")) || controls.length;
    var hasOverflow = controls.length > visibleLimit;
    var expanded = false;
    if (!controls.length) return;

    function updateControlVisibility() {
      var query = search ? search.value.trim().toLowerCase() : "";
      var activeValue = root.getAttribute("data-ui-filter-active") || fallback;
      controls.forEach(function (control, index) {
        var value = control.getAttribute("data-ui-filter-value") || "";
        var label = control.getAttribute("data-ui-filter-option-label") || value;
        var matches = label.toLowerCase().indexOf(query) !== -1;
        var visible = query
          ? value === allValue || value === activeValue || matches
          : expanded || index < visibleLimit || value === activeValue;
        control.toggleAttribute("hidden", !visible);
      });

      if (tools) tools.toggleAttribute("hidden", !hasOverflow);
      if (toggle) {
        toggle.toggleAttribute("hidden", !hasOverflow || query.length > 0);
        toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
      }
      if (toggleLabel) toggleLabel.textContent = expanded ? "Show fewer" : "Show all";
    }

    function activate(value) {
      root.setAttribute("data-ui-filter-active", value);
      controls.forEach(function (control) {
        var active = control.getAttribute("data-ui-filter-value") === value;
        control.classList.toggle("is-active", active);
        control.setAttribute("aria-pressed", active ? "true" : "false");
      });
      var visibleCount = 0;
      items.forEach(function (item) {
        var values = parseFilterValues(item);
        var visible = value === allValue || values.indexOf(value) !== -1;
        item.toggleAttribute("hidden", !visible);
        if (visible) visibleCount += 1;
      });
      emptyStates.forEach(function (emptyState) {
        emptyState.toggleAttribute("hidden", visibleCount > 0);
      });
      updateControlVisibility();
    }

    root.addEventListener("click", function (event) {
      var target = event.target;
      var control = target && target.closest
        ? target.closest("[data-ui-filter-value]")
        : null;
      if (!control || control.closest("[data-ui-filter]") !== root) return;
      var value = control.getAttribute("data-ui-filter-value");
      if (value) activate(value);
    });

    if (search) {
      search.addEventListener("input", updateControlVisibility);
    }
    if (toggle) {
      toggle.addEventListener("click", function () {
        expanded = !expanded;
        updateControlVisibility();
      });
    }

    root.classList.add("ui-filter-ready");
    activate(fallback);
  }

  function spatialRelated(point) {
    var raw = point.getAttribute("data-ui-spatial-related");
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function setupSpatial(root) {
    var points = ownedBy(root, "[data-ui-spatial-point]", "[data-ui-spatial]");
    var details = ownedBy(root, "[data-ui-spatial-detail]", "[data-ui-spatial]");
    if (!points.length) return;

    function activate(id) {
      root.setAttribute("data-ui-spatial-active", id);
      var selected = points.find(function (point) {
        return point.getAttribute("data-ui-spatial-point") === id;
      });
      var related = selected ? spatialRelated(selected) : [];
      points.forEach(function (point) {
        var pointId = point.getAttribute("data-ui-spatial-point") || "";
        var pointRelated = spatialRelated(point);
        var isSelected = pointId === id;
        var isRelated = related.indexOf(pointId) !== -1 || pointRelated.indexOf(id) !== -1;
        point.toggleAttribute("data-ui-spatial-related-active", isRelated);
        point.setAttribute("aria-pressed", isSelected ? "true" : "false");
      });
      details.forEach(function (detail) {
        detail.toggleAttribute(
          "hidden",
          detail.getAttribute("data-ui-spatial-detail") !== id,
        );
      });
    }

    function clear() {
      root.removeAttribute("data-ui-spatial-active");
      points.forEach(function (point) {
        point.removeAttribute("data-ui-spatial-related-active");
        point.setAttribute("aria-pressed", "false");
      });
      details.forEach(function (detail) {
        detail.setAttribute("hidden", "");
      });
    }

    root.addEventListener("click", function (event) {
      var target = event.target;
      var point = target && target.closest
        ? target.closest("[data-ui-spatial-point]")
        : null;
      if (!point || point.closest("[data-ui-spatial]") !== root) return;
      var id = point.getAttribute("data-ui-spatial-point");
      if (id) activate(id);
    });
    root.addEventListener("focusin", function (event) {
      var target = event.target;
      var point = target && target.closest
        ? target.closest("[data-ui-spatial-point]")
        : null;
      if (!point || point.closest("[data-ui-spatial]") !== root) return;
      var id = point.getAttribute("data-ui-spatial-point");
      if (id) activate(id);
    });
    root.addEventListener("keydown", function (event) {
      if (event.key === "Escape") clear();
    });
  }

  function setupKnowledgeAtlas(root) {
    var controls = Array.prototype.slice.call(
      root.querySelectorAll("[data-knowledge-zone-ref]"),
    );
    var zones = Array.prototype.slice.call(
      root.querySelectorAll("[data-knowledge-zone]"),
    );
    if (!controls.length || !zones.length) return;
    var fallback = root.getAttribute('data-featured-zone') || controls[0].getAttribute("data-knowledge-zone-ref") || "";

    var members = root.querySelectorAll('[data-member-of]');
    var current;
    function activate(id) {
      if (current === id) return;
      current = id;
      members.forEach(function (point) {
        point.toggleAttribute('data-in-topic', point.getAttribute('data-member-of') === id);
      });
      controls.forEach(function (control) {
        var active = control.getAttribute("data-knowledge-zone-ref") === id;
        control.setAttribute("aria-pressed", active ? "true" : "false");
      });
      zones.forEach(function (zone) {
        zone.setAttribute(
          "data-map-active",
          zone.getAttribute("data-knowledge-zone") === id ? "true" : "false",
        );
      });
    }

    function topicFrom(event) {
      var target = event.target;
      var control = target && target.closest && target.closest('[data-knowledge-zone-ref], [data-knowledge-zone]');
      if (!control || control.closest('[data-knowledge-atlas]') !== root) return;
      return control.getAttribute('data-knowledge-zone-ref') || control.getAttribute('data-knowledge-zone');
    }

    // Some zones have neither a label nor a place in the short map index.
    // Keep the full name and a way back to the selected reading beside the map.
    var selectedTopic = document.querySelector('[data-selected-topic]');
    var description = root.querySelector('[data-selected-description]');
    var readings = new Map();
    function select(id) {
      if (!id) return;
      fallback = id;
      activate(id);
      var reading = readings.get(id);
      if (selectedTopic && reading) {
        selectedTopic.textContent = reading.querySelector('h2').textContent;
        selectedTopic.href = '#' + reading.id;
        selectedTopic.hidden = false;
      }
      if (selectedTopic && !reading) selectedTopic.hidden = true;
      if (description) description.textContent = reading?.querySelector('p')?.textContent || '';
    }
    document.querySelectorAll("[data-topic-link]").forEach(function (link) {
      var id = link.getAttribute("data-topic-link");
      var reading = link.closest('.brain-reading');
      if (reading) readings.set(id, reading);
      link.addEventListener("click", function () {
        select(id);
      });
    });
    root.addEventListener("click", function (event) {
      var id = topicFrom(event);
      // A phone tap near a small ring selects the nearest topic. The same
      // readings and keyboard controls remain available outside the SVG.
      if (!id && event.target.closest('svg[role="img"]')) {
        var distance = 24;
        zones.forEach(function (zone) {
          var box = zone.querySelector('circle')?.getBoundingClientRect();
          if (!box) return;
          var gap = Math.hypot(event.clientX-box.left-box.width/2, event.clientY-box.top-box.height/2);
          if (gap < distance) {distance=gap;id=zone.getAttribute('data-knowledge-zone');}
        });
      }
      select(id);
    });
    // A fragment jump can move the index under a stationary pointer. Only
    // preview when the visitor moves across it, not when the page scrolls.
    root.addEventListener("pointermove", function (event) {
      activate(topicFrom(event) || fallback);
    });
    root.addEventListener("focusin", function (event) {
      activate(topicFrom(event) || fallback);
    });
    root.addEventListener("pointerleave", function () {
      activate(fallback);
    });
    root.addEventListener("focusout", function (event) {
      if (!root.contains(event.relatedTarget)) activate(fallback);
    });

    select(fallback);
  }

  // The public page uses native section links. Widgets may still own tab sets.
  document.querySelectorAll("[data-ui-tabs]").forEach(setupTabs);

  var filterRoots = Array.prototype.slice.call(document.querySelectorAll("[data-ui-filter]"));
  filterRoots.forEach(setupFilter);

  var spatialRoots = Array.prototype.slice.call(document.querySelectorAll("[data-ui-spatial]"));
  spatialRoots.forEach(setupSpatial);

  var knowledgeAtlasRoots = Array.prototype.slice.call(
    document.querySelectorAll("[data-knowledge-atlas]"),
  );
  knowledgeAtlasRoots.forEach(setupKnowledgeAtlas);
  floorMaps(document);
  centreMaps(document);
  syncPans(document);
  watchPans(document);
  // A direct fragment may become :target only after scripts and fonts have
  // loaded. Measure the map when it actually acquires a layout box.
  if (typeof ResizeObserver === 'function') {
    var mapObserver = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.contentRect.width) floorMapText(entry.target);
      });
      centreMaps(document);
    });
    document.querySelectorAll('svg[viewBox]:has(text)').forEach(function (svg) {
      mapObserver.observe(svg);
    });
  }
  window.addEventListener("resize", function () {
    floorMaps(document);
    syncPans(document);
  });
  if (document.fonts && document.fonts.ready)
    document.fonts.ready.then(function () {
      floorMaps(document);
    });
})();`;
