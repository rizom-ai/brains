import { describe, expect, it } from "bun:test";
import { Effect } from "@brains/utils/effect";
import { TestClock } from "@brains/utils/effect/test";
import type { OAuthClientPersistence } from "../src/client-store";
import { OAuthClientMaintenanceSupervisor } from "../src/oauth-client-maintenance-supervisor";
import { OAuthEndpoints } from "../src/oauth-endpoints";
import { deferred } from "@brains/utils/deferred";

/** A member this test never exercises: reaching it is the failure. */
function notUsedHere(name: string): () => never {
  return () => {
    throw new Error(`${name} is not stubbed in this test`);
  };
}

describe("OAuthClientMaintenanceSupervisor", () => {
  it("runs immediately and follows the injected Effect clock", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const maintenanceTimes: number[] = [];
        const supervisor = new OAuthClientMaintenanceSupervisor(
          100,
          async (now) => {
            maintenanceTimes.push(now);
          },
          { clock },
        );

        yield* Effect.promise(() => supervisor.start());
        expect(maintenanceTimes).toEqual([0]);

        yield* TestClock.adjust(99);
        expect(maintenanceTimes).toEqual([0]);
        yield* TestClock.adjust(1);
        expect(maintenanceTimes).toEqual([0, 100]);
        yield* TestClock.adjust(100);
        expect(maintenanceTimes).toEqual([0, 100, 200]);

        yield* Effect.promise(() => supervisor.close());
        yield* TestClock.adjust(1_000);
        expect(maintenanceTimes).toEqual([0, 100, 200]);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("does not overlap maintenance and drains an admitted run on repeated close", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const release = deferred();
        let runs = 0;
        const supervisor = new OAuthClientMaintenanceSupervisor(
          100,
          async () => {
            runs++;
            if (runs === 2) await release.promise;
          },
          { clock },
        );

        yield* Effect.promise(() => supervisor.start());
        yield* TestClock.adjust(100);
        expect(runs).toBe(2);
        yield* TestClock.adjust(1_000);
        expect(runs).toBe(2);

        let closed = false;
        const firstClose = supervisor.close();
        const secondClose = supervisor.close();
        expect(secondClose).toBe(firstClose);
        void firstClose.then(() => {
          closed = true;
        });
        yield* Effect.yieldNow;
        expect(closed).toBe(false);

        release.resolve();
        yield* Effect.promise(() => firstClose);
        expect(closed).toBe(true);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("reports failed maintenance and continues the schedule", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const failure = new Error("prune failed");
        const errors: unknown[] = [];
        let runs = 0;
        const supervisor = new OAuthClientMaintenanceSupervisor(
          100,
          async () => {
            runs++;
            if (runs === 1) throw failure;
          },
          {
            clock,
            onError: (error): void => {
              errors.push(error);
            },
          },
        );

        yield* Effect.promise(() => supervisor.start());
        expect(errors).toEqual([failure]);
        yield* TestClock.adjust(100);
        expect(runs).toBe(2);

        yield* Effect.promise(() => supervisor.close());
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });

  it("owns OAuth endpoint maintenance through the supervised lifecycle", async () => {
    await Effect.runPromise(
      Effect.gen(function* () {
        const clock = yield* TestClock.testClockWith(Effect.succeed);
        const release = deferred();
        let runs = 0;
        const clientStore: OAuthClientPersistence = {
          registerClient: async () => {
            throw new Error("not used");
          },
          upsertClientMetadataDocument: async (client) => client,
          getClient: async () => undefined,
          validateClientCredentials: async () => undefined,
          pruneStaleUnconsentedClients: async () => {
            runs++;
            if (runs === 2) await release.promise;
            return 0;
          },
        };
        const endpoints = new OAuthEndpoints({
          clientStore,
          // This test drives client maintenance only. Stubbing the other
          // stores as throwing keeps them real implementations of their
          // interfaces, so a member added to one fails to compile here rather
          // than hiding behind `{}` asserted into place.
          authCodeStore: {
            createCode: notUsedHere("createCode"),
            consumeCode: notUsedHere("consumeCode"),
            revokeCodesForSubject: notUsedHere("revokeCodesForSubject"),
          },
          refreshTokenStore: {
            issueToken: notUsedHere("issueToken"),
            rotateToken: notUsedHere("rotateToken"),
            revokeToken: notUsedHere("revokeToken"),
            revokeRedeemedCode: notUsedHere("revokeRedeemedCode"),
            isConnectionLive: notUsedHere("isConnectionLive"),
            revokeTokensForSubject: notUsedHere("revokeTokensForSubject"),
          },
          resolveSession: async (): Promise<undefined> => undefined,
          keyStore: { getPrivateJwk: notUsedHere("getPrivateJwk") },
          getJwks: notUsedHere("getJwks"),
          resolveProfile: notUsedHere("resolveProfile"),
          clientMaintenanceIntervalMs: 100,
          clientMaintenanceClock: clock,
        });

        yield* Effect.promise(() => endpoints.startClientMaintenance());
        expect(runs).toBe(1);
        yield* TestClock.adjust(100);
        expect(runs).toBe(2);

        let stopped = false;
        const firstStop = endpoints.stopClientMaintenance();
        const secondStop = endpoints.stopClientMaintenance();
        expect(secondStop).toBe(firstStop);
        void firstStop.then(() => {
          stopped = true;
        });
        yield* Effect.yieldNow;
        expect(stopped).toBe(false);

        release.resolve();
        yield* Effect.promise(() => firstStop);
        expect(stopped).toBe(true);
      }).pipe(Effect.provide(TestClock.layer())),
    );
  });
});
