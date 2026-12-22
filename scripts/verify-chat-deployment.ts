#!/usr/bin/env bun

const reads = ["sessions", "history", "draft", "canvas"];
/** Consume only the fixed markers from one current web process, in log order.
 * No credentials, conversation payloads or browser session are needed. */
export async function checkChatDeployment(
  origin: string,
  markers: AsyncIterable<string> | Iterable<string>,
  request: (url: URL, init: RequestInit) => Promise<Response> = fetch,
): Promise<{ checks: string[]; status: "verified" | "failed" | "unobserved" }> {
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw new Error("Expected a public HTTPS origin");
  const checks: string[] = [];
  let failed = false;
  for (const path of ["/chat", "/api/chat/sessions", "/api/chat/continuity"]) {
    const response = await request(new URL(path, base), {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
      ...(path.endsWith("/continuity")
        ? {
            method: "POST",
            headers: {
              origin: base.origin,
              "content-type": "application/json",
            },
            body: "{}",
          }
        : {}),
    });
    await response.body?.cancel();
    const location = new URL(response.headers.get("location") ?? "/", base);
    const ok =
      path === "/chat"
        ? [302, 303, 307, 308].includes(response.status) &&
          location.origin === base.origin &&
          location.pathname === "/login"
        : [401, 403].includes(response.status);
    checks.push(
      `${path} signed-out gate: ${ok ? "ok" : "failed"} (${response.status})`,
    );
    failed ||= !ok;
  }
  const last = new Map<string, string>();
  for await (const marker of markers) {
    const match =
      /^studio-chat-read (sessions|draft|history|canvas) (ok|partial|failed)$/.exec(
        marker,
      );
    if (match?.[1] && match[2]) last.set(match[1], match[2]);
  }
  for (const read of reads) {
    const result = last.get(read);
    checks.push(`Signed-in ${read}: ${result ?? "not observed"}`);
    if (result && result !== "ok") failed = true;
  }
  return {
    checks,
    status: failed
      ? "failed"
      : last.size === reads.length
        ? "verified"
        : "unobserved",
  };
}
if (import.meta.main) {
  const origin = process.argv[2];
  if (!origin)
    throw new Error(
      "Usage: bun scripts/verify-chat-deployment.ts https://brain.example < current-process-markers",
    );
  const result = await checkChatDeployment(
    origin,
    (await Bun.stdin.text()).split(/\r?\n/),
  );
  console.log(result.checks.join("\n"));
  process.exitCode =
    result.status === "verified" ? 0 : result.status === "failed" ? 1 : 2;
}
