import { describe, expect, test } from "bun:test";
import {
  declarationPackageImports,
  findUndeclaredDeclarationImports,
  publishedDeclarationFiles,
} from "../src/declaration-dependencies";

describe("declarationPackageImports", () => {
  test("names the packages a declaration imports, by package", () => {
    const declaration = [
      'import { z } from "zod/v4";',
      'import type { JSX } from "react";',
      'export { site } from "@rizom/site/internal";',
      'export * from "@rizom/site";',
      'declare const d: import("tailwind-merge").ClassNameValue;',
      'import "side-effect";',
      'import { local } from "./local";',
      'import { parent } from "../parent";',
    ].join("\n");

    expect(declarationPackageImports(declaration)).toEqual([
      "@rizom/site",
      "react",
      "side-effect",
      "tailwind-merge",
      "zod",
    ]);
  });

  test("leaves out runtime builtins", () => {
    const declaration = [
      'import type { Server } from "bun";',
      'import type { Database } from "bun:sqlite";',
      'import { join } from "node:path";',
      'import { EventEmitter } from "events";',
    ].join("\n");

    expect(declarationPackageImports(declaration)).toEqual([]);
  });

  test("ignores comments, string types and JSX text", () => {
    const source = [
      '/** @example import { defineSite } from "@rizom/site-docs"; */',
      '// import { gone } from "gone";',
      'export declare const label = "from \\"quoted\\"";',
      "export const Hero = () => (",
      "  <p>",
      '    Start from "the guide" and go on.',
      "  </p>",
      ");",
    ].join("\n");

    expect(declarationPackageImports(source)).toEqual([]);
  });

  test("reads a multi-line import", () => {
    const declaration = [
      "import {",
      "  type A,",
      "  type B,",
      '} from "@rizom/brain-ui";',
    ].join("\n");

    expect(declarationPackageImports(declaration)).toEqual(["@rizom/brain-ui"]);
  });
});

describe("findUndeclaredDeclarationImports", () => {
  test("reports a package the published manifest does not declare", () => {
    // @rizom/site-rizom-ai@0.2.0-alpha.331: dist/index.d.ts imports
    // "zod/v4", which the package resolved only through @rizom/site.
    const declaration = [
      'import { z } from "zod/v4";',
      'import { JSX } from "react";',
      'import { SiteDefinition } from "@rizom/site";',
    ].join("\n");

    expect(
      findUndeclaredDeclarationImports(declaration, {
        name: "@rizom/site-rizom-ai",
        dependencies: { "@rizom/site": "0.2.0-alpha.262" },
        peerDependencies: { react: "^19.2.7" },
      }),
    ).toEqual(["zod"]);
  });

  test("accepts dependencies, peers, optional dependencies and itself", () => {
    const declaration = [
      'import { z } from "zod";',
      'import { JSX } from "react";',
      'import { Client } from "@libsql/client";',
      'import { own } from "@rizom/ops/deploy";',
    ].join("\n");

    expect(
      findUndeclaredDeclarationImports(declaration, {
        name: "@rizom/ops",
        dependencies: { zod: "^4.2.0" },
        peerDependencies: { react: "^19.2.7" },
        optionalDependencies: { "@libsql/client": "^0.17.4" },
      }),
    ).toEqual([]);
  });
});

describe("publishedDeclarationFiles", () => {
  test("takes the packed declaration files of a built package", () => {
    expect(
      publishedDeclarationFiles(
        [
          "LICENSE",
          "README.md",
          "dist/index.d.ts",
          "dist/index.js",
          "dist/chunks/a.d.mts",
          "src/index.ts",
          "package.json",
        ],
        { exports: { ".": { types: "./dist/index.d.ts" } } },
      ),
    ).toEqual(["dist/chunks/a.d.mts", "dist/index.d.ts"]);
  });

  test("takes the packed sources of a package whose exports are its source", () => {
    expect(
      publishedDeclarationFiles(
        [
          "LICENSE",
          "src/index.ts",
          "src/site.tsx",
          "src/favicon.svg.d.ts",
          "src/layout.css",
          "package.json",
        ],
        { exports: { ".": "./src/index.ts" } },
      ),
    ).toEqual(["src/favicon.svg.d.ts", "src/index.ts", "src/site.tsx"]);
  });
});
