import { describe, expect, it } from "bun:test";
import { createSealing } from "../src/internal/sealing";

const SECRET = "a deployment secret of at least thirty-two chars";

function sealerFor(
  purpose: string,
  secret = SECRET,
): {
  seal(plaintext: string, context?: string): string;
  open(stored: string, context?: string): string;
  isSealed(stored: string): boolean;
} {
  const sealer = createSealing(secret).forPurpose(purpose);
  if (!sealer) throw new Error("expected a sealer");
  return sealer;
}

describe("the shell's sealing", () => {
  it("seals a value and opens it again for the same purpose", () => {
    const sealer = sealerFor("account-settings");
    const sealed = sealer.seal("a token");

    expect(sealed.startsWith("sealed.v1.")).toBe(true);
    expect(sealed).not.toContain("a token");
    expect(sealer.open(sealed)).toBe("a token");
  });

  it("seals the same value differently each time", () => {
    const sealer = sealerFor("account-settings");
    expect(sealer.seal("same")).not.toBe(sealer.seal("same"));
  });

  it("keeps purposes apart: one purpose cannot open another's values", () => {
    const sealed = sealerFor("account-settings").seal("a token");
    expect(() => sealerFor("matrix-server held keys").open(sealed)).toThrow();
  });

  it("refuses a value sealed with another deployment's secret", () => {
    const sealed = sealerFor("account-settings").seal("a token");
    expect(() =>
      sealerFor(
        "account-settings",
        "another deployment secret of thirty-two chars",
      ).open(sealed),
    ).toThrow();
  });

  it("binds a value to its context", () => {
    const sealer = sealerFor("account-settings");
    const sealed = sealer.seal("a token", "account 1, revision 2");

    expect(sealer.open(sealed, "account 1, revision 2")).toBe("a token");
    expect(() => sealer.open(sealed, "account 1, revision 3")).toThrow();
  });

  it("tells a sealed value from one that is not", () => {
    const sealer = sealerFor("account-settings");
    expect(sealer.isSealed(sealer.seal("secret"))).toBe(true);
    expect(sealer.isSealed("plain")).toBe(false);
  });

  it("refuses a value that is not sealed", () => {
    expect(() => sealerFor("account-settings").open("plain")).toThrow(
      "not sealed",
    );
  });

  it("opens what matrix-server sealed before the shell held the key", () => {
    // Sealed by matrix-server's own sealer, which the shell's replaces.
    const sealedBefore =
      "sealed.v1.m0y-22fYwIgEe8_xg6mYZxA3qDI96Eq32qIDA7FI0vI8NiccdOzG5IbU-bwqr2Yp4eQZzjW7XTzLWZ4V0AmA8tVqkGaa7CF9-SZiBKs";

    expect(sealerFor("matrix-server held keys").open(sealedBefore)).toBe(
      "EsTc recovery key held before the shell sealed it",
    );
  });

  it("gives no sealer when the brain has no key", () => {
    expect(createSealing(undefined).forPurpose("account-settings")).toBe(
      undefined,
    );
  });
});
