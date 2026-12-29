import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Window } from "happy-dom";
import { installGlobals } from "@brains/test-utils";
import {
  etchNetwork,
  fanNetwork,
  spaceNetwork,
} from "../../src/story/mycelium";

const css = readFileSync(join(import.meta.dir, "../../src/story.css"), "utf8");

describe("the Ask room's mycelium", () => {
  test("separates crowded touch targets without moving isolated Brains or accumulating drift", () => {
    const points = [
      { x: 20, y: 45 },
      { x: 20, y: 45 },
      { x: 21, y: 49 },
      { x: 90, y: 60 },
    ];
    const original = structuredClone(points);
    const pins = spaceNetwork(points, 320, 180, 28);
    expect(points).toEqual(original);
    expect(spaceNetwork(points, 320, 180, 28)).toEqual(pins);
    expect(pins[3]).toEqual(points[3]);
    for (const [i, pin] of pins.entries()) {
      for (const other of pins.slice(i + 1)) {
        expect(
          Math.hypot((other.x - pin.x) * 3.2, (other.y - pin.y) * 1.8),
        ).toBeGreaterThan(27.98);
      }
    }
  });

  test("fans the real routes around the field without reordering Brain identities", () => {
    const field = { left: 30, right: 70, top: 40, bottom: 60 };
    const points = [
      { x: 80, y: 72 },
      { x: 18, y: 29 },
      { x: 73, y: 17 },
      { x: 10, y: 68 },
    ];
    const wide = fanNetwork(points, field, false);
    expect(
      wide.map(({ x }) =>
        x < field.left ? "left" : x > field.right ? "right" : "overlap",
      ),
    ).toEqual(["right", "left", "right", "left"]);
    expect(wide.map(({ y }) => y < 50)).toEqual([false, true, true, false]);
    const phone = fanNetwork(points, field, true);
    expect(
      phone.map(({ y }) =>
        y < field.top ? "above" : y > field.bottom ? "below" : "overlap",
      ),
    ).toEqual(["below", "above", "above", "below"]);
    expect(phone.map(({ x }) => x < 50)).toEqual([false, true, false, true]);
    expect(wide[0]?.transform).toStartWith("translate(70 50)");
    expect(phone[0]?.transform).toStartWith("translate(50 60)");
    expect(fanNetwork([], field, false)).toEqual([]);
    for (const count of [1, 3]) {
      const tips = fanNetwork(points.slice(0, count), field, false);
      expect(tips.filter(({ x }) => x < field.left)).toHaveLength(
        Math.ceil(count / 2),
      );
      expect(tips.filter(({ x }) => x > field.right)).toHaveLength(
        Math.floor(count / 2),
      );
    }
  });

  test("etches repeatable filaments along the actual route and batches the roots and spores", () => {
    const window = new Window();
    const { document } = window;
    const restore = installGlobals({ document });
    function etch(): string {
      document.body.innerHTML =
        '<svg><path class="net-thread" d="M50 50L70 50" /></svg>';
      const thread = document.querySelector(".net-thread");
      if (!thread) throw new Error("Missing route");
      Object.assign(thread, {
        getTotalLength: () => 20,
        getPointAtLength: (distance: number) => ({ x: 50 + distance, y: 50 }),
      });
      etchNetwork();
      expect(thread.getAttribute("d")).toBe("M50 50L70 50");
      expect(document.querySelectorAll("path")).toHaveLength(4);
      const strands = document.querySelector("path");
      expect(strands?.getAttribute("pathLength")).toBe("7");
      const outlines = [
        strands?.getAttribute("d"),
        ...[1, 2, 3].map((turn) =>
          strands?.style.getPropertyValue(`--weave-${turn}`),
        ),
      ];
      expect(new Set(outlines).size).toBe(4);
      for (const d of outlines) {
        // Matching path commands can interpolate without jumping. Each
        // filament stays anchored to the origin and its Brain at every phase.
        expect(d?.match(/M50\.00 50\.00/g)).toHaveLength(7);
        expect(d?.match(/L70\.00 50\.00/g)).toHaveLength(7);
        expect(d?.match(/L/g)?.length).toBe(outlines[0]?.match(/L/g)?.length);
      }
      for (const name of ["strands", "roots", "spores"]) {
        const d = document.querySelector(`.net-${name}`)?.getAttribute("d");
        expect(d).toMatch(/^M/);
        expect(d).not.toMatch(/NaN|Infinity/);
      }
      return document.body.innerHTML;
    }
    try {
      expect(etch()).toBe(etch());
    } finally {
      restore();
    }
  });

  test("the network grows in once and supports pausing and resuming the tide", () => {
    const window = new Window();
    const { document } = window;
    const restore = installGlobals({ document });
    try {
      document.body.innerHTML =
        '<div class="net-art"><svg><g class="net-habitat"></g></svg></div>';
      etchNetwork();
      const art = document.querySelector(".net-art");
      expect(art?.classList.contains("net-seeding")).toBe(true);
      document.querySelector("svg")?.dispatchEvent(
        Object.assign(new window.Event("animationend", { bubbles: true }), {
          animationName: "net-emerge",
        }),
      );
      expect(art?.classList.contains("net-seeding")).toBe(false);
      const motion = document.querySelector("button");
      motion?.click();
      expect(document.querySelector(".net-art.net-still")).not.toBeNull();
      expect(motion?.getAttribute("aria-label")).toBe(
        "Resume network animation",
      );
      motion?.click();
      expect(document.querySelector(".net-art.net-still")).toBeNull();
    } finally {
      restore();
      window.close();
    }
  });

  test("uses the theme's daylight mark and source colour, with names and kinds visible at rest", () => {
    expect(css).toContain("/brand/mark-inverse.svg");
    expect(css).toMatch(/\[data-theme="light"\] \.net-origin \{[^}]*mark\.svg/);
    expect(css).toMatch(
      /\.net-layer \.is-hot \{[^}]*color: var\(--color-secondary-text\)/,
    );
    expect(css).toMatch(
      /\.net-mark\[data-kind="team"\] i \{[^}]*border-radius: 2px/,
    );
    expect(css).toMatch(
      /\.net-mark\[data-kind="organization"\] i \{[^}]*rotate: 45deg/,
    );
    expect(css).toMatch(/\.net-name \{[^}]*var\(--font-label\)/);
    expect(css).not.toMatch(/\.net-name \{[^}]*opacity: 0;/);
  });

  test("the stem grows only on demand; return travel follows lit routes, not a continuous animation", () => {
    const motion = css
      .split("@media (prefers-reduced-motion: no-preference) {")
      .at(-1)
      ?.split("@media (prefers-reduced-motion: reduce)")[0];
    expect(css).toMatch(/\.net-pulse \{\s*display: none;/);
    expect(motion).toMatch(/\.net-stem path \{[^}]*animation: net-grow/);
    expect(motion).not.toContain(".asking .net-pulse");
    expect(motion).toMatch(
      /\.net-reply\.is-outgoing \.net-pulse,[^}]*animation: net-travel/,
    );
    expect(motion).toMatch(
      /\.net-reply\.is-lit \.net-pulse \{[^}]*animation-direction: reverse/,
    );
    expect(motion).toContain(
      ".net-layer.tracing .net-reply.is-hot .net-thread",
    );
    expect(motion).toMatch(
      /\.tracing \.net-stem path:last-child \{[^}]*animation: net-trace 0\.42s 0\.5s/,
    );
    expect(motion).toMatch(
      /\.tracing\.at-origin \.net-stem path:last-child \{[^}]*animation-delay: 0s/,
    );
    // Only the idle tide loops. A question and its return stay one-shot.
    expect(motion?.match(/[^\n]*infinite[^\n]*/g)).toHaveLength(2);
    expect(motion).toMatch(/animation: net-heart [^;]*infinite;/);
    expect(motion).toMatch(/--tide: [^;]*var\(--phase\)[^;]*infinite;/);
    expect(motion).toContain("net-weave var(--tide) paused");
    expect(motion).toContain("net-weave var(--tide),");
    expect(motion).toContain("net-drift var(--tide)");
    expect(motion).toContain("animation-play-state: paused");
  });
});
