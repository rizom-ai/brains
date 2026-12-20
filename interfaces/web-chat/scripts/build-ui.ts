import { existsSync } from "fs";
import { mkdir, rm, writeFile } from "fs/promises";
import { createRequire } from "module";
import { bundledPackages, createStylexBunTransform } from "@brains/build-tools";
import { dirname, join } from "path";

const require = createRequire(import.meta.url);
const packageRoot = join(import.meta.dir, "..");
const aliasRoot = packageRoot;
const outdir = join(packageRoot, "dist", "ui");
const reactRoot = dirname(require.resolve("react/package.json"));
const reactDomRoot = dirname(require.resolve("react-dom/package.json"));
const reactAliases: Record<string, string> = {
  react: join(reactRoot, "index.js"),
  "react/jsx-runtime": join(reactRoot, "jsx-runtime.js"),
  "react/jsx-dev-runtime": join(reactRoot, "jsx-dev-runtime.js"),
  "react-dom": join(reactDomRoot, "index.js"),
  "react-dom/client": join(reactDomRoot, "client.js"),
};

await mkdir(outdir, { recursive: true });
// Remove retired outputs even when rebuilding an existing checkout.
await Promise.all(
  ["app.js", "app.css", "app.js.map"].map((asset) =>
    rm(join(outdir, asset), { force: true }),
  ),
);

const packages = new Set<string>();
for (const [entryName, assetName] of [
  ["guest-box", "guest"],
  ["guest-page", "ask"],
  ["guest-dashboard", "dashboard"],
] as const) {
  const entrypoint = join(packageRoot, "ui-react", "src", `${entryName}.tsx`);
  const stylex = createStylexBunTransform();
  const result = await Bun.build({
    entrypoints: [entrypoint],
    outdir,
    target: "browser",
    format: "esm",
    minify: true,
    metafile: true,
    sourcemap: "external",
    naming: `${assetName}.[ext]`,
    plugins: [
      stylex.plugin,
      {
        name: "web-chat-aliases",
        setup(build): void {
          build.onResolve({ filter: /^@\// }, (args) => {
            const resolved = join(aliasRoot, args.path.slice(2));
            for (const candidate of [
              resolved,
              `${resolved}.tsx`,
              `${resolved}.ts`,
            ]) {
              if (existsSync(candidate)) return { path: candidate };
            }
            return { path: resolved };
          });
        },
      },
      {
        name: "dedupe-react",
        setup(build): void {
          build.onResolve(
            {
              filter:
                /^(react|react\/jsx-runtime|react\/jsx-dev-runtime|react-dom|react-dom\/client)$/,
            },
            (args) => ({ path: reactAliases[args.path] ?? args.path }),
          );
        },
      },
    ],
  });

  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }
    process.exit(1);
  }

  for (const directory of bundledPackages(result.metafile))
    packages.add(directory);
  const bundledStyles = result.outputs.find((output) =>
    output.path.endsWith(`/${assetName}.css`),
  );
  await writeFile(
    join(outdir, `${assetName}.css`),
    `${stylex.css()}\n${(await bundledStyles?.text()) ?? ""}`,
  );
  // Bun maps the stylesheet it bundled, which the StyleX rules now precede, so
  // that map points at the wrong lines. Nothing links it; ship none.
  await rm(join(outdir, `${assetName}.css.map`), { force: true });
  console.log(`Built ${join(outdir, `${assetName}.js`)} and ${assetName}.css`);
}
await writeFile(
  join(packageRoot, "dist/bundled-packages.json"),
  JSON.stringify([...packages].sort()),
);
