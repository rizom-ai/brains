import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  notificationsSendContract,
  type SendNotificationResult,
} from "@brains/contracts";
import { PluginTestHarness } from "@brains/plugins/test";
import { ConsoleLogger, LogLevel } from "@brains/utils/logger";
import { authServiceOf, authServicePlugin, type AuthService } from "../src";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { setupTokens } from "../src/runtime-schema";
import { seedRuntimePasskeyCredential } from "./runtime-passkey-fixture";

const HOSTED = "https://brain.example.com";
const LINK = /https?:\/\/\S+\/setup\?token=setup_[\w-]+/g;
const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function tempStorageDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-setup-link-log-"));
  tempDirs.push(dir);
  return dir;
}

interface Boot {
  log: string;
  links: string[];
  mailed: number;
  mail: string;
  service: AuthService;
}

/** One boot of a brain's auth service, and what its log says afterwards. */
async function boot(
  storageDir: string,
  options: {
    issuer?: string;
    setupEmail?: string;
    /** How mail answers; no notifications package when left out. */
    mail?: SendNotificationResult;
    /** Only register the plugin, as a one-shot `brain tool` does. */
    registerOnly?: boolean;
    /** The process ends once the mail left, before that is recorded. */
    diesAfterMail?: boolean;
  } = {},
): Promise<Boot> {
  const logFile = join(await tempStorageDir(), "brain.log");
  const harness = new PluginTestHarness({
    domain: "brain.example.com",
    logger: ConsoleLogger.createFresh({ level: LogLevel.INFO, logFile }),
  });
  const mail = options.mail;
  let mailed = 0;
  let mailText = "";
  if (mail) {
    harness.subscribe(notificationsSendContract.name, async (message) => {
      mailed += 1;
      mailText = JSON.stringify(message.payload);
      return { success: true, data: mail };
    });
  }
  await harness.installPlugin(
    authServicePlugin({
      storageDir,
      issuer: options.issuer ?? HOSTED,
      ...(options.setupEmail ? { setupEmail: options.setupEmail } : {}),
    }),
  );
  const service = authServiceOf(harness.getMockShell().getAuthRegistry());
  if (options.diesAfterMail) {
    const killed = new Error("killed");
    spyOn(service, "recordSetupEmailDelivery").mockRejectedValue(killed);
    const ready = harness.getPlugin().ready?.();
    expect(await ready?.catch((error: unknown) => error)).toBe(killed);
  } else if (!options.registerOnly) await harness.getPlugin().ready?.();
  const log = await readFile(logFile, "utf8").catch(() => "");
  return {
    log,
    links: log.match(LINK) ?? [],
    mailed,
    mail: mailText,
    service,
  };
}

function linkIn(mail: string): string {
  const [link] = mail.match(LINK) ?? [];
  if (!link) throw new Error("expected a link in the mail");
  return link;
}

async function opens(service: AuthService, link: string): Promise<boolean> {
  return (await service.handleRequest(new Request(link))).status === 200;
}

describe("the first setup link in the log", () => {
  it.each([HOSTED, "http://localhost:8080"])(
    "is logged at %s when the brain has no mail",
    async (issuer) => {
      const { links, log, service } = await boot(await tempStorageDir(), {
        issuer,
      });

      expect(links).toHaveLength(1);
      expect(links[0]).toStartWith(`${issuer}/setup?token=setup_`);
      expect(log).toContain("Passkey setup required");
      expect(await opens(service, links[0] ?? "")).toBe(true);
    },
  );

  it.each<[string, SendNotificationResult | undefined]>([
    [
      "no mail transport is configured",
      { status: "failed", failure: "transport-missing" },
    ],
    ["nothing sends notifications", undefined],
  ])("is logged when an address is set but %s", async (_case, mail) => {
    const { links } = await boot(await tempStorageDir(), {
      setupEmail: "owner@example.com",
      ...(mail ? { mail } : {}),
    });

    expect(links).toHaveLength(1);
  });

  it.each([HOSTED, "http://localhost:8080"])(
    "is mailed and not logged at %s when mail is configured",
    async (issuer) => {
      const { log, mailed } = await boot(await tempStorageDir(), {
        issuer,
        setupEmail: "owner@example.com",
        mail: { status: "sent" },
      });

      expect(mailed).toBe(1);
      expect(log).not.toContain("setup_");
    },
  );

  it("is not logged when configured mail fails to deliver it", async () => {
    const { links, log } = await boot(await tempStorageDir(), {
      setupEmail: "owner@example.com",
      mail: { status: "failed", failure: "delivery-failed" },
    });

    expect(links).toHaveLength(0);
    expect(log).toContain("auth-service_get_passkey_setup_url");
  });

  it("is not logged once a passkey exists", async () => {
    const storageDir = await tempStorageDir();
    await seedRuntimePasskeyCredential(storageDir);

    const { log } = await boot(storageDir);

    expect(log).not.toContain("Passkey setup");
    expect(log).not.toContain("setup_");
  });

  it("is logged anew by a restart, which ends the earlier one", async () => {
    const storageDir = await tempStorageDir();
    const first = await boot(storageDir);
    const second = await boot(storageDir);

    expect(second.links).toHaveLength(1);
    expect(await opens(second.service, second.links[0] ?? "")).toBe(true);
    expect(await opens(second.service, first.links[0] ?? "")).toBe(false);
  });

  it("survives a command that only registers the brain's plugins", async () => {
    const storageDir = await tempStorageDir();
    const running = await boot(storageDir);

    const command = await boot(storageDir, { registerOnly: true });

    expect(command.links).toHaveLength(0);
    expect(await opens(running.service, running.links[0] ?? "")).toBe(true);
  });
});

describe("a setup link that was sent by mail", () => {
  const MAILED = {
    setupEmail: "ownre@example.com",
    mail: { status: "sent" },
  } as const;
  const COMMAND = "brain auth new-setup-link";

  it("is named in the log at every boot until it is used, never shown", async () => {
    const storageDir = await tempStorageDir();
    const first = await boot(storageDir, MAILED);
    const second = await boot(storageDir, MAILED);

    expect(second.mailed).toBe(0);
    for (const { log } of [first, second]) {
      expect(log).toContain("sent by mail");
      expect(log).toContain(COMMAND);
      expect(log).toContain("MAIL_TO");
      expect(log).not.toContain("setup_");
      expect(log).not.toContain("ownre@example.com");
    }

    await seedRuntimePasskeyCredential(storageDir);
    expect((await boot(storageDir, MAILED)).log).not.toContain(COMMAND);
  });

  it("is not claimed when delivery was not confirmed", async () => {
    const { log } = await boot(await tempStorageDir(), {
      setupEmail: "owner@example.com",
      mail: { status: "failed", failure: "delivery-failed" },
    });

    expect(log).not.toContain("sent by mail");
  });

  it("is replaced by the operator, and stops working", async () => {
    const storageDir = await tempStorageDir();
    const running = await boot(storageDir, MAILED);
    const mailedLink = linkIn(running.mail);
    expect(await opens(running.service, mailedLink)).toBe(true);
    const command = await boot(storageDir, { ...MAILED, registerOnly: true });
    // Asking for the link, as any Admin client can, leaves the mailed one be.
    expect(await command.service.getPasskeySetupRequired()).toBeUndefined();
    expect(await opens(running.service, mailedLink)).toBe(true);

    const replaced = await command.service.replaceSetupLink();

    expect(replaced?.setupUrl).toStartWith(`${HOSTED}/setup?token=setup_`);
    expect(await opens(running.service, replaced?.setupUrl ?? "")).toBe(true);
    expect(await opens(running.service, mailedLink)).toBe(false);
  });

  it("cannot be replaced once someone can sign in", async () => {
    const storageDir = await tempStorageDir();
    await seedRuntimePasskeyCredential(storageDir);
    const { service } = await boot(storageDir, { registerOnly: true });

    expect(await service.replaceSetupLink()).toBeUndefined();
  });
});

describe("a setup link whose mail left just before the brain was killed", () => {
  const MAIL = {
    setupEmail: "owner@example.com",
    mail: { status: "sent" },
  } as const;

  async function killedAfterMail(): Promise<{
    storageDir: string;
    link: string;
  }> {
    const storageDir = await tempStorageDir();
    const { mail } = await boot(storageDir, { ...MAIL, diesAfterMail: true });
    return { storageDir, link: linkIn(mail) };
  }

  it("still works, beside the one the next start mails", async () => {
    const { storageDir, link } = await killedAfterMail();

    const next = await boot(storageDir, MAIL);

    expect(next.mailed).toBe(1);
    expect(next.log).toContain("sent by mail");
    expect(await opens(next.service, link)).toBe(true);
    expect(await opens(next.service, linkIn(next.mail))).toBe(true);
    expect((await boot(storageDir, MAIL)).mailed).toBe(0);
  });

  it("still works after someone asked for the setup link", async () => {
    const { storageDir, link } = await killedAfterMail();
    const { service } = await boot(storageDir, { registerOnly: true });

    const asked = await service.getPasskeySetupRequired();

    expect(await opens(service, asked?.setupUrl ?? "")).toBe(true);
    expect(await opens(service, link)).toBe(true);
  });

  it("stops working once the brain mails another address", async () => {
    const { storageDir, link } = await killedAfterMail();

    const next = await boot(storageDir, {
      ...MAIL,
      setupEmail: "new-owner@example.com",
    });

    expect(await opens(next.service, link)).toBe(false);
    expect(await opens(next.service, linkIn(next.mail))).toBe(true);
  });

  it("stops working once the operator makes a new one", async () => {
    const { storageDir, link } = await killedAfterMail();
    const { service } = await boot(storageDir, { registerOnly: true });

    const replaced = await service.replaceSetupLink();

    expect(await opens(service, replaced?.setupUrl ?? "")).toBe(true);
    expect(await opens(service, link)).toBe(false);
  });
});

it("a setup link that was never mailed, for want of a mail server, ends at the next start", async () => {
  const storageDir = await tempStorageDir();
  const options = {
    setupEmail: "owner@example.com",
    mail: { status: "failed", failure: "transport-missing" },
  } as const;
  const first = await boot(storageDir, options);
  const second = await boot(storageDir, options);

  expect(await opens(second.service, first.links[0] ?? "")).toBe(false);
  expect(await opens(second.service, second.links[0] ?? "")).toBe(true);
});

describe("a setup link the operator made", () => {
  const MAIL = {
    setupEmail: "owner@example.com",
    mail: { status: "sent" },
  } as const;
  const COMMAND = "brain auth new-setup-link";

  /** The operator's link, made while the brain runs, as the command does. */
  async function operatorLink(
    storageDir: string,
    options: Parameters<typeof boot>[1],
  ): Promise<string> {
    const { service } = await boot(storageDir, {
      ...options,
      registerOnly: true,
    });
    const setup = await service.replaceSetupLink();
    if (!setup) throw new Error("expected a setup link");
    return setup.setupUrl;
  }

  async function expireSetupLinks(storageDir: string): Promise<void> {
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    await database.db.update(setupTokens).set({ expiresAt: 1 });
    await database.stop();
  }

  it.each<[string, Parameters<typeof boot>[1]]>([
    ["with mail", MAIL],
    ["without mail", {}],
  ])("survives every restart %s", async (_case, options) => {
    const storageDir = await tempStorageDir();
    await boot(storageDir, options);
    const link = await operatorLink(storageDir, options);

    const restarts = [
      await boot(storageDir, options),
      await boot(storageDir, options),
    ];

    for (const { mailed, log, service } of restarts) {
      expect(mailed).toBe(0);
      expect(await opens(service, link)).toBe(true);
      expect(log).toContain("made on this machine");
      expect(log).toContain(COMMAND);
      expect(log).not.toContain("sent by mail");
      expect(log).not.toContain("setup_");
    }
  });

  it("is not ended by asking for the setup link", async () => {
    const storageDir = await tempStorageDir();
    const link = await operatorLink(storageDir, MAIL);
    const { service } = await boot(storageDir, MAIL);

    expect(await service.getPasskeySetupRequired()).toBeUndefined();
    expect(await opens(service, link)).toBe(true);
  });

  it("gives way to a mailed one at the first start after it expired", async () => {
    const storageDir = await tempStorageDir();
    await boot(storageDir, MAIL);
    const link = await operatorLink(storageDir, MAIL);
    await expireSetupLinks(storageDir);

    const { mailed, log, service } = await boot(storageDir, MAIL);

    expect(mailed).toBe(1);
    expect(log).toContain("sent by mail");
    expect(await opens(service, link)).toBe(false);
  });

  it("is replaced by the next one the operator makes", async () => {
    const storageDir = await tempStorageDir();
    const first = await operatorLink(storageDir, MAIL);
    const second = await operatorLink(storageDir, MAIL);
    const { service } = await boot(storageDir, MAIL);

    expect(await opens(service, first)).toBe(false);
    expect(await opens(service, second)).toBe(true);
  });
});
