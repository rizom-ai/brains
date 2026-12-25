import { afterEach, describe, expect, it } from "bun:test";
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
  } = {},
): Promise<Boot> {
  const logFile = join(await tempStorageDir(), "brain.log");
  const harness = new PluginTestHarness({
    domain: "brain.example.com",
    logger: ConsoleLogger.createFresh({ level: LogLevel.INFO, logFile }),
  });
  const mail = options.mail;
  let mailed = 0;
  if (mail) {
    harness.subscribe(notificationsSendContract.name, async () => {
      mailed += 1;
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
  if (!options.registerOnly) await harness.getPlugin().ready?.();
  const log = await readFile(logFile, "utf8").catch(() => "");
  return {
    log,
    links: log.match(LINK) ?? [],
    mailed,
    service: authServiceOf(harness.getMockShell().getAuthRegistry()),
  };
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
