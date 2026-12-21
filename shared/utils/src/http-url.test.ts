import { describe, expect, it } from "bun:test";
import { httpUrlSchema } from "./http-url";

describe("a web page's address", () => {
  it("refuses every scheme but http and https, however it is cased or spaced", () => {
    for (const url of [
      "javascript:alert(document.cookie)",
      "JaVaScRiPt:alert(1)",
      " javascript:alert(1)",
      "\n\tjavascript:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "DATA:text/html,x",
      "vbscript:msgbox(1)",
      " VBScript:msgbox(1)",
      "file:///etc/passwd",
      "FILE:///etc/passwd",
      "ftp://yeehaa.io/tea",
      "/essays/tea",
      "https://",
      "",
    ]) {
      expect(httpUrlSchema.safeParse(url).success).toBe(false);
    }
  });

  it("takes an absolute http or https address", () => {
    for (const url of [
      "https://yeehaa.io/essays/tea",
      "http://yeehaa.io/essays/tea",
      "HTTPS://Yeehaa.io/essays/tea",
    ]) {
      expect(httpUrlSchema.safeParse(url).success).toBe(true);
    }
  });
});
