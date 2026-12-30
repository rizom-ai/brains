/** @jsxImportSource react */
import { installDomGlobals } from "@brains/test-utils";
import { expect, mock, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Diagram } from "./diagram";
import { DiagramDrawing, StudioMarkdown } from "./studio-markdown";

const chart = (source: string): string => `\`\`\`mermaid\n${source}\n\`\`\``;
const picture: Diagram = {
  src: "data:image/svg+xml,x",
  width: 200,
  height: 100,
  least: 120,
  title: "Money flows",
};

test.each(["document", "reader", "assist", "chat"] as const)(
  "%s draws a diagram, keeps the text of a broken one, and leaves code alone",
  async (presentation) => {
    const window = new Window();
    const restore = installDomGlobals(window);
    const draw = mock(async (source: string): Promise<Diagram> => {
      if (source.includes("broken")) throw new Error("cannot be drawn");
      return picture;
    });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () =>
        root.render(
          <DiagramDrawing.Provider value={draw}>
            <StudioMarkdown presentation={presentation}>
              {[
                chart("A --> B"),
                chart("broken"),
                "```ts\nconst a = 1;\n```",
              ].join("\n\n")}
            </StudioMarkdown>
          </DiagramDrawing.Provider>,
        ),
      );
      // Its text is there until the picture is.
      expect(host.textContent).toContain("A --> B");
      await act(async () => Bun.sleep(350));
      const [drawn, broken, code] = host.querySelectorAll("figure");
      const image = drawn?.querySelector("img");
      expect(image?.getAttribute("alt")).toBe("Money flows");
      expect(image?.style.minWidth).toBe("120px");
      expect(drawn?.textContent).not.toContain("A --> B");
      expect(broken?.querySelector("img")).toBeNull();
      expect(broken?.textContent).toContain("mermaid, cannot be drawn");
      expect(broken?.querySelector("pre")?.textContent).toContain("broken");
      expect(code?.querySelector("img")).toBeNull();
      expect(draw).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => root.unmount());
      restore();
      await window.happyDOM.close();
    }
  },
);
