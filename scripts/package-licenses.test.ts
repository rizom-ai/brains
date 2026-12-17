import { describe, expect, test } from "bun:test";
import { getPackages } from "@manypkg/get-packages";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  findPackageLicenseProblems,
  readmeApachePackages,
  type LicensedPackage,
} from "./lib/package-licenses";

const root = join(import.meta.dir, "..");

const AGPL_TEXT = "the AGPL text\n";
const APACHE_TEXT = "the Apache text\n";
const canonicalTexts = {
  "AGPL-3.0-only": AGPL_TEXT,
  "Apache-2.0": APACHE_TEXT,
};

const readmeListing = (...names: string[]): string =>
  [
    "- **Core** is licensed under [AGPL-3.0-only](LICENSE).",
    `- **SDK and contract packages** — ${names.map((name) => `\`${name}\``).join(", ")} — are licensed under Apache-2.0.`,
  ].join("\n");

const runtime: LicensedPackage = {
  name: "@rizom/brain",
  private: false,
  license: "AGPL-3.0-only",
  licenseText: AGPL_TEXT,
};
const sdk: LicensedPackage = {
  name: "@rizom/site",
  private: false,
  license: "Apache-2.0",
  licenseText: APACHE_TEXT,
};
const contracts: LicensedPackage = {
  name: "@brains/contracts",
  private: true,
  license: "Apache-2.0",
  licenseText: APACHE_TEXT,
};
const internal: LicensedPackage = {
  name: "@brains/utils",
  private: true,
  license: undefined,
  licenseText: undefined,
};

function problems(
  packages: LicensedPackage[],
  readme = readmeListing("@rizom/site", "@brains/contracts"),
): string[] {
  return findPackageLicenseProblems({ packages, readme, canonicalTexts });
}

describe("package license check", () => {
  test("reads the Apache package names from the README bullet", () => {
    expect(
      readmeApachePackages(readmeListing("@rizom/site", "@brains/contracts")),
    ).toEqual(["@rizom/site", "@brains/contracts"]);
  });

  test("accepts published packages that carry their license text", () => {
    expect(problems([runtime, sdk, contracts, internal])).toEqual([]);
  });

  test("reports a published package with no LICENSE file", () => {
    expect(
      problems([{ ...runtime, licenseText: undefined }, sdk, contracts]),
    ).toEqual(["@rizom/brain has no LICENSE file (AGPL-3.0-only)"]);
  });

  test("reports a published package with no license field", () => {
    expect(
      problems([{ ...runtime, license: undefined }, sdk, contracts]),
    ).toEqual(["@rizom/brain has no license field"]);
  });

  test("reports a LICENSE file holding another license's text", () => {
    expect(
      problems([{ ...runtime, licenseText: APACHE_TEXT }, sdk, contracts]),
    ).toEqual(["@rizom/brain's LICENSE is not the AGPL-3.0-only text"]);
  });

  test("reports a published Apache package the README leaves out", () => {
    expect(
      problems([runtime, sdk, contracts], readmeListing("@brains/contracts")),
    ).toEqual([
      "@rizom/site is published under Apache-2.0 but the README does not list it",
    ]);
  });

  test("reports a README entry whose manifest says otherwise", () => {
    expect(
      problems(
        [runtime, sdk, contracts],
        readmeListing("@rizom/site", "@brains/contracts", "@rizom/brain"),
      ),
    ).toEqual([
      "README lists @rizom/brain as Apache-2.0, but its manifest says AGPL-3.0-only",
    ]);
  });

  test("reports a README entry that is not a package", () => {
    expect(
      problems([runtime, sdk], readmeListing("@rizom/site", "@brains/gone")),
    ).toEqual([
      "README lists @brains/gone as Apache-2.0, but no such package exists",
    ]);
  });

  test("holds a private package the README lists to the same text", () => {
    expect(
      problems([runtime, sdk, { ...contracts, licenseText: undefined }]),
    ).toEqual(["@brains/contracts has no LICENSE file (Apache-2.0)"]);
  });
});

const manifestSchema = z.looseObject({
  name: z.string(),
  private: z.boolean().optional(),
  license: z.string().optional(),
});

test("every published package ships the license its manifest declares", async () => {
  const { packages } = await getPackages(root);
  const licensed = packages.map(({ dir, packageJson }) => {
    const manifest = manifestSchema.parse(packageJson);
    const licensePath = join(dir, "LICENSE");
    return {
      name: manifest.name,
      private: manifest.private === true,
      license: manifest.license,
      licenseText: existsSync(licensePath)
        ? readFileSync(licensePath, "utf8")
        : undefined,
    };
  });

  expect(licensed.filter((pkg) => !pkg.private).length).toBeGreaterThan(0);
  expect(
    findPackageLicenseProblems({
      packages: licensed,
      readme: readFileSync(join(root, "README.md"), "utf8"),
      canonicalTexts: {
        "AGPL-3.0-only": readFileSync(join(root, "LICENSE"), "utf8"),
        "Apache-2.0": readFileSync(
          join(root, "packages", "site", "LICENSE"),
          "utf8",
        ),
      },
    }),
  ).toEqual([]);
});
