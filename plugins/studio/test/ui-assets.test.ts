import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { z } from "@brains/utils/zod";

import { studioAssetManifestSchema as manifestSchema } from "../src/ui-assets";
const uiDirectory = join(import.meta.dir, "..", "dist", "ui");

function readManifest(): z.output<typeof manifestSchema> {
  return manifestSchema.parse(
    JSON.parse(
      readFileSync(join(uiDirectory, "studio-asset-manifest.json"), "utf8"),
    ),
  );
}

describe("Studio split UI assets", () => {
  it("emits one bounded manifest with lazy native Account and Chat chunks", () => {
    const manifest = readManifest();
    const entries = Object.entries(manifest.assets);

    expect(manifest.entrypoints.script).toMatch(
      /^studio-app-[a-zA-Z0-9]+\.js$/,
    );
    expect(manifest.entrypoints.stylesheet).toMatch(
      /^studio-app-[a-zA-Z0-9]+\.css$/,
    );
    expect(
      entries.every(
        ([publicPath, filePath]) =>
          /^(?:studio-app-[a-zA-Z0-9]+\.(?:js|css|js\.map)|studio-chunks\/[A-Za-z0-9_-]+\.(?:js|js\.map))$/.test(
            publicPath,
          ) &&
          /^(?:studio-app-[a-zA-Z0-9]+\.(?:js|css|js\.map)|studio-chunks\/[A-Za-z0-9_-]+\.(?:js|js\.map))$/.test(
            filePath,
          ),
      ),
    ).toBe(true);

    const accountEntry = entries.find(([publicPath]) =>
      /^studio-chunks\/account-view-[a-z0-9]+\.js$/.test(publicPath),
    );
    expect(accountEntry).toBeDefined();
    if (!accountEntry) throw new Error("Missing lazy Account asset");

    const stylesheet = readFileSync(
      join(uiDirectory, manifest.entrypoints.stylesheet),
      "utf8",
    );
    const operatorCSS = readFileSync(
      join(
        import.meta.dir,
        "../../../shared/operator-view-react/dist/stylex.css",
      ),
      "utf8",
    ).trim();
    expect(operatorCSS.length).toBeGreaterThan(50);
    expect(stylesheet).toContain(operatorCSS);
    expect(stylesheet).toContain("var(--console-accent)");
    expect(stylesheet).not.toContain("insertRule");
    expect(stylesheet).toContain('[data-editor="codemirror6"] .cm-scroller');
    expect(stylesheet).toContain('[data-editor="codemirror6"] .cm-content');
    expect(stylesheet).not.toContain(".body-source .cm-");
    expect(stylesheet).not.toContain(".body-panes.split");
    // The sidebar and Browse breakpoint must ship as CSS, including styles
    // used by lazy native Chat and Account.
    expect(stylesheet).toContain("grid-template-columns:232px minmax(0,1fr)");
    expect(stylesheet).toContain(
      "grid-template-columns:36px minmax(0,1fr) auto",
    );
    // A phone row gives the title the width; with a cover, a thumbnail too.
    expect(stylesheet).toMatch(
      /grid-template-columns:24px minmax\(0,1fr\)[;}]/,
    );
    expect(stylesheet).toContain(
      "grid-template-columns:36px 64px minmax(0,1fr) auto",
    );
    // A phone cover trails the title. Only pickable rows reserve a 44px mark.
    expect(stylesheet).toContain("grid-template-columns:minmax(0,1fr) auto");
    expect(stylesheet).toContain(
      "grid-template-columns:44px minmax(0,1fr) auto",
    );
    expect(stylesheet).not.toContain(
      "grid-template-columns:24px 48px minmax(0,1fr)",
    );
    expect(stylesheet).toMatch(/@media\s*\(max-width:\s*900px\)/);
    expect(stylesheet).toContain("grid-template-columns:minmax(0,1fr)");
    expect(stylesheet).not.toContain(
      "grid-template-columns:180px minmax(0,1fr)",
    );
    expect(stylesheet).not.toContain("--studio-chat-columns");
    expect(stylesheet).toContain("--operator-section-family:var(--console-ui)");
    expect(stylesheet).not.toContain("--operator-row-title-family:");
    for (const [, filePath] of entries.filter(([, file]) =>
      file.endsWith(".js"),
    )) {
      const source = readFileSync(join(uiDirectory, filePath), "utf8");
      expect(source).not.toContain("stylex.create(");
      expect(source).not.toContain("@stylexjs/babel-plugin");
      expect(source).not.toContain(".pipeline .conflict");
      expect(source).not.toContain(".body-preview pre");
      expect(source).not.toContain(".body-source .cm-");
    }

    const entrySource = readFileSync(
      join(uiDirectory, manifest.entrypoints.script),
      "utf8",
    );
    const accountSource = readFileSync(
      join(uiDirectory, accountEntry[1]),
      "utf8",
    );

    expect(entrySource).toContain(accountEntry[0]);
    expect(entrySource).not.toContain("/auth/account/passkeys/options");
    expect(accountSource).toContain("/auth/account/passkeys/options");
    expect(accountSource).toContain("Keep at least one passkey");

    const chatEntry = entries.find(([publicPath]) =>
      /^studio-chunks\/studio-chat-workspace-[a-z0-9]+\.js$/.test(publicPath),
    );
    expect(chatEntry).toBeDefined();
    if (!chatEntry) throw new Error("Missing lazy native Chat asset");
    const chatSource = readFileSync(join(uiDirectory, chatEntry[1]), "utf8");
    // The Chat client may sit in a chunk shared by lazy readers, such as
    // Home's conversations; it is never in the entry.
    const chatClientSource = [
      chatSource,
      ...Array.from(chatSource.matchAll(/from"\.\/([^"]+\.js)"/g), (match) =>
        readFileSync(
          join(uiDirectory, dirname(chatEntry[1]), match[1] ?? ""),
          "utf8",
        ),
      ),
    ].join("\n");

    expect(entrySource).toContain(chatEntry[0]);
    // The route's path is a shared contract the entry may carry; the client's
    // own text is what must stay out of it.
    expect(entrySource).not.toContain("Conversation details and options");
    expect(entrySource).not.toContain(
      "No messages yet. Your draft stays in the composer until you send it.",
    );
    expect(chatClientSource).toContain("/api/chat");
    // The thread is shared with Ask beside the editor, so it may sit in a
    // chunk the Chat page imports.
    expect(chatClientSource).toContain(
      "No messages yet. Your draft stays in the composer until you send it.",
    );
    expect(chatSource).not.toContain("Working room");
    expect(chatSource).not.toContain("Working set");
    expect(chatSource).toContain("Conversation details and options");
    expect(chatSource).not.toContain("data-web-chat-root");
    expect(chatSource).not.toContain("<iframe");
  });
});
