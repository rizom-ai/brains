import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import type { Sealer } from "@brains/plugins";
import { createSealing } from "@brains/plugins/internal/sealing";

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deferred } from "@brains/utils/deferred";
import { AuthRuntime, type AuthRuntimeOptions } from "../src/auth-runtime";
import { AuthService } from "../src/auth-service";
import { AuthInvitationService } from "../src/invitation-service";
import { setupTokenId } from "../src/setup-state-store";

function sealerWith(key: string): Sealer {
  const sealer = createSealing(key).forPurpose("account-settings");
  if (!sealer) throw new Error("expected a sealer");
  return sealer;
}

const tempDirs: string[] = [];
const runtimes: AuthRuntime[] = [];

async function createRuntime(
  options: Partial<AuthRuntimeOptions> = {},
): Promise<AuthRuntime> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-lifecycle-"));
  tempDirs.push(storageDir);
  const runtime = new AuthRuntime({
    storageDir,
    // These low-level tests drive the runtime directly, without a facade owner.
    runBackgroundOperation: (operation): Promise<void> => operation(),
    issuer: "https://brain.example.com",
    trustedIssuers: new Set(["https://brain.example.com"]),
    allowLocalhostIssuers: false,
    anchor: "team",
    anchorProfileEntityId: "profile:anchor",
    ...options,
  });
  runtimes.push(runtime);
  return runtime;
}

function expectReleased(runtime: AuthRuntime): void {
  expect(() => runtime.getUserStore()).toThrow(
    "Auth service has not been initialized",
  );
  expect(runtime["services"]?.invitationDeliverySupervisor).toBeUndefined();
  expect(runtime["accountSettingsStore"]).toBeUndefined();
  expect(() => runtime["runtimeDatabase"].db).toThrow(
    "Auth runtime database has not been started",
  );
}

afterEach(async () => {
  try {
    await Promise.allSettled(
      runtimes.splice(0).map((runtime) => runtime.close()),
    );
  } finally {
    await Promise.all(
      tempDirs
        .splice(0)
        .map((dir) => rm(dir, { recursive: true, force: true })),
    );
  }
});

describe("AuthRuntime lifecycle", () => {
  it("shares service construction across concurrent lifecycle callers", async () => {
    const runtime = await createRuntime();
    const create = runtime["createServices"];
    const createServices = mock(create.bind(runtime));
    runtime["createServices"] = createServices;
    const project = runtime["projectConfiguredBrainAnchor"];
    const projectAnchor = mock(project.bind(runtime));
    runtime["projectConfiguredBrainAnchor"] = projectAnchor;
    try {
      await Promise.all([
        runtime.initialize(),
        runtime.initialize(),
        runtime.ensureStarted(),
        runtime.ensureStarted(),
      ]);
      expect(createServices).toHaveBeenCalledTimes(1);
      expect(projectAnchor).toHaveBeenCalledTimes(1);
    } finally {
      runtime["createServices"] = create;
      runtime["projectConfiguredBrainAnchor"] = project;
    }
  });

  it("drains database and service startup before releasing resources", async () => {
    const runtime = await createRuntime();
    const database = runtime["runtimeDatabase"];
    const entered = deferred();
    const release = deferred();
    const prepare = database["prepareLocalDatabasePath"];
    // Element access preserves the private seam's real signature.
    database["prepareLocalDatabasePath"] = async (): Promise<void> => {
      entered.resolve();
      await release.promise;
      await prepare.call(database);
    };
    const stopMaintenance = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    );
    const initialization = runtime.initialize();
    await entered.promise;
    const closing = runtime.close();
    try {
      expect(runtime.close()).toBe(closing);
      expect(stopMaintenance).not.toHaveBeenCalled();
    } finally {
      release.resolve();
      const results = await Promise.allSettled([initialization, closing]);
      database["prepareLocalDatabasePath"] = prepare;
      stopMaintenance.mockRestore();
      expect(results.map((result) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
      ]);
    }
    expectReleased(runtime);
  });

  it.each(["getJwks", "getA2ASigningKey", "hasPasskeyCredentials"] as const)(
    "drains lazy %s database startup before shutdown",
    async (method) => {
      const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-lazy-"));
      tempDirs.push(storageDir);
      const service = new AuthService({ storageDir });
      const runtime = service["runtime"];
      runtimes.push(runtime);
      const database = runtime["runtimeDatabase"];
      const entered = deferred();
      const release = deferred();
      const prepare = database["prepareLocalDatabasePath"];
      database["prepareLocalDatabasePath"] = async (): Promise<void> => {
        entered.resolve();
        await release.promise;
        await prepare.call(database);
      };
      const startup = service[method]();
      await entered.promise;
      const closing = runtime.close();
      release.resolve();
      try {
        const results = await Promise.allSettled([startup, closing]);
        expect(results.map((result) => result.status)).toEqual([
          "fulfilled",
          "fulfilled",
        ]);
        expectReleased(runtime);
      } finally {
        database["prepareLocalDatabasePath"] = prepare;
      }
    },
  );

  it("orders restart after shutdown without letting startup overtake it", async () => {
    const entered = deferred();
    const release = deferred();
    let profileCalls = 0;
    const events: string[] = [];
    const runtime = await createRuntime({
      resolveProfileDisplayName: async (): Promise<string> => {
        profileCalls += 1;
        events.push(`profile-${profileCalls}`);
        if (profileCalls === 1) {
          entered.resolve();
          await release.promise;
        }
        return "Anchor";
      },
    });
    const stop = runtime.oauthEndpoints.stopClientMaintenance.bind(
      runtime.oauthEndpoints,
    );
    const stopSpy = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockImplementation(async (): Promise<void> => {
      events.push("stop");
      await stop();
    });
    const initialization = runtime.initialize();
    await entered.promise;
    const closing = runtime.close();
    const restart = runtime.initialize();
    release.resolve();
    try {
      const results = await Promise.allSettled([
        initialization,
        closing,
        restart,
      ]);
      expect(results.map((result) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
        "fulfilled",
      ]);
      expect(events).toEqual(["profile-1", "stop", "profile-2"]);
      expect(await runtime.getUserStore().getBrainAnchor()).toMatchObject({
        displayName: "Anchor",
      });
    } finally {
      stopSpy.mockRestore();
    }
  });

  it("rolls back partial initialization and permits a clean retry", async () => {
    const runtime = await createRuntime();
    const failure = new Error("Anchor projection failed");
    const project = runtime["projectConfiguredBrainAnchor"];
    runtime["projectConfiguredBrainAnchor"] = async (): Promise<void> => {
      throw failure;
    };
    const stopMaintenance = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    );
    const stopDatabase = spyOn(runtime["runtimeDatabase"], "stop");
    try {
      expect(await runtime.initialize().catch((error: unknown) => error)).toBe(
        failure,
      );
      expect(stopMaintenance).toHaveBeenCalledTimes(1);
      expect(stopDatabase).toHaveBeenCalledTimes(1);
      expectReleased(runtime);
    } finally {
      runtime["projectConfiguredBrainAnchor"] = project;
      stopMaintenance.mockRestore();
      stopDatabase.mockRestore();
    }
    await runtime.initialize();
    expect(await runtime.getUserStore().getBrainAnchor()).toBeDefined();
  });

  it("settles both signing-key loads before failure rollback or shutdown", async () => {
    const runtime = await createRuntime();
    const entered = deferred();
    const release = deferred();
    const failure = new Error("OAuth key unavailable");
    let siblingFinished = false;
    const cleanupObservations: boolean[] = [];
    const oauthKey = spyOn(runtime.keyStore, "getPrivateJwk").mockRejectedValue(
      failure,
    );
    const loadA2AKey = runtime.a2aKeyStore.getPrivateJwk.bind(
      runtime.a2aKeyStore,
    );
    const a2aKey = spyOn(
      runtime.a2aKeyStore,
      "getPrivateJwk",
    ).mockImplementation(async () => {
      entered.resolve();
      await release.promise;
      const key = await loadA2AKey();
      siblingFinished = true;
      return key;
    });
    const stop = runtime.oauthEndpoints.stopClientMaintenance.bind(
      runtime.oauthEndpoints,
    );
    const stopSpy = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockImplementation(async (): Promise<void> => {
      cleanupObservations.push(siblingFinished);
      await stop();
    });
    const initialization = runtime
      .initialize()
      .catch((error: unknown) => error);
    await entered.promise;
    const closing = runtime.close();
    release.resolve();
    try {
      expect(await initialization).toBe(failure);
      await closing;
      expect(cleanupObservations.length).toBeGreaterThan(0);
      expect(cleanupObservations.every(Boolean)).toBe(true);
      expectReleased(runtime);
    } finally {
      oauthKey.mockRestore();
      a2aKey.mockRestore();
      stopSpy.mockRestore();
    }
  });

  it("continues releasing resources when a supervisor close fails", async () => {
    const runtime = await createRuntime();
    await runtime.initialize();
    const supervisor = runtime["services"]?.invitationDeliverySupervisor;
    if (!supervisor) throw new Error("Missing invitation supervisor");
    const closeInvitations = spyOn(supervisor, "close");
    const stopDatabase = spyOn(runtime["runtimeDatabase"], "stop");
    const stop = runtime.oauthEndpoints.stopClientMaintenance.bind(
      runtime.oauthEndpoints,
    );
    const failure = new Error("Maintenance shutdown failed");
    const stopSpy = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockImplementation(async (): Promise<void> => {
      await stop();
      throw failure;
    });
    try {
      expect(await runtime.close().catch((error: unknown) => error)).toBe(
        failure,
      );
      expect(closeInvitations).toHaveBeenCalledTimes(1);
      expect(stopDatabase).toHaveBeenCalledTimes(1);
      expectReleased(runtime);
    } finally {
      closeInvitations.mockRestore();
      stopDatabase.mockRestore();
      stopSpy.mockRestore();
    }
  });

  it("reports all supervisor shutdown failures after releasing the database", async () => {
    const runtime = await createRuntime();
    await runtime.initialize();
    const supervisor = runtime["services"]?.invitationDeliverySupervisor;
    if (!supervisor) throw new Error("Missing invitation supervisor");
    const maintenanceFailure = new Error("Maintenance close failed");
    const invitationFailure = new Error("Invitation close failed");
    const stop = runtime.oauthEndpoints.stopClientMaintenance.bind(
      runtime.oauthEndpoints,
    );
    const close = supervisor.close.bind(supervisor);
    const stopSpy = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockImplementation(async (): Promise<void> => {
      await stop();
      throw maintenanceFailure;
    });
    const closeSpy = spyOn(supervisor, "close").mockImplementation(
      async (): Promise<void> => {
        await close();
        throw invitationFailure;
      },
    );
    try {
      const error = await runtime.close().catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(AggregateError);
      if (!(error instanceof AggregateError))
        throw new Error("Expected aggregate failure");
      expect(error.errors).toEqual([maintenanceFailure, invitationFailure]);
      expectReleased(runtime);
    } finally {
      stopSpy.mockRestore();
      closeSpy.mockRestore();
    }
  });

  it("drains explicitly admitted invitation recovery before shutdown", async () => {
    const runtime = await createRuntime({
      autoStartInvitationDeliveryRecovery: false,
    });
    await runtime.initialize();
    const supervisor = runtime["services"]?.invitationDeliverySupervisor;
    if (!supervisor) throw new Error("Missing invitation supervisor");
    const entered = deferred();
    const release = deferred();
    const start = supervisor.start.bind(supervisor);
    const startSpy = spyOn(supervisor, "start").mockImplementation(
      async (): Promise<void> => {
        entered.resolve();
        await release.promise;
        await start();
      },
    );
    const stopDatabase = spyOn(runtime["runtimeDatabase"], "stop");
    const recovery = runtime.startInvitationDeliveryRecovery();
    await entered.promise;
    const closing = runtime.close();
    try {
      expect(stopDatabase).not.toHaveBeenCalled();
    } finally {
      release.resolve();
      const results = await Promise.allSettled([recovery, closing]);
      startSpy.mockRestore();
      stopDatabase.mockRestore();
      expect(results.map((result) => result.status)).toEqual([
        "fulfilled",
        "fulfilled",
      ]);
    }
    expectReleased(runtime);
  });

  describe("background work", () => {
    async function failedCall(runtime: AuthRuntime): Promise<void> {
      const key = spyOn(
        runtime.a2aKeyStore,
        "getPrivateJwk",
      ).mockRejectedValueOnce(new Error("Key unavailable"));
      await runtime.getA2APrivateJwk().catch(() => undefined);
      key.mockRestore();
      expectReleased(runtime);
    }

    it("goes on after a failed call closed the runtime", async () => {
      const runtime = await createRuntime({
        autoStartInvitationDeliveryRecovery: false,
      });
      await runtime.initialize();
      await runtime.startInvitationDeliveryRecovery();
      await failedCall(runtime);
      const pruned = deferred();
      const recovered = deferred();
      const prune = spyOn(
        runtime.clientStore,
        "pruneStaleUnconsentedClients",
      ).mockImplementation(async () => {
        pruned.resolve();
        return 0;
      });
      const recover = spyOn(
        AuthInvitationService.prototype,
        "recoverInterruptedDeliveries",
      ).mockImplementation(async () => {
        recovered.resolve();
        return 0;
      });
      try {
        await runtime.ensureStarted();
        await Promise.all([pruned.promise, recovered.promise]);
        expect(recover).toHaveBeenCalledTimes(1);
        expect(prune).toHaveBeenCalledTimes(1);
      } finally {
        await runtime.close();
        prune.mockRestore();
        recover.mockRestore();
      }
    });

    it("stays off once the runtime was closed", async () => {
      const runtime = await createRuntime();
      await runtime.initialize();
      await runtime.close();
      await runtime.ensureStarted();
      const services = runtime["services"];
      if (!services) throw new Error("Missing services");
      const start = spyOn(services.invitationDeliverySupervisor, "start");
      await runtime.ensureStarted();
      expect(start).not.toHaveBeenCalled();
      expect(
        runtime.oauthEndpoints["clientMaintenanceSupervisor"],
      ).toBeUndefined();
    });
  });

  it("preserves admission order across multiple queued starts and closes", async () => {
    const runtime = await createRuntime();
    await Promise.all([
      runtime.initialize(),
      runtime.close(),
      runtime.initialize(),
      runtime.close(),
      runtime.ensureStarted(),
      runtime.close(),
    ]);
    expectReleased(runtime);
    await runtime.initialize();
    expect(await runtime.getUserStore().getBrainAnchor()).toBeDefined();
  });

  it("rolls back failed lazy service construction before retry", async () => {
    const runtime = await createRuntime();
    const failure = new Error("Service construction failed");
    const create = runtime["createServices"];
    runtime["createServices"] = (): never => {
      throw failure;
    };
    try {
      expect(
        await runtime.ensureStarted().catch((error: unknown) => error),
      ).toBe(failure);
      expectReleased(runtime);
    } finally {
      runtime["createServices"] = create;
    }
    await runtime.ensureStarted();
    expect(runtime.getAdministrationService()).toBeDefined();
  });

  it("reports startup and rollback failures without leaving the database open", async () => {
    const runtime = await createRuntime();
    const startupFailure = new Error("Startup failed");
    const cleanupFailure = new Error("Rollback failed");
    const project = runtime["projectConfiguredBrainAnchor"];
    runtime["projectConfiguredBrainAnchor"] = async (): Promise<void> => {
      throw startupFailure;
    };
    const stop = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockRejectedValue(cleanupFailure);
    try {
      const error = await runtime
        .initialize()
        .catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(AggregateError);
      if (!(error instanceof AggregateError))
        throw new Error("Expected aggregate failure");
      expect(error.errors).toEqual([startupFailure, cleanupFailure]);
      expectReleased(runtime);
    } finally {
      runtime["projectConfiguredBrainAnchor"] = project;
      stop.mockRestore();
    }
    await runtime.initialize();
    expect(await runtime.getUserStore().getBrainAnchor()).toBeDefined();
  });

  it("releases the database after a synchronous supervisor close failure", async () => {
    const runtime = await createRuntime();
    await runtime.ensureStarted();
    const failure = new Error("Synchronous shutdown failure");
    const stop = spyOn(
      runtime.oauthEndpoints,
      "stopClientMaintenance",
    ).mockImplementation((): never => {
      throw failure;
    });
    try {
      expect(await runtime.close().catch((error: unknown) => error)).toBe(
        failure,
      );
      expectReleased(runtime);
    } finally {
      stop.mockRestore();
    }
    await runtime.initialize();
    expect(await runtime.getUserStore().getBrainAnchor()).toBeDefined();
  });

  it("does not publish setup URLs before token persistence succeeds", async () => {
    const runtime = await createRuntime();
    const store = runtime.setupFlow["setupStateStore"];
    const entered = deferred();
    const release = deferred();
    const save = store.saveSetupToken.bind(store);
    const saveSpy = spyOn(store, "saveSetupToken").mockImplementation(
      async (token): Promise<void> => {
        entered.resolve();
        await release.promise;
        await save(token);
      },
    );
    const initialization = runtime.initialize();
    await entered.promise;
    try {
      expect(runtime.getSetupUrl()).toBeUndefined();
      expect(runtime.setupFlow.getValidSetupToken()).toBeUndefined();
    } finally {
      release.resolve();
      await initialization;
      saveSpy.mockRestore();
    }
    expect(runtime.getSetupUrl()).toBeDefined();
  });

  it("does not reuse an unpersisted setup token after startup rollback", async () => {
    const runtime = await createRuntime();
    const store = runtime.setupFlow["setupStateStore"];
    const failure = new Error("Setup token persistence failed");
    const saveSpy = spyOn(store, "saveSetupToken").mockRejectedValue(failure);
    try {
      expect(await runtime.initialize().catch((error: unknown) => error)).toBe(
        failure,
      );
      expect(runtime.getSetupUrl()).toBeUndefined();
    } finally {
      saveSpy.mockRestore();
    }
    await runtime.initialize();
    const url = runtime.getSetupUrl();
    if (!url) throw new Error("Missing setup URL after retry");
    expect(
      await runtime.setupFlow.resolveSetupToken(new Request(url)),
    ).toMatchObject({
      targetUserId: null,
      deliveryClaimId: null,
    });
  });

  it("serializes concurrent setup-token requests through successful persistence", async () => {
    const runtime = await createRuntime();
    const store = runtime.setupFlow["setupStateStore"];
    const entered = deferred();
    const release = deferred();
    const save = store.saveSetupToken.bind(store);
    const saveSpy = spyOn(store, "saveSetupToken").mockImplementation(
      async (token): Promise<void> => {
        entered.resolve();
        await release.promise;
        await save(token);
      },
    );
    const initialization = runtime.initialize();
    await entered.promise;
    let concurrentSettled = false;
    const concurrent = runtime.setupFlow.ensureSetupToken().then((token) => {
      concurrentSettled = true;
      return token;
    });
    const required = runtime.setupFlow.getPasskeySetupRequired(
      "https://brain.example.com",
      { rotateHidden: true },
    );
    try {
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(concurrentSettled).toBe(false);
      release.resolve();
      await initialization;
      expect(await concurrent).toEqual(runtime.setupFlow.getValidSetupToken());
      expect(await required).toMatchObject({ setupUrl: runtime.getSetupUrl() });
      expect(saveSpy).toHaveBeenCalledTimes(1);
    } finally {
      release.resolve();
      await Promise.allSettled([initialization, concurrent, required]);
      saveSpy.mockRestore();
    }
  });

  it.each(["clearSetupState", "registerFirstPasskey"] as const)(
    "does not let pending token creation overtake %s",
    async (method) => {
      const runtime = await createRuntime();
      const store = runtime.setupFlow["setupStateStore"];
      const entered = deferred<string>();
      const release = deferred();
      const save = store.saveSetupToken.bind(store);
      const saveSpy = spyOn(store, "saveSetupToken").mockImplementation(
        async (token): Promise<void> => {
          entered.resolve(token.token);
          await release.promise;
          await save(token);
        },
      );
      const initialization = runtime.initialize();
      const token = await entered.promise;
      const admin = await runtime.getUserStore().ensureFirstAdminUser();
      let cleared = false;
      const clearing: Promise<unknown> = (
        method === "clearSetupState"
          ? runtime.setupFlow.clearSetupState()
          : runtime.setupFlow.registerFirstPasskey(token, {
              id: "cred-id",
              userId: admin.id,
              publicKey: "public-key",
              counter: 0,
              credentialBackedUp: false,
            })
      ).then(() => {
        cleared = true;
      });
      try {
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(cleared).toBe(false);
      } finally {
        release.resolve();
        await Promise.all([initialization, clearing]);
        saveSpy.mockRestore();
      }
      expect(runtime.getSetupUrl()).toBeUndefined();
      expect(
        await store.hasActiveSetupToken(Math.floor(Date.now() / 1000)),
      ).toBe(false);
    },
  );

  it("lets one person in when two setup links may have been mailed", async () => {
    const runtime = await createRuntime();
    await runtime.initialize();
    const store = runtime.setupFlow["setupStateStore"];
    const mailed = runtime.setupFlow.getValidSetupToken();
    if (!mailed) throw new Error("Missing setup token");
    await store.beginMailing(setupTokenId(mailed.token), "owner@example.com");
    const next = { ...mailed, token: "setup_next" };
    await store.saveSetupToken(next);
    const admin = await runtime.getUserStore().ensureFirstAdminUser();
    const register = (token: string): Promise<boolean> =>
      runtime.setupFlow.registerFirstPasskey(token, {
        id: `cred-${token}`,
        userId: admin.id,
        publicKey: "public-key",
        counter: 0,
        credentialBackedUp: false,
      });

    expect(
      await Promise.all([register(mailed.token), register(next.token)]),
    ).toEqual([true, false]);
    expect(runtime.getSetupUrl()).toBeUndefined();
    expect(await store.hasActiveSetupToken(Math.floor(Date.now() / 1000))).toBe(
      false,
    );
  });

  it("recreates database-bound account settings after restart", async () => {
    const runtime = await createRuntime({
      accountSettingsSealer: sealerWith(
        "test-account-settings-encryption-key-0001",
      ),
    });
    await runtime.initialize();
    const settings = runtime.getAccountSettingsStore();
    expect(settings).toBeDefined();
    await runtime.close();
    expectReleased(runtime);
    await runtime.initialize();
    const restartedSettings = runtime.getAccountSettingsStore();
    expect(restartedSettings).toBeDefined();
    expect(restartedSettings).not.toBe(settings);
    expect(
      await restartedSettings?.read({
        packageName: "@brains/test",
        definitionId: "settings",
        actorId: "actor:test",
      }),
    ).toBeNull();
  });
});
