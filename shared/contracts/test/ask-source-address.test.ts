import { describe, expect, it } from "bun:test";
import {
  SourceCitationSchema,
  addressedPeerSource,
} from "../src/agent-response";
import { chatSourceCitationSchema } from "../src/chat";

// A source from another brain carries the address of its entry, so the
// editors open it as they open a link to that entry.
describe("a source's address", () => {
  it("rides on a citation when it names another brain's entry", () => {
    const cited = SourceCitationSchema.parse({
      id: "post:tea",
      source: "post",
      address: "@yeehaa.io/post/tea",
    });
    expect(cited.address).toBe("@yeehaa.io/post/tea");
    expect(
      SourceCitationSchema.parse({ id: "post:tea", source: "post" }).address,
    ).toBeUndefined();
  });

  it("is refused when it is no address of another brain's entry", () => {
    for (const address of ["post/tea", "@yeehaa.io", "nonsense", ""]) {
      expect(
        SourceCitationSchema.safeParse({ id: "x", source: "post", address })
          .success,
      ).toBe(false);
    }
  });

  it("rides on a chat citation", () => {
    expect(
      chatSourceCitationSchema.parse({
        id: "post:tea",
        source: "post",
        address: "@yeehaa.io/post/tea",
      }).address,
    ).toBe("@yeehaa.io/post/tea");
  });
});

describe("a peer's source", () => {
  it("is addressed by the peer's domain and the type and id it reported", () => {
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "post:tea",
        source: "post",
        entityType: "post",
        entityId: "tea",
      }),
    ).toEqual({
      // Named by its address, so it is never taken for this brain's post:tea.
      id: "@yeehaa.io/post/tea",
      source: "post",
      entityType: "post",
      entityId: "tea",
      address: "@yeehaa.io/post/tea",
    });
  });

  it("keeps an id of several parts whole", () => {
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "chapter:book:one",
        source: "chapter",
        entityType: "chapter",
        entityId: "book:one",
      }).address,
    ).toBe("@yeehaa.io/chapter/book:one");
  });

  it("keeps the address the peer gave it, and is named by it", () => {
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "post:soil",
        source: "post",
        entityType: "post",
        entityId: "soil",
        address: "@jo.example/post/soil",
      }),
    ).toMatchObject({
      id: "@jo.example/post/soil",
      address: "@jo.example/post/soil",
    });
  });

  it("gets none when the peer named another brain for it, or no entry", () => {
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "post:soil",
        source: "post",
        entityType: "post",
        entityId: "soil",
        brain: { name: "Jo" },
      }).address,
    ).toBeUndefined();
    expect(
      addressedPeerSource("yeehaa.io", { id: "web:1", source: "web" }).address,
    ).toBeUndefined();
  });

  it("gets none when the type or id cannot be read back from one", () => {
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "x",
        source: "x",
        entityType: "Not A Type",
        entityId: "x",
      }).address,
    ).toBeUndefined();
    expect(
      addressedPeerSource("yeehaa.io", {
        id: "x",
        source: "post",
        entityType: "post",
        entityId: "a#b",
      }).address,
    ).toBeUndefined();
  });
});
