import { describe, expect, it } from "bun:test";
import { matrixServerConfigFromEnv } from "../src/env-schema";

describe("the matrix-server config from the environment", () => {
  it("takes the homeserver, server name and shared directory", () => {
    expect(
      matrixServerConfigFromEnv({
        MATRIX_HOMESERVER_URL: "http://rover-matrix:6167",
        MATRIX_SERVER_NAME: "brain.example.com",
        MATRIX_DATA_DIR: "/app/matrix",
        BRAIN_ENCRYPTION_KEY: "never the plugin's",
      }),
    ).toEqual({
      homeserverUrl: "http://rover-matrix:6167",
      serverName: "brain.example.com",
      dataDir: "/app/matrix",
    });
  });

  it("leaves the plugin unconfigured without a homeserver", () => {
    expect(matrixServerConfigFromEnv({})).toEqual({});
  });
});
