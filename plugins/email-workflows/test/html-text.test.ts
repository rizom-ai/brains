import { describe, expect, it } from "bun:test";
import { htmlToText } from "../src/lib/html-text";

describe("htmlToText", () => {
  it("drops script, style and comment blocks", () => {
    expect(
      htmlToText(
        '<style>p{color:red}</style><!--[if mso]><p>outlook</p><![endif]--><p>Hello</p><SCRIPT type="x">alert("<b>")</SCRIPT>',
      ),
    ).toBe("Hello");
  });

  it("turns tags into spaces and collapses whitespace", () => {
    expect(htmlToText("<p>One</p><p>Two</p>\n\n<br/>  Three")).toBe(
      "One Two Three",
    );
  });

  it("decodes common named and numeric entities once", () => {
    expect(
      htmlToText(
        "Fish &amp; chips&nbsp;&lt;b&gt; &quot;q&quot; &#39;s &apos;t &#8364; &#x1F600; &amp;lt;",
      ),
    ).toBe("Fish & chips <b> \"q\" 's 't € 😀 &lt;");
  });

  it("leaves unknown entities as written", () => {
    expect(htmlToText("a &bogus; b &#xZZ;")).toBe("a &bogus; b &#xZZ;");
  });
});
