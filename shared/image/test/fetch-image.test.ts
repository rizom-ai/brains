import { describe, expect, it } from "bun:test";
import { UnsafePublicResourceError } from "@brains/utils/safe-public-fetch";
import { fetchImageAsBase64 } from "../src";

describe("fetchImageAsBase64", () => {
  it.each([
    "https://127.0.0.1/image.png",
    "https://localhost/image.png",
    "https://10.0.0.8/image.png",
    "https://192.168.1.20/image.png",
    "https://169.254.169.254/latest/meta-data/image.png",
  ])("refuses %s, a host that is not public", async (url) => {
    await expect(fetchImageAsBase64(url)).rejects.toThrow(
      UnsafePublicResourceError,
    );
  });

  it("refuses a URL that is not HTTPS", async () => {
    await expect(
      fetchImageAsBase64("http://93.184.216.34/image.png"),
    ).rejects.toThrow(UnsafePublicResourceError);
  });
});
