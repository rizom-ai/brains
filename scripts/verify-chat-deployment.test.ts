import { expect, it } from "bun:test";
import { checkChatDeployment } from "./verify-chat-deployment";
const origin = "https://brain.example";
const markers = ["sessions", "history", "draft", "canvas"].map(
  (read) => `studio-chat-read ${read} ok`,
);
const protectedRoutes = async (url: URL): Promise<Response> =>
  url.pathname === "/chat"
    ? Response.redirect(`${origin}/login?return_to=/chat`)
    : new Response(null, { status: 403 });
it("requires real signed-in read outcomes as well as the anonymous gates", async () => {
  expect((await checkChatDeployment(origin, [], protectedRoutes)).status).toBe(
    "unobserved",
  );
  expect(
    (await checkChatDeployment(origin, markers, protectedRoutes)).status,
  ).toBe("verified");
  expect(
    (await checkChatDeployment(origin, markers, async () => Response.json({})))
      .status,
  ).toBe("failed");
});
it("reports the latest outcome without echoing other log content", async () => {
  const lines = [
    ...markers,
    "private data",
    "studio-chat-read sessions partial",
  ];
  const result = await checkChatDeployment(origin, lines, protectedRoutes);
  expect(result.status).toBe("failed");
  expect(result.checks.join(" ")).not.toContain("private data");
  expect(
    (
      await checkChatDeployment(
        origin,
        [...lines, "studio-chat-read sessions ok"],
        protectedRoutes,
      )
    ).status,
  ).toBe("verified");
});
