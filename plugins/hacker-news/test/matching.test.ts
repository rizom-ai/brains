import { describe, expect, it } from "bun:test";
import { htmlToText } from "../src/html-text";
import { hostMatches, matchedLinkIn } from "../src/matching";

const domains = ["paperstage.tech", "yeehaa.io"];

describe("which links are the brain's", () => {
  it("matches a domain and its subdomains", () => {
    expect(hostMatches("https://paperstage.tech/", domains)).toBe(true);
    expect(hostMatches("https://www.paperstage.tech/try", domains)).toBe(true);
    expect(hostMatches("http://yeehaa.io/essays/x", domains)).toBe(true);
  });

  it("rejects lookalikes and other sites", () => {
    expect(hostMatches("https://notpaperstage.tech/", domains)).toBe(false);
    expect(hostMatches("https://paperstage.tech.evil.com/", domains)).toBe(
      false,
    );
    expect(hostMatches("https://github.com/paperstage.tech", domains)).toBe(
      false,
    );
    expect(hostMatches("not a url", domains)).toBe(false);
  });

  it("finds the brain's link in a comment, linked or mentioned bare", () => {
    expect(
      matchedLinkIn(
        'See <a href="https:&#x2F;&#x2F;paperstage.tech&#x2F;paperstage&#x2F;new" rel="nofollow">https:&#x2F;&#x2F;paperstage.tech&#x2F;paperstage&#x2F;new</a> for a demo',
        domains,
      ),
    ).toBe("https://paperstage.tech/paperstage/new");
    expect(matchedLinkIn("I read it on yeehaa.io last week.", domains)).toBe(
      "https://yeehaa.io",
    );
    expect(
      matchedLinkIn("Compare notpaperstage.tech and github.com", domains),
    ).toBeUndefined();
  });
});

describe("HN comment markup as plain text", () => {
  it("keeps paragraphs and decodes entities", () => {
    expect(
      htmlToText(
        'It&#x27;s neat.<p>See <a href="https:&#x2F;&#x2F;x.com">https:&#x2F;&#x2F;x.com</a> &amp; <i>more</i> &gt; less',
      ),
    ).toBe("It's neat.\n\nSee https://x.com & more > less");
  });
});
