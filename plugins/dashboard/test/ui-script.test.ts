import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window, type HTMLElement as HappyDOMHTMLElement } from "happy-dom";
import { installGlobals, type RestoreGlobals } from "@brains/test-utils";
import { DASHBOARD_UI_SCRIPT } from "../src/render/ui-script";

let restoreGlobals: RestoreGlobals;
let window: Window;

function element(selector: string): HappyDOMHTMLElement {
  const match = window.document.querySelector(selector);
  if (!match) throw new Error(`Missing test element: ${selector}`);
  // instanceof rather than an assertion: focus() is on HTMLElement, not
  // Element, and this narrows to it by actually checking.
  if (!(match instanceof window.HTMLElement))
    throw new Error(`Not an HTMLElement: ${selector}`);
  return match;
}

function focus(selector: string): void {
  element(selector).focus();
}

function click(selector: string): void {
  element(selector).dispatchEvent(
    new window.MouseEvent("click", { bubbles: true, cancelable: true }),
  );
}

function input(selector: string, value: string): void {
  const match = element(selector);
  if (!(match instanceof window.HTMLInputElement)) {
    throw new Error(`Not an input: ${selector}`);
  }
  match.value = value;
  match.dispatchEvent(new window.Event("input", { bubbles: true }));
}

function keydown(selector: string, key: string): void {
  element(selector).dispatchEvent(
    new window.KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
    }),
  );
}

function runScript(): void {
  eval(DASHBOARD_UI_SCRIPT);
}

beforeEach(() => {
  window = new Window({ url: "http://brain.test/dashboard" });
  restoreGlobals = installGlobals({ window, document: window.document });
});

afterEach(() => {
  window.close();
  restoreGlobals();
});

describe("dashboard tab behavior", () => {
  it("activates the default tab and synchronizes panels and ARIA state", () => {
    window.document.body.innerHTML = `
      <div data-ui-tabs data-ui-tabs-default="first">
        <div role="tablist">
          <button data-ui-tab="first" role="tab">First</button>
          <button data-ui-tab="second" role="tab">Second</button>
        </div>
        <section data-ui-panel="first">First panel</section>
        <section data-ui-panel="second">Second panel</section>
      </div>`;

    runScript();

    expect(element("[data-ui-tabs]").getAttribute("data-ui-tabs-active")).toBe(
      "first",
    );
    expect(
      element('[data-ui-tab="first"]').classList.contains("is-active"),
    ).toBe(true);
    expect(element('[data-ui-tab="first"]').getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(element('[data-ui-tab="first"]').getAttribute("tabindex")).toBe("0");
    expect(
      element('[data-ui-tab="second"]').getAttribute("aria-selected"),
    ).toBe("false");
    expect(element('[data-ui-tab="second"]').getAttribute("tabindex")).toBe(
      "-1",
    );
    expect(element('[data-ui-panel="first"]').hasAttribute("hidden")).toBe(
      false,
    );
    expect(element('[data-ui-panel="second"]').hasAttribute("hidden")).toBe(
      true,
    );
  });

  it("uses valid hashes, updates history on activation, and falls back for unknown hashes", () => {
    window.history.replaceState(null, "", "#system");
    window.document.body.innerHTML = `
      <div data-ui-tabs data-ui-tabs-hash data-ui-tabs-default="overview">
        <div role="tablist">
          <a href="#overview" data-ui-tab="overview" role="tab">Overview</a>
          <a href="#system" data-ui-tab="system" role="tab">System</a>
        </div>
        <section data-ui-panel="overview">Overview panel</section>
        <section data-ui-panel="system">System panel</section>
      </div>`;

    runScript();
    expect(element("[data-ui-tabs]").getAttribute("data-ui-tabs-active")).toBe(
      "system",
    );

    click('[data-ui-tab="overview"]');
    expect(window.location.hash).toBe("#overview");
    expect(element("[data-ui-tabs]").getAttribute("data-ui-tabs-active")).toBe(
      "overview",
    );

    window.history.replaceState(null, "", "#unknown");
    window.dispatchEvent(new window.HashChangeEvent("hashchange"));
    expect(element("[data-ui-tabs]").getAttribute("data-ui-tabs-active")).toBe(
      "overview",
    );
  });

  it("keeps nested tab roots isolated from their parent", () => {
    window.document.body.innerHTML = `
      <div id="outer" data-ui-tabs data-ui-tabs-default="outer-a">
        <div role="tablist">
          <button data-ui-tab="outer-a" role="tab">Outer A</button>
          <button data-ui-tab="outer-b" role="tab">Outer B</button>
        </div>
        <section data-ui-panel="outer-a">
          <div id="inner" data-ui-tabs data-ui-tabs-default="inner-a" data-ui-tabs-state-attribute="data-view">
            <div role="tablist">
              <button data-ui-tab="inner-a" role="tab">Inner A</button>
              <button data-ui-tab="inner-b" role="tab">Inner B</button>
            </div>
            <div data-ui-panel="inner-a">Inner A panel</div>
            <div data-ui-panel="inner-b">Inner B panel</div>
          </div>
        </section>
        <section data-ui-panel="outer-b">Outer B panel</section>
      </div>`;

    runScript();
    click('#inner [data-ui-tab="inner-b"]');

    expect(element("#inner").getAttribute("data-ui-tabs-active")).toBe(
      "inner-b",
    );
    expect(element("#inner").getAttribute("data-view")).toBe("inner-b");
    expect(element("#outer").getAttribute("data-ui-tabs-active")).toBe(
      "outer-a",
    );
    expect(element('[data-ui-panel="outer-b"]').hasAttribute("hidden")).toBe(
      true,
    );
  });

  it("supports Arrow, Home, and End keyboard navigation with roving focus", () => {
    window.document.body.innerHTML = `
      <div data-ui-tabs data-ui-tabs-default="one">
        <div role="tablist">
          <button data-ui-tab="one" role="tab">One</button>
          <button data-ui-tab="two" role="tab">Two</button>
          <button data-ui-tab="three" role="tab">Three</button>
        </div>
        <div data-ui-panel="one">One panel</div>
        <div data-ui-panel="two">Two panel</div>
        <div data-ui-panel="three">Three panel</div>
      </div>`;

    runScript();
    focus('[data-ui-tab="one"]');

    keydown('[data-ui-tab="one"]', "ArrowLeft");
    expect(
      window.document.activeElement === element('[data-ui-tab="three"]'),
    ).toBe(true);
    expect(element("[data-ui-tabs]").getAttribute("data-ui-tabs-active")).toBe(
      "three",
    );

    keydown('[data-ui-tab="three"]', "Home");
    expect(
      window.document.activeElement === element('[data-ui-tab="one"]'),
    ).toBe(true);

    keydown('[data-ui-tab="one"]', "End");
    expect(
      window.document.activeElement === element('[data-ui-tab="three"]'),
    ).toBe(true);
    expect(element('[data-ui-tab="three"]').getAttribute("tabindex")).toBe("0");
    expect(element('[data-ui-tab="one"]').getAttribute("tabindex")).toBe("-1");
  });

  it("ignores roots without a usable tab and panel set", () => {
    window.document.body.innerHTML = `
      <div id="empty" data-ui-tabs data-ui-tabs-default="missing"></div>
      <div id="tabs-only" data-ui-tabs><button data-ui-tab="one">One</button></div>`;

    expect(runScript).not.toThrow();
    expect(element("#empty").hasAttribute("data-ui-tabs-active")).toBe(false);
    expect(element("#tabs-only").hasAttribute("data-ui-tabs-active")).toBe(
      false,
    );
  });
});

describe("dashboard spatial behavior", () => {
  it("selects points on click and focus, preserves related points, and clears with Escape", () => {
    window.document.body.innerHTML = `
      <figure data-ui-spatial>
        <button id="a" data-ui-spatial-point="a" data-ui-spatial-related='["b"]' aria-pressed="false">A</button>
        <button id="b" data-ui-spatial-point="b" data-ui-spatial-related="[]" aria-pressed="false">B</button>
        <button id="c" data-ui-spatial-point="c" data-ui-spatial-related="[]" aria-pressed="false">C</button>
        <article id="detail-a" data-ui-spatial-detail="a" hidden>A detail</article>
        <article id="detail-b" data-ui-spatial-detail="b" hidden>B detail</article>
      </figure>`;

    runScript();
    click("#a");

    expect(
      element("[data-ui-spatial]").getAttribute("data-ui-spatial-active"),
    ).toBe("a");
    expect(element("#a").getAttribute("aria-pressed")).toBe("true");
    expect(element("#a").getAttribute("aria-pressed")).toBe("true");
    expect(element("#b").hasAttribute("data-ui-spatial-related-active")).toBe(
      true,
    );
    expect(element("#c").hasAttribute("data-ui-spatial-related-active")).toBe(
      false,
    );
    expect(element("#detail-a").hasAttribute("hidden")).toBe(false);

    focus("#b");
    expect(
      element("[data-ui-spatial]").getAttribute("data-ui-spatial-active"),
    ).toBe("b");
    expect(element("#detail-b").hasAttribute("hidden")).toBe(false);

    keydown("#b", "Escape");
    expect(
      element("[data-ui-spatial]").hasAttribute("data-ui-spatial-active"),
    ).toBe(false);
    expect(element("#b").getAttribute("aria-pressed")).toBe("false");
    expect(element("#detail-b").hasAttribute("hidden")).toBe(true);
  });
});

describe("dashboard knowledge atlas behavior", () => {
  it("retains the full reading and selection when the map scrolls under the pointer", () => {
    window.document.body.innerHTML = `
      <article class="brain-reading" id="topics-14">
        <h2>Knowledge &amp; memory</h2>
        <a href="#knowledge" data-topic-link="memory">Show on map</a>
      </article>
      <a data-selected-topic hidden></a>
      <div data-knowledge-atlas>
        <div data-knowledge-zone="governance"></div>
        <div data-knowledge-zone="memory"></div>
        <button data-knowledge-zone-ref="governance">Governance</button>
      </div>`;
    runScript();
    click("[data-topic-link]");
    const back = element("[data-selected-topic]");
    expect(back.hidden).toBe(false);
    expect(back.getAttribute("href")).toBe("#topics-14");
    expect(back.textContent).toContain("Knowledge & memory");
    const control = element("[data-knowledge-zone-ref]");
    const selected = element('[data-knowledge-zone="memory"]');
    control.dispatchEvent(new window.Event("pointerover", { bubbles: true }));
    expect(selected.getAttribute("data-map-active")).toBe("true");
    control.dispatchEvent(new window.Event("pointermove", { bubbles: true }));
    expect(selected.getAttribute("data-map-active")).toBe("false");
    element("[data-knowledge-atlas]").dispatchEvent(
      new window.Event("pointerleave"),
    );
    expect(selected.getAttribute("data-map-active")).toBe("true");
  });

  it("links territory focus to its map contour and restores the leading territory", () => {
    window.document.body.innerHTML = `
      <a href="#knowledge" data-topic-link="learning">Learning</a>
      <div data-knowledge-atlas>
        <div data-knowledge-zone="governance" class="knowledge-zone"></div>
        <div data-knowledge-zone="learning" class="knowledge-zone"></div>
        <button data-knowledge-zone-ref="governance" aria-pressed="false">Governance</button>
        <button data-knowledge-zone-ref="learning" aria-pressed="false">Learning</button>
      </div>
      <button id="outside">Outside</button>`;

    runScript();

    expect(
      element('[data-knowledge-zone="governance"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("true");
    expect(
      element('[data-knowledge-zone-ref="governance"]').getAttribute(
        "aria-pressed",
      ),
    ).toBe("true");

    focus('[data-knowledge-zone-ref="learning"]');
    expect(
      element('[data-knowledge-zone-ref="learning"]').getAttribute(
        "aria-pressed",
      ),
    ).toBe("true");
    expect(
      element('[data-knowledge-zone-ref="governance"]').getAttribute(
        "aria-pressed",
      ),
    ).toBe("false");
    expect(
      element('[data-knowledge-zone-ref="learning"]').classList.contains(
        "is-active",
      ),
    ).toBe(false);
    expect(
      element('[data-knowledge-zone="learning"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("true");
    expect(
      element('[data-knowledge-zone="governance"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("false");
    expect(
      element('[data-knowledge-zone="learning"]').classList.contains(
        "is-active",
      ),
    ).toBe(false);

    focus("#outside");
    expect(
      element('[data-knowledge-zone="governance"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("true");

    click('[data-topic-link="learning"]');
    focus('[data-knowledge-zone-ref="governance"]');
    focus("#outside");
    expect(
      element('[data-knowledge-zone="learning"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("true");
    click('[data-knowledge-zone-ref="governance"]');
    expect(
      element('[data-knowledge-zone="governance"]').getAttribute(
        "data-map-active",
      ),
    ).toBe("true");
  });
});

describe("dashboard filter behavior", () => {
  it("filters multi-value rows, updates controls, and reveals an empty state", () => {
    window.document.body.innerHTML = `
      <div data-ui-filter data-ui-filter-default="all" data-ui-filter-all="all">
        <button data-ui-filter-value="all">All</button>
        <button data-ui-filter-value="research">Research</button>
        <button data-ui-filter-value="missing">Missing</button>
        <ul>
          <li id="research" data-ui-filter-values='["research","writing"]'>Research</li>
          <li id="operations" data-ui-filter-values='["operations"]'>Operations</li>
        </ul>
        <p data-ui-filter-empty hidden>No matches.</p>
      </div>`;

    runScript();
    expect(
      element("[data-ui-filter]").getAttribute("data-ui-filter-active"),
    ).toBe("all");
    expect(
      element('[data-ui-filter-value="all"]').getAttribute("aria-pressed"),
    ).toBe("true");

    click('[data-ui-filter-value="research"]');
    expect(element("#research").hasAttribute("hidden")).toBe(false);
    expect(element("#operations").hasAttribute("hidden")).toBe(true);
    expect(element("[data-ui-filter-empty]").hasAttribute("hidden")).toBe(true);

    click('[data-ui-filter-value="missing"]');
    expect(element("#research").hasAttribute("hidden")).toBe(true);
    expect(element("#operations").hasAttribute("hidden")).toBe(true);
    expect(element("[data-ui-filter-empty]").hasAttribute("hidden")).toBe(
      false,
    );
    expect(
      element('[data-ui-filter-value="missing"]').getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("searches complete option sets while initially collapsing overflow", () => {
    const tagControls = Array.from({ length: 14 }, (_, index) => {
      const number = index + 1;
      return `<button data-ui-filter-value="tag-${number}" data-ui-filter-option-label="tag ${number}">Tag ${number}</button>`;
    }).join("");
    window.document.body.innerHTML = `
      <div data-ui-filter data-ui-filter-default="all" data-ui-filter-all="all" data-ui-filter-visible-options="12">
        <div data-ui-filter-tools>
          <input type="search" data-ui-filter-search aria-label="Search filters">
          <button type="button" data-ui-filter-toggle aria-expanded="false"><span data-ui-filter-toggle-label>Show all</span></button>
        </div>
        <button data-ui-filter-value="all" data-ui-filter-option-label="all">All</button>
        ${tagControls}
      </div>`;

    runScript();

    expect(
      element('[data-ui-filter-value="tag-11"]').hasAttribute("hidden"),
    ).toBe(false);
    expect(
      element('[data-ui-filter-value="tag-12"]').hasAttribute("hidden"),
    ).toBe(true);
    expect(element("[data-ui-filter-toggle]").hasAttribute("hidden")).toBe(
      false,
    );

    input("[data-ui-filter-search]", "tag 14");
    expect(
      element('[data-ui-filter-value="tag-1"]').hasAttribute("hidden"),
    ).toBe(true);
    expect(
      element('[data-ui-filter-value="tag-14"]').hasAttribute("hidden"),
    ).toBe(false);
    expect(element("[data-ui-filter-toggle]").hasAttribute("hidden")).toBe(
      true,
    );

    click('[data-ui-filter-value="tag-14"]');
    input("[data-ui-filter-search]", "tag 2");
    expect(
      element('[data-ui-filter-value="tag-14"]').hasAttribute("hidden"),
    ).toBe(false);
    input("[data-ui-filter-search]", "");
    expect(
      element('[data-ui-filter-value="tag-14"]').hasAttribute("hidden"),
    ).toBe(false);

    click("[data-ui-filter-toggle]");
    expect(
      element("[data-ui-filter-toggle]").getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      element('[data-ui-filter-value="tag-12"]').hasAttribute("hidden"),
    ).toBe(false);
  });

  it("keeps nested filters isolated and treats malformed row values as empty", () => {
    window.document.body.innerHTML = `
      <div id="outer-filter" data-ui-filter data-ui-filter-default="all">
        <button data-ui-filter-value="all">All</button>
        <button data-ui-filter-value="research">Research</button>
        <div id="outer-row" data-ui-filter-values='["research","writing"]'>
          <div id="inner-filter" data-ui-filter data-ui-filter-default="all">
            <button data-ui-filter-value="all">All</button>
            <button data-ui-filter-value="beta">Beta</button>
            <span id="inner-alpha" data-ui-filter-values='["alpha"]'>Alpha</span>
            <span id="inner-beta" data-ui-filter-values='["beta"]'>Beta</span>
          </div>
        </div>
        <div id="malformed" data-ui-filter-values="not-json">Malformed</div>
      </div>`;

    runScript();
    click('#outer-filter > [data-ui-filter-value="research"]');
    click('#inner-filter [data-ui-filter-value="beta"]');

    expect(element("#outer-filter").getAttribute("data-ui-filter-active")).toBe(
      "research",
    );
    expect(element("#inner-filter").getAttribute("data-ui-filter-active")).toBe(
      "beta",
    );
    expect(element("#outer-row").hasAttribute("hidden")).toBe(false);
    expect(element("#malformed").hasAttribute("hidden")).toBe(true);
    expect(element("#inner-alpha").hasAttribute("hidden")).toBe(true);
    expect(element("#inner-beta").hasAttribute("hidden")).toBe(false);
  });
});

describe("dashboard map pans", () => {
  function sized(
    selector: string,
    scrollWidth: number,
    clientWidth: number,
  ): void {
    const pan = element(selector);
    Object.defineProperty(pan, "scrollWidth", {
      configurable: true,
      value: scrollWidth,
    });
    Object.defineProperty(pan, "clientWidth", {
      configurable: true,
      value: clientWidth,
    });
  }

  it("makes a pan a named tab stop only while it scrolls", () => {
    window.document.body.innerHTML = `
      <div id="wide" data-map-pan data-map-pan-label="Knowledge map"><svg></svg></div>
      <div id="fits" class="proximity-pan" data-map-pan-label="Agent proximity map" tabindex="0" role="group" aria-label="stale"><svg></svg></div>`;
    sized("#wide", 700, 350);
    sized("#fits", 900, 900);

    runScript();

    const wide = element("#wide");
    expect(wide.getAttribute("tabindex")).toBe("0");
    expect(wide.getAttribute("role")).toBe("group");
    expect(wide.getAttribute("aria-label")).toBe("Knowledge map");
    const fits = element("#fits");
    expect(fits.hasAttribute("tabindex")).toBe(false);
    expect(fits.hasAttribute("role")).toBe(false);
    expect(fits.hasAttribute("aria-label")).toBe(false);

    // A wider window: the map fits, so it stops being a tab stop.
    sized("#wide", 900, 900);
    window.dispatchEvent(new window.Event("resize"));
    expect(wide.hasAttribute("tabindex")).toBe(false);
  });
});
