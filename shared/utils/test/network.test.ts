import { describe, expect, it } from "bun:test";
import {
  isOwnMachineRequest,
  cameThroughProxy,
  countedNetwork,
  isLocalAddress,
  isPrivatePeer,
  peerNetwork,
  trustsForwardedHost,
  visitorAddress,
} from "../src/network";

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

describe("trustsForwardedHost", () => {
  it("believes the proxy's private peer, and with no proxy only this machine", () => {
    for (const proxy of ["cloudflare", "reverse-proxy"] as const) {
      expect(trustsForwardedHost("172.18.0.2", proxy)).toBe(true);
      expect(trustsForwardedHost("198.51.100.1", proxy)).toBe(false);
      expect(trustsForwardedHost(undefined, proxy)).toBe(false);
    }
    expect(trustsForwardedHost("172.18.0.2", "none")).toBe(false);
    for (const peer of ["127.0.0.1", "::ffff:127.0.0.1", "::1"])
      expect(trustsForwardedHost(peer, "none")).toBe(true);
  });
});

describe("isOwnMachineRequest", () => {
  const own = { host: "127.0.0.1:8080" };

  it("takes a request made on this machine to its own address", () => {
    for (const host of ["127.0.0.1:8080", "localhost", "[::1]:8080"])
      expect(isOwnMachineRequest("127.0.0.1", new Headers({ host }))).toBe(
        true,
      );
    expect(isOwnMachineRequest("::1", new Headers(own))).toBe(true);
  });

  it("takes no other peer, and no request a proxy passes on", () => {
    expect(isOwnMachineRequest("172.18.0.2", new Headers(own))).toBe(false);
    expect(isOwnMachineRequest(undefined, new Headers(own))).toBe(false);
    expect(
      isOwnMachineRequest("127.0.0.1", new Headers({ host: "brain.example" })),
    ).toBe(false);
    for (const name of ["x-forwarded-for", "cf-connecting-ip", "via"])
      expect(
        isOwnMachineRequest("127.0.0.1", new Headers({ ...own, [name]: "x" })),
      ).toBe(false);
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

describe("countedNetwork", () => {
  it("limits a public visitor's network, and not a local address, which may be anyone's", () => {
    expect(countedNetwork("203.0.113.7")).toEqual({
      name: "v4:203.0.113",
      limited: true,
    });
    expect(countedNetwork("2001:db8:1:2::9")).toEqual({
      name: "v6:2001:db8:1:2",
      limited: true,
    });
    for (const address of [proxy, "::ffff:127.0.0.1", "fe80::1%eth0"])
      expect(countedNetwork(address)).toEqual({
        name: "local",
        limited: false,
      });
  });

  it("names no network without an address", () => {
    expect(countedNetwork(undefined)).toBeUndefined();
    expect(countedNetwork("not an address")).toBeUndefined();
  });
});

describe("isLocalAddress", () => {
  it("is true for every address no visitor has on the internet", () => {
    for (const address of [
      "127.0.0.1",
      "::1",
      "10.1.2.3",
      "172.18.0.2",
      "192.168.1.1",
      "::ffff:10.0.0.2",
      "fd00::1",
      "169.254.10.1",
      "fe80::1",
      "fe80::1%eth0",
      "100.64.0.1",
      "100.127.255.254",
    ])
      expect({ address, local: isLocalAddress(address) }).toEqual({
        address,
        local: true,
      });
  });

  it("is false for a public address, and for what is no address at all", () => {
    for (const address of [
      "203.0.113.7",
      "172.32.0.1",
      "100.63.0.1",
      "100.128.0.1",
      "169.253.0.1",
      "2001:db8::1",
      "fec0::1",
      "evil",
      "",
      undefined,
    ])
      expect({ address, local: isLocalAddress(address) }).toEqual({
        address,
        local: false,
      });
  });
});

describe("cameThroughProxy", () => {
  it("is true for a request that names a proxy, or asks for a public name", () => {
    for (const sent of [
      { host: "brain.example.com" },
      { host: "brain.example.com:443" },
      { host: "127.0.0.1:8080", "x-forwarded-for": visitor },
      { host: "localhost:8080", via: "1.1 Caddy" },
    ])
      expect(cameThroughProxy(new Headers(sent))).toBe(true);
  });

  it("is false for somebody on this machine, and for a container beside the brain", () => {
    for (const host of [
      "localhost:8080",
      "preview.localhost:8080",
      "127.0.0.1:8080",
      "[::1]:8080",
      "[::ffff:10.0.0.2]:8080",
      "172.18.0.5:8080",
      "brain-web-1:8080",
    ])
      expect(cameThroughProxy(new Headers({ host }))).toBe(false);
    expect(cameThroughProxy(new Headers())).toBe(false);
  });
});

describe("visitorAddress", () => {
  const spoofed = "198.51.100.1";

  describe("with Cloudflare in front, through the deployment's proxy", () => {
    it("is the address Cloudflare saw", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "cf-connecting-ip": visitor }),
          "cloudflare",
        ),
      ).toBe(visitor);
    });

    it("never reads X-Forwarded-For, which names a Cloudflare edge or the client's own claim", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "cf-connecting-ip": visitor, "x-forwarded-for": spoofed }),
          "cloudflare",
        ),
      ).toBe(visitor);
      expect(
        visitorAddress(
          proxy,
          headers({ "x-forwarded-for": spoofed }),
          "cloudflare",
        ),
      ).toBe(proxy);
    });

    it("ignores a header that is not an address", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "cf-connecting-ip": "evil" }),
          "cloudflare",
        ),
      ).toBe(proxy);
    });

    it("ignores a public peer's spoofed header: that peer reached the brain past Cloudflare", () => {
      expect(
        visitorAddress(
          visitor,
          headers({ "cf-connecting-ip": spoofed }),
          "cloudflare",
        ),
      ).toBe(visitor);
    });
  });

  describe("with a plain reverse proxy in front", () => {
    // Kamal's proxy, terminating TLS, replaces X-Forwarded-For with the
    // address it saw; other proxies append it. Either way it is the last.
    it("is the last forwarded address, the one the proxy added", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "x-forwarded-for": `${spoofed}, ${visitor}` }),
          "reverse-proxy",
        ),
      ).toBe(visitor);
    });

    it("ignores a spoofed Cloudflare header, which the proxy passes through", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "cf-connecting-ip": spoofed, "x-forwarded-for": visitor }),
          "reverse-proxy",
        ),
      ).toBe(visitor);
      expect(
        visitorAddress(
          proxy,
          headers({ "cf-connecting-ip": spoofed }),
          "reverse-proxy",
        ),
      ).toBe(proxy);
    });

    it("ignores a forwarded entry that is not an address, and a public peer's headers", () => {
      expect(
        visitorAddress(
          proxy,
          headers({ "x-forwarded-for": "evil" }),
          "reverse-proxy",
        ),
      ).toBe(proxy);
      expect(
        visitorAddress(
          visitor,
          headers({ "x-forwarded-for": spoofed }),
          "reverse-proxy",
        ),
      ).toBe(visitor);
    });
  });

  describe("with no proxy in front", () => {
    it("is the socket's own address, even from a private network, whatever the headers say", () => {
      for (const peer of [visitor, "192.168.1.20", "127.0.0.1"])
        expect(
          visitorAddress(
            peer,
            headers({
              "cf-connecting-ip": spoofed,
              "x-forwarded-for": spoofed,
            }),
            "none",
          ),
        ).toBe(peer);
    });
  });

  it("is nothing without a peer, in every setting", () => {
    for (const setting of ["cloudflare", "reverse-proxy", "none"] as const)
      expect(
        visitorAddress(
          undefined,
          headers({ "cf-connecting-ip": visitor }),
          setting,
        ),
      ).toBeUndefined();
  });
});
