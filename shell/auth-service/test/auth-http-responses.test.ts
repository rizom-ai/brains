import {
  requireSameOriginJson,
  requireSameOriginRequest,
} from "@brains/plugins";
import { describe, expect, it } from "bun:test";
import { getErrorMessage } from "@brains/utils/error";
import {
  htmlResponse,
  redirectTargetSource,
  safeRelativeReturnTo,
} from "../src/http-responses";

describe("auth HTTP mutation guards", () => {
  it("accepts same-origin JSON requests", () => {
    const request = new Request(
      "https://brain.example.com/auth/admin/mutations",
      {
        method: "POST",
        headers: {
          origin: "https://brain.example.com",
          "content-type": "application/json; charset=utf-8",
        },
      },
    );

    expect(requireSameOriginJson(request)).toBeUndefined();
  });

  it("accepts same-origin non-JSON requests when only CSRF protection is needed", () => {
    const request = new Request("https://brain.example.com/upload", {
      method: "POST",
      headers: {
        origin: "https://brain.example.com",
        "content-type": "multipart/form-data; boundary=fixture",
      },
    });

    expect(requireSameOriginRequest(request)).toBeUndefined();
  });

  it("accepts browser requests forwarded by a TLS-terminating proxy", () => {
    const request = new Request(
      "http://brain.example.com/auth/admin/mutations",
      {
        method: "POST",
        headers: {
          host: "brain.example.com",
          "x-forwarded-proto": "https",
          origin: "https://brain.example.com",
          "content-type": "application/json",
        },
      },
    );

    expect(requireSameOriginJson(request)).toBeUndefined();
  });

  it("rejects cross-origin requests behind a TLS-terminating proxy", async () => {
    const response = requireSameOriginJson(
      new Request("http://brain.example.com/auth/admin/mutations", {
        method: "POST",
        headers: {
          host: "brain.example.com",
          "x-forwarded-proto": "https",
          origin: "https://attacker.example.com",
          "content-type": "application/json",
        },
      }),
    );

    expect(response?.status).toBe(403);
    expect(await response?.json()).toEqual({
      error: "Same-origin request required",
    });
  });

  it("returns private errors for cross-origin and non-JSON requests", async () => {
    const crossOrigin = requireSameOriginJson(
      new Request("https://brain.example.com/auth/admin/mutations", {
        method: "POST",
        headers: {
          origin: "https://other.example.com",
          "content-type": "application/json",
        },
      }),
    );
    expect(crossOrigin?.status).toBe(403);
    expect(crossOrigin?.headers.get("cache-control")).toBe("no-store");
    expect(await crossOrigin?.json()).toEqual({
      error: "Same-origin request required",
    });

    const nonJson = requireSameOriginJson(
      new Request("https://brain.example.com/auth/admin/mutations", {
        method: "POST",
        headers: {
          origin: "https://brain.example.com",
          "content-type": "text/plain",
        },
      }),
    );
    expect(nonJson?.status).toBe(415);
    expect(await nonJson?.json()).toEqual({ error: "JSON request required" });
  });
});

describe("getErrorMessage in auth responses", () => {
  it("uses Error messages without exposing unknown thrown values", () => {
    expect(getErrorMessage(new Error("Known failure"), "Fallback")).toBe(
      "Known failure",
    );
    expect(getErrorMessage({ secret: "value" }, "Fallback")).toBe("Fallback");
  });
});

describe("safeRelativeReturnTo", () => {
  it("keeps same-origin paths unchanged", () => {
    for (const value of [
      "/",
      "/dashboard",
      "/studio?x=1#y",
      "/setup?token=abc_DEF-123",
      "/authorize?redirect_uri=http%3A%2F%2F127.0.0.1%3A6274%2Fcb&state=a%20b",
    ]) {
      expect(safeRelativeReturnTo(value)).toBe(value);
    }
  });

  it("falls back to the root for values that leave the origin", () => {
    for (const value of [
      null,
      "",
      "dashboard",
      "https://evil.example",
      "http://evil.example/path",
      "javascript:alert(1)",
      "//evil.example",
      "/\\evil.example",
      "\\/evil.example",
      "\\\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/\r/evil.example",
      "/dashboard\u0000",
      "/dashboard\u007f",
      "/dashboard\\..\\x",
      " /dashboard",
    ]) {
      expect(safeRelativeReturnTo(value)).toBe("/");
    }
  });

  it("returns the normalized path", () => {
    expect(safeRelativeReturnTo("/a/../b?x=1")).toBe("/b?x=1");
    expect(safeRelativeReturnTo("/a/..//evil.example")).toBe("/");
  });
});

describe("htmlResponse", () => {
  it("tells browsers not to sniff the content type", () => {
    const response = htmlResponse(() => "<!doctype html>");

    expect(response.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("refuses framing and allows only the page's own nonced assets by default", async () => {
    const response = htmlResponse(
      (nonce) => `<style nonce="${nonce}"></style>`,
      403,
    );

    expect(response.status).toBe(403);
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    const policy = response.headers.get("content-security-policy") ?? "";
    const nonce = /nonce="([^"]+)"/.exec(await response.text())?.[1];
    expect(policy.split("; ")).toEqual([
      "default-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "connect-src 'self'",
      `script-src 'nonce-${nonce}'`,
      `style-src 'nonce-${nonce}' https://fonts.googleapis.com`,
      "font-src https://fonts.gstatic.com",
      "img-src data:",
    ]);
  });
});

describe("redirectTargetSource", () => {
  it("names the redirect's origin or app scheme, and nothing that could add a directive", () => {
    expect(redirectTargetSource("https://app.example:8443/cb?x=1")).toBe(
      "https://app.example:8443",
    );
    expect(redirectTargetSource("http://[::1]:3000/cb")).toBe(
      "http://[::1]:3000",
    );
    expect(redirectTargetSource("com.example.app:/oauth")).toBe(
      "com.example.app:",
    );
    for (const unsafe of [
      "https://a;frame-ancestors.example/cb",
      "https://a,b.example/cb",
      "javascript:alert(1)",
      "data:text/html,x",
      "not a url",
    ]) {
      expect(redirectTargetSource(unsafe)).toBeUndefined();
    }
  });
});
