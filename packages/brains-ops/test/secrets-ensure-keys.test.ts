import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import {
  Decrypter,
  Encrypter,
  armor,
  generateIdentity,
  identityToRecipient,
} from "age-encryption";

import { ensureBrainEncryptionKeys } from "../src/secrets-ensure-keys";

async function pilotRepo(agePublicKey: string): Promise<string> {
  const root = await createTempDir("brains-ops-ensure-keys-");
  const files: Record<string, string> = {
    "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: ${agePublicKey}
`,
    "users/alice.yaml": "handle: alice\ndiscord:\n  enabled: false\n",
    "users/bob.yaml": "handle: bob\ndiscord:\n  enabled: false\n",
    "cohorts/canary.yaml": "members:\n  - alice\n  - bob\n",
  };
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  return root;
}

async function encryptTo(
  path: string,
  agePublicKey: string,
  plaintext: string,
): Promise<void> {
  const encrypter = new Encrypter();
  encrypter.addRecipient(agePublicKey);
  await writeFile(path, armor.encode(await encrypter.encrypt(plaintext)));
}

async function decrypt(path: string, identity: string): Promise<string> {
  const decrypter = new Decrypter();
  decrypter.addIdentity(identity);
  return decrypter.decrypt(armor.decode(await readFile(path, "utf8")), "text");
}

describe("ensureBrainEncryptionKeys", () => {
  it("gives every brain without one its own encryption key, keeping its other secrets", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await pilotRepo(agePublicKey);
    await encryptTo(
      join(root, "users/alice.secrets.yaml.age"),
      agePublicKey,
      "resendApiKey: re_alice\n",
    );

    const updated = await ensureBrainEncryptionKeys(root, {
      env: { AGE_SECRET_KEY: identity },
    });

    expect(updated.sort()).toEqual(["alice", "bob"]);
    const alice = await decrypt(
      join(root, "users/alice.secrets.yaml.age"),
      identity,
    );
    const bob = await decrypt(
      join(root, "users/bob.secrets.yaml.age"),
      identity,
    );
    expect(alice).toContain("resendApiKey: re_alice");
    const keyOf = (yaml: string): string | undefined =>
      /brainEncryptionKey: (\S+)/.exec(yaml)?.[1];
    expect(keyOf(alice)?.length).toBeGreaterThanOrEqual(32);
    expect(keyOf(bob)?.length).toBeGreaterThanOrEqual(32);
    expect(keyOf(alice)).not.toBe(keyOf(bob));
  });

  it("leaves a brain that has a key untouched", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await pilotRepo(agePublicKey);
    for (const handle of ["alice", "bob"]) {
      await encryptTo(
        join(root, `users/${handle}.secrets.yaml.age`),
        agePublicKey,
        `brainEncryptionKey: ${handle}-key-0123456789-0123456789-0123\n`,
      );
    }
    const before = await readFile(
      join(root, "users/alice.secrets.yaml.age"),
      "utf8",
    );

    const updated = await ensureBrainEncryptionKeys(root, {
      env: { AGE_SECRET_KEY: identity },
    });

    expect(updated).toEqual([]);
    expect(
      await readFile(join(root, "users/alice.secrets.yaml.age"), "utf8"),
    ).toBe(before);
  });

  it("fails without the age identity rather than replace anything", async () => {
    const identity = await generateIdentity();
    const root = await pilotRepo(await identityToRecipient(identity));

    const error = await ensureBrainEncryptionKeys(root, { env: {} }).then(
      () => undefined,
      (failure: unknown) => failure,
    );

    expect(String(error)).toContain("age identity");
  });

  it("never shows an age identity that was mistyped", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await pilotRepo(agePublicKey);
    await encryptTo(
      join(root, "users/alice.secrets.yaml.age"),
      agePublicKey,
      "gitSyncToken: made-up-token\n",
    );
    const mistyped = `${identity.slice(0, -1)}${identity.endsWith("Q") ? "P" : "Q"}`;

    const error = await ensureBrainEncryptionKeys(root, {
      env: { AGE_SECRET_KEY: mistyped },
    }).then(
      () => undefined,
      (failure: unknown) => failure,
    );

    expect(String(error)).toContain("not a valid AGE-SECRET-KEY");
    expect(String(error).toUpperCase()).not.toContain(identity.slice(16, 40));
  });

  it("refuses a secrets file that still uses the key's earlier name", async () => {
    const identity = await generateIdentity();
    const agePublicKey = await identityToRecipient(identity);
    const root = await pilotRepo(agePublicKey);
    await encryptTo(
      join(root, "users/alice.secrets.yaml.age"),
      agePublicKey,
      "accountSettingsEncryptionKey: the-key-alice-had-before-0123456789-0123456789\n",
    );

    const error = await ensureBrainEncryptionKeys(root, {
      env: { AGE_SECRET_KEY: identity },
    }).then(
      () => undefined,
      (failure: unknown) => failure,
    );

    expect(String(error)).toContain("accountSettingsEncryptionKey");
  });
});
