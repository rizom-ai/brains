import { escapeHtml as escapeHtmlString } from "@brains/utils/string-utils";

const MERMAID_BLOCK_PATTERN =
  /<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g;

export function escapeHtml(value: unknown): string {
  return escapeHtmlString(String(value));
}

/**
 * Mermaid.js reads diagrams from `<div class="mermaid">`, not from
 * highlighted code blocks, so rewrite the fence. Its text stays escaped:
 * mermaid decodes what it reads, and an unescaped tag in a diagram would
 * run on the page.
 */
export function convertMermaidBlocks(html: string): string {
  return html.replace(MERMAID_BLOCK_PATTERN, (_match, content: string) => {
    return `<div class="mermaid">${content}</div>`;
  });
}
