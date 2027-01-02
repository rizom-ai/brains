import { describe, expect, it } from "bun:test";
import {
  beforePublishing,
  isPublishNotSent,
  publishCallError,
  PublishNotSentError,
  publishRefusal,
  publishRefusalReason,
} from "../src";

describe("what became of a publish", () => {
  it("is not sent when the call never connected", () => {
    const refused = Object.assign(new Error("ECONNREFUSED"), {
      code: "ECONNREFUSED",
      syscall: "connect",
    });
    expect(isPublishNotSent(publishCallError(refused))).toBe(true);
  });

  it.each([400, 401, 403, 404, 422, 429])(
    "is not sent when the provider refuses it with %i",
    (status) => {
      const error = publishCallError(new Error("No"), status);
      expect(isPublishNotSent(error)).toBe(true);
      expect(error).toMatchObject({ message: "No" });
    },
  );

  it.each([408, 409, 500, 502, 503, 504])(
    "is unknown when the provider answers with %i",
    (status) => {
      const error = new Error("Hm");
      expect(publishCallError(error, status)).toBe(error);
      expect(isPublishNotSent(error)).toBe(false);
    },
  );

  it("is unknown when the connection dropped or the answer never came", () => {
    const dropped = Object.assign(new Error("closed"), { code: "ECONNRESET" });
    expect(isPublishNotSent(publishCallError(dropped))).toBe(false);
  });

  it("is not sent when what comes before the call fails, with its own words kept", async () => {
    const error = await beforePublishing(() => {
      throw new Error("No subject");
    }).catch((thrown: unknown) => thrown);
    expect(isPublishNotSent(error)).toBe(true);
    expect(error).toMatchObject({ message: "No subject" });
    expect(await beforePublishing(() => 1)).toBe(1);
  });

  it("keeps what may be shown of a refusal, and of nothing else", async () => {
    const reason = "Posts are at most 300 characters; this one has 420";
    const refused = await beforePublishing(() => {
      throw publishRefusal(reason);
    }).catch((thrown: unknown) => thrown);
    expect(isPublishNotSent(refused)).toBe(true);
    expect(refused).toMatchObject({ message: reason });
    expect(publishRefusalReason(refused)).toBe(reason);

    const provider = publishCallError(new Error("10.0.0.7 said no"), 401);
    expect(isPublishNotSent(provider)).toBe(true);
    expect(publishRefusalReason(provider)).toBeUndefined();
    expect(
      publishRefusalReason(
        Object.assign(new Error("It timed out"), { publicMessage: "No" }),
      ),
    ).toBeUndefined();
  });

  it("is told by name, so a package with its own copy is understood", () => {
    const foreign = Object.assign(new Error("No"), {
      name: "PublishNotSentError",
    });
    expect(isPublishNotSent(foreign)).toBe(true);
    expect(
      publishRefusalReason(
        Object.assign(foreign, { publicMessage: "Shorter" }),
      ),
    ).toBe("Shorter");
    expect(isPublishNotSent(new PublishNotSentError("No"))).toBe(true);
  });
});
