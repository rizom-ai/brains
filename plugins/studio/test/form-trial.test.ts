import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { formTrialContract } from "@brains/contracts";
import {
  createMockShell,
  createTempDataDir,
  probeService,
} from "@brains/plugins/test";
import { studioPlugin } from "./studio-plugins";

/**
 * A form tried in the editor is scored by the forms package that serves its
 * target, as the site scores a submission (docs/plans/form-editor-as-the-test.md).
 */

async function studio(options: { serves: boolean }): Promise<{
  cookie: string;
  post: (body: unknown) => Promise<Response>;
}> {
  const shell = createMockShell({ domain: "yeehaa.io" });
  // Two forms packages: one for messages, one for quiz results.
  for (const [id, target] of [
    ["contact", "contact-message"],
    ["quiz", "quiz-result"],
  ] as const) {
    const { runtime } = await probeService(shell, { id });
    runtime.answer(formTrialContract, ({ request }) =>
      options.serves && request.form["target"] === target
        ? {
            status: "scored",
            scores: [{ dimension: "brand", outcome: "care", points: 2 }],
            results: [{ dimension: "brand", outcome: "care" }],
            readings: [],
          }
        : { status: "elsewhere" },
    );
  }
  const authPlugin = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-form-trial-"),
  });
  await authPlugin.register(shell);
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const plugin = studioPlugin();
  await plugin.register(shell);
  const route = plugin
    .getWebRoutes()
    .find(
      (candidate) =>
        candidate.path === "/studio/api/form-trial" &&
        candidate.method === "POST",
    );
  if (!route) throw new Error("Missing the trial route");
  return {
    cookie,
    post: async (body): Promise<Response> =>
      route.handler(
        new Request("https://yeehaa.io/studio/api/form-trial", {
          method: "POST",
          headers: {
            Cookie: cookie,
            "Content-Type": "application/json",
            Origin: "https://yeehaa.io",
          },
          body: JSON.stringify(body),
        }),
      ),
  };
}

describe("a form's trial", () => {
  it("is scored by the package that serves the form's target", async () => {
    const { post } = await studio({ serves: true });
    const response = await post({
      form: { target: "quiz-result", title: "Brand test" },
      answers: { q1: "a" },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "scored",
      scores: [{ dimension: "brand", outcome: "care", points: 2 }],
      results: [{ dimension: "brand", outcome: "care" }],
      readings: [],
    });
  });

  it("says so when no package on the brain serves the form's target", async () => {
    const { post } = await studio({ serves: false });
    const response = await post({
      form: { target: "quiz-result" },
      answers: {},
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error:
        'No forms package on this brain takes submissions of "quiz-result", so it cannot be tried here.',
    });
  });

  it("needs a form and answers", async () => {
    const { post } = await studio({ serves: true });
    expect((await post({ form: "nothing" })).status).toBe(400);
  });
});
