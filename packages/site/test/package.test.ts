import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { createElement as h } from "react";
import { publishManifestFor } from "@brains/build-tools";
import { defineSite, type SiteDefinition } from "../src";

describe("@rizom/site authoring SDK", () => {
  test("exposes canonical authoring primitives", () => {
    const site: SiteDefinition = {
      layouts: { default: () => h("main", null) },
      routes: [{ id: "home", path: "/", sections: [] }],
      entityDisplay: {},
      themeOverride: ":root { --accent: currentColor; }",
    };

    expect(defineSite(site).routes[0]?.id).toBe("home");
  });

  test("publishes only the authoring entry, never the workspace validators", async () => {
    const manifest = await publishManifestFor(join(import.meta.dir, ".."));
    expect(manifest["exports"]).toEqual({
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
    });
    expect(manifest["files"]).toEqual(["dist"]);
    expect(manifest).not.toHaveProperty("publishExports");
  });

  test("keeps runtime framework dependencies out of the public SDK manifest", () => {
    const manifest = JSON.parse(
      readFileSync(join(import.meta.dir, "../package.json"), "utf8"),
    );

    const runtimeManifest = {
      dependencies: manifest.dependencies,
      peerDependencies: manifest.peerDependencies,
      exports: manifest.exports,
    };

    expect(JSON.stringify(runtimeManifest)).not.toContain("@brains/");
    expect(manifest.dependencies).toEqual({ zod: "^4.2.0" });
    expect(manifest.peerDependencies).toEqual({
      react: "^19.2.7",
      "react-dom": "^19.2.7",
    });
  });
});
