import stylesheet from "./base.css" with { type: "text" };

// These two packages belong to the builder, not the instance. Keep @source
// and any theme-relative paths based at the build output directory.
export const baseCSS: string = stylesheet
  .replace('"tailwindcss"', () =>
    JSON.stringify(Bun.resolveSync("tailwindcss/index.css", import.meta.dir)),
  )
  .replace('"@tailwindcss/typography"', () =>
    JSON.stringify(Bun.resolveSync("@tailwindcss/typography", import.meta.dir)),
  );
