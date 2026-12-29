import { expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { thirdPartyNotices } from "../scripts/third-party-notices";

it("uses only bundled dependencies, including nested versions, with their own notices", async () => {
  const dir = await mkdtemp(join(tmpdir(), "brain-notices-"));
  try {
    const parent = join(dir, "node_modules/@example/parent");
    const nested = join(parent, "node_modules/child");
    await Bun.write(
      join(dir, "entry.ts"),
      'import "@example/parent"; import "external";',
    );
    await Bun.write(
      join(parent, "package.json"),
      JSON.stringify({
        name: "@example/parent",
        version: "1.1.0",
        license: "MIT",
      }),
    );
    await Bun.write(
      join(parent, "index.js"),
      'import "child"; console.log("parent");',
    );
    await Bun.write(join(parent, "license.md"), "Parent terms");
    await Bun.write(join(parent, "NOTICE"), "Parent attribution");
    await Bun.write(
      join(nested, "package.json"),
      JSON.stringify({ name: "child", version: "2.0.0", license: "ISC" }),
    );
    await Bun.write(join(nested, "index.js"), 'console.log("child");');
    await Bun.write(join(nested, "LICENSE"), "Child terms");
    const { metafile } = await Bun.build({
      entrypoints: [join(dir, "entry.ts")],
      external: ["external"],
      metafile: true,
      minify: true,
    });
    const notices = thirdPartyNotices([metafile, metafile]);
    expect(notices.split("@example/parent@1.1.0")).toHaveLength(2);
    expect(notices).toContain("Parent terms");
    expect(notices).toContain("Parent attribution");
    expect(notices).toContain("child@2.0.0");
    expect(notices).toContain("Child terms");
    expect(notices).not.toContain("external");
    expect(notices).not.toContain(dir);
    expect(() => thirdPartyNotices([undefined])).toThrow("metafile");
    // An attribution on its own does not supply the license terms.
    await rm(join(parent, "license.md"));
    expect(() => thirdPartyNotices([metafile])).toThrow(
      "@example/parent@1.1.0",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
