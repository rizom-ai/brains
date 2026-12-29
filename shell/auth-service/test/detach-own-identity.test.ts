import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { AuthService } from "../src";

/**
 * A person removes an identity of their own, such as a Matrix account they
 * linked, without the sign-out an administrator's removal brings.
 */

const ISSUER = "https://brain.example.com";
const tempDirs: string[] = [];

async function makeService(): Promise<AuthService> {
  const dir = await mkdtemp(join(tmpdir(), "brains-detach-own-identity-"));
  tempDirs.push(dir);
  return new AuthService({
    storageDir: dir,
    issuer: ISSUER,
    isChannelTypeRegistered: (type): boolean => type === "matrix",
  });
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function linkMatrix(
  service: AuthService,
  userId: string,
  matrixUserId: string,
): Promise<string> {
  const identity = await service.attachIdentity({
    userId,
    type: "matrix",
    subject: matrixUserId,
    label: matrixUserId,
    verifiedAt: Date.now(),
    source: { kind: "provider", id: "matrix-link" },
  });
  return identity.id;
}

/** The message a promise rejects with; fails the test if it resolves. */
async function rejection(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => "resolved",
    (error: unknown) =>
      error instanceof Error ? error.message : String(error),
  );
  expect(outcome).not.toBe("resolved");
  return outcome;
}

describe("detachOwnIdentity", () => {
  it("removes the person's own identity and keeps them signed in", async () => {
    const service = await makeService();
    const ada = await service.createUser({ displayName: "Ada Lovelace" });
    const session = await service.createAuthSession(ada.userId);
    const identityId = await linkMatrix(
      service,
      ada.userId,
      "@ada:other.example.org",
    );

    await service.detachOwnIdentity({ userId: ada.userId, identityId });

    const matrix = (await service.listUserIdentities(ada.userId)).filter(
      (identity) => identity.type === "matrix" && !identity.revokedAt,
    );
    expect(matrix).toEqual([]);
    const stillSignedIn = await service.resolveSession(
      new Request(`${ISSUER}/studio`, { headers: { cookie: session.cookie } }),
    );
    expect(stillSignedIn?.userId).toBe(ada.userId);
  });

  it("refuses an identity that belongs to someone else", async () => {
    const service = await makeService();
    const ada = await service.createUser({ displayName: "Ada Lovelace" });
    const bob = await service.createUser({ displayName: "Bob Builder" });
    const identityId = await linkMatrix(
      service,
      ada.userId,
      "@ada:other.example.org",
    );

    expect(
      await rejection(
        service.detachOwnIdentity({ userId: bob.userId, identityId }),
      ),
    ).toContain("not yours");
    const matrix = (await service.listUserIdentities(ada.userId)).filter(
      (identity) => identity.type === "matrix" && !identity.revokedAt,
    );
    expect(matrix).toHaveLength(1);
  });
});
