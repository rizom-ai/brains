import type { Sas } from "@matrix-org/matrix-sdk-crypto-wasm";
import {
  DeviceId,
  DeviceLists,
  initAsync,
  OlmMachine,
  OwnUserIdentity,
  UserId,
  VerificationMethod,
  type VerificationRequest,
} from "@matrix-org/matrix-sdk-crypto-wasm";
import { deliver, type CryptoRequest } from "../../src/devices/crypto-machine";
import { HomeserverApi } from "../../src/devices/homeserver-api";
import { decryptionSettings } from "../../src/devices/room-reader";
import { syncSchema } from "../../src/devices/sync-response";
import type { FakeHomeserver } from "./fake-homeserver";

/** A person's own Matrix app: it asks another device to verify it. */
export class Phone {
  readonly deviceId: string;
  private readonly userId: string;
  private readonly machine: OlmMachine;
  private readonly api: HomeserverApi;
  private since: string | undefined;
  private request: VerificationRequest | undefined;
  private sas: Sas | undefined;

  private constructor(
    userId: string,
    deviceId: string,
    machine: OlmMachine,
    api: HomeserverApi,
  ) {
    this.userId = userId;
    this.deviceId = deviceId;
    this.machine = machine;
    this.api = api;
  }

  static async open(
    homeserver: FakeHomeserver,
    userId: string,
  ): Promise<Phone> {
    await initAsync();
    const { deviceId, accessToken } = homeserver.signIn(userId);
    const machine = await OlmMachine.initialize(
      new UserId(userId),
      new DeviceId(deviceId),
    );
    await machine.updateTrackedUsers([new UserId(userId)]);
    const api = new HomeserverApi({
      homeserverUrl: homeserver.url,
      accessToken,
    });
    const phone = new Phone(userId, deviceId, machine, api);
    await phone.sync();
    return phone;
  }

  async askToBeVerified(): Promise<void> {
    const identity = await this.machine.getIdentity(new UserId(this.userId));
    if (!(identity instanceof OwnUserIdentity)) {
      throw new Error("The account has no identity");
    }
    const [request, message] = await identity.requestVerification([
      VerificationMethod.SasV1,
    ]);
    this.request = request;
    await this.send(message);
  }

  /** One round; starts the emoji comparison once the other side is ready. */
  async sync(): Promise<void> {
    const sync = syncSchema.parse(
      await this.api.request("GET", ["sync"], { query: { since: this.since } }),
    );
    this.since = sync.next_batch;
    await this.machine.receiveSyncChanges(
      JSON.stringify(sync.to_device.events),
      new DeviceLists(
        sync.device_lists.changed.map((user) => new UserId(user)),
        [],
      ),
      new Map(Object.entries(sync.device_one_time_keys_count)),
      new Set(sync.device_unused_fallback_key_types),
      decryptionSettings(),
    );
    for (const waiting of await this.machine.outgoingRequests()) {
      await this.send(waiting);
    }
    if (this.request?.isReady() && !this.sas) {
      const started = await this.request.startSas();
      if (!started) return;
      this.sas = started[0];
      await this.send(started[1]);
    }
  }

  emoji(): string[] {
    return this.sas?.emoji()?.map(({ symbol }) => symbol) ?? [];
  }

  async confirm(): Promise<void> {
    for (const message of (await this.sas?.confirm()) ?? []) {
      await this.send(message);
    }
  }

  wasRefused(): boolean {
    return this.sas?.isCancelled() ?? false;
  }

  private send(request: CryptoRequest): Promise<void> {
    return deliver(this.api, request, (id, type, answer) =>
      this.machine.markRequestAsSent(id, type, answer),
    );
  }
}
