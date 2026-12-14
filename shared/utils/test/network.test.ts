import { describe, expect, it } from "bun:test";
import { isPrivatePeer, peerNetwork, visitorAddress } from "../src/network";

const proxy = "172.18.0.2";
const visitor = "203.0.113.7";
const headers = (entries: Record<string, string>): Headers =>
  new Headers(entries);

describe("peerNetwork", () => {
  it("buckets IPv4 by /24 and IPv6 by /64, mapped IPv4 with IPv4", () => {
    expect(peerNetwork("203.0.113.7")).toBe("v4:203.0.113");
    expect(peerNetwork("2001:db8:1:2:3:4:5:6")).toBe("v6:2001:db8:1:2");
    expect(peerNetwork("::ffff:203.0.113.7")).toBe("v4:203.0.113");
    expect(peerNetwork("not an address")).toBeUndefined();
  });
});

describe("isPrivatePeer", () => {
  it("is true for loopback and private networks only", () => {
    for (const peer of [
      "127.0.0.1",
      "::1",
      "10.1.2.3",
      "172.18.0.2",
      "192.168.1.1",
      "fd00::1",
    ])
      expect(isPrivatePeer(peer)).toBe(true);
    for (const peer of ["203.0.113.7", "172.32.0.1", "2001:db8::1", undefined])
      expect(isPrivatePeer(peer)).toBe(false);
  });
});

describe("visitorAddress", () => {
  it("is the address Cloudflare saw, behind the brain's own proxy", () => {
    expect(
      visitorAddress(proxy, headers({ "cf-connecting-ip": visitor })),
    ).toBe(visitor);
  });

  it("is the last forwarded address, the one the proxy added, without Cloudflare", () => {
    expect(
      visitorAddress(
        proxy,
        headers({ "x-forwarded-for": `198.51.100.1, ${visitor}` }),
      ),
    ).toBe(visitor);
  });

  it("skips a header that is not an address", () => {
    expect(
      visitorAddress(
        proxy,
        headers({ "cf-connecting-ip": "evil", "x-forwarded-for": visitor }),
      ),
    ).toBe(visitor);
    expect(visitorAddress(proxy, headers({ "x-forwarded-for": "evil" }))).toBe(
      proxy,
    );
  });

  it("is the socket's own address when a public peer sends headers", () => {
    expect(
      visitorAddress(
        visitor,
        headers({
          "cf-connecting-ip": "198.51.100.1",
          "x-forwarded-for": "198.51.100.1",
        }),
      ),
    ).toBe(visitor);
  });

  it("is the peer when there is no header, and nothing without a peer", () => {
    expect(visitorAddress(proxy, headers({}))).toBe(proxy);
    expect(
      visitorAddress(undefined, headers({ "cf-connecting-ip": visitor })),
    ).toBeUndefined();
  });
});
