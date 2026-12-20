import { describe, expect, it } from "bun:test";
import {
  hashIdentityKey,
  normalizeIdentityKey,
  ownsDeliveryAddress,
} from "../src/identity-store";

const key = (type: string, subject: string): string =>
  hashIdentityKey(normalizeIdentityKey({ type, subject }));

describe("ownsDeliveryAddress", () => {
  it("accepts the address the identity key was made from", () => {
    expect(
      ownsDeliveryAddress({
        type: "email",
        deliverySubject: "reader@example.org",
        identityKeyHash: key("email", "reader@example.org"),
      }),
    ).toBe(true);
  });

  it("refuses another address or another channel for the same key", () => {
    const identityKeyHash = key("email", "reader@example.org");
    expect(
      ownsDeliveryAddress({
        type: "email",
        deliverySubject: "someone-else@example.org",
        identityKeyHash,
      }),
    ).toBe(false);
    expect(
      ownsDeliveryAddress({
        type: "matrix",
        deliverySubject: "reader@example.org",
        identityKeyHash,
      }),
    ).toBe(false);
  });
});
