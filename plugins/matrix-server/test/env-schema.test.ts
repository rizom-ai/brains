import { describe, expect, it } from "bun:test";
import { matrixServerConfigFromEnv } from "../src/env-schema";

const BASE = {
  MATRIX_HOMESERVER_URL: "http://rover-matrix:6167",
  MATRIX_SERVER_NAME: "brain.example.com",
  MATRIX_DATA_DIR: "/app/matrix",
};

describe("the matrix-server config from the environment", () => {
  it("takes the key it encrypts held keys with from the deployment's encryption secret", () => {
    expect(
      matrixServerConfigFromEnv({
        ...BASE,
        ACCOUNT_SETTINGS_ENCRYPTION_KEY: "a deployment secret",
      }),
    ).toEqual({
      homeserverUrl: BASE.MATRIX_HOMESERVER_URL,
      serverName: BASE.MATRIX_SERVER_NAME,
      dataDir: BASE.MATRIX_DATA_DIR,
      keysEncryptionKey: "a deployment secret",
    });
  });

  it("leaves the key out when the deployment has no secret", () => {
    expect(matrixServerConfigFromEnv(BASE)).not.toHaveProperty(
      "keysEncryptionKey",
    );
  });

  it("leaves the plugin unconfigured without a homeserver", () => {
    expect(
      matrixServerConfigFromEnv({ ACCOUNT_SETTINGS_ENCRYPTION_KEY: "s" }),
    ).toEqual({});
  });
});
