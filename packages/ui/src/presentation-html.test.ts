import { describe, it, expect } from "bun:test";
import { convertMermaidBlocks } from "./presentation-html";

describe("convertMermaidBlocks", () => {
  it("should convert mermaid code blocks to divs", () => {
    const html =
      '<pre><code class="language-mermaid">graph TD\nA--&gt;B</code></pre>';
    const result = convertMermaidBlocks(html);
    expect(result).toBe('<div class="mermaid">graph TD\nA--&gt;B</div>');
  });

  it("should leave the text inside mermaid blocks escaped", () => {
    const html =
      '<pre><code class="language-mermaid">A--&gt;B\nC&lt;--D\n&lt;script&gt;</code></pre>';
    const result = convertMermaidBlocks(html);
    expect(result).toBe(
      '<div class="mermaid">A--&gt;B\nC&lt;--D\n&lt;script&gt;</div>',
    );
  });

  it("should not modify non-mermaid code blocks", () => {
    const html =
      '<pre><code class="language-javascript">const x = 1;</code></pre>';
    const result = convertMermaidBlocks(html);
    expect(result).toBe(html);
  });

  it("should handle multiple mermaid blocks", () => {
    const html = [
      '<pre><code class="language-mermaid">graph TD\nA--&gt;B</code></pre>',
      "<p>Some text</p>",
      '<pre><code class="language-mermaid">sequenceDiagram\nA-&gt;&gt;B: Hello</code></pre>',
    ].join("\n");
    const result = convertMermaidBlocks(html);
    expect(result).toContain('<div class="mermaid">graph TD\nA--&gt;B</div>');
    expect(result).toContain(
      '<div class="mermaid">sequenceDiagram\nA-&gt;&gt;B: Hello</div>',
    );
    expect(result).toContain("<p>Some text</p>");
  });

  it("should handle empty mermaid block", () => {
    const html = '<pre><code class="language-mermaid"></code></pre>';
    const result = convertMermaidBlocks(html);
    expect(result).toBe('<div class="mermaid"></div>');
  });

  it("should pass through html without any code blocks", () => {
    const html = "<p>Just a paragraph</p>";
    const result = convertMermaidBlocks(html);
    expect(result).toBe(html);
  });
});
