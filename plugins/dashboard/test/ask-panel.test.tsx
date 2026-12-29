import { describe, expect, test } from "bun:test";
import {
  ASK_BOX_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
} from "@brains/contracts";
import { createMockAppInfo } from "@brains/plugins/test";
import {
  renderDashboardPageHtml,
  type DashboardRenderInput,
} from "../src/dashboard-page";

const input: DashboardRenderInput = {
  title: "Test Brain",
  baseUrl: "https://brain.test",
  character: { role: "", purpose: "", values: [] },
  profile: { name: "Test Brain" },
  appInfo: createMockAppInfo(),
  widgets: {},
};
describe("optional public Ask invitation", () => {
  test("is absent by default, including its client assets", () => {
    const html = renderDashboardPageHtml(input);
    expect(html).not.toContain('href="#ask"');
    expect(html).not.toContain("/ask/assets/dashboard.");
  });
  test("hosts Web Chat without copying copy, runtime or mockup controls", () => {
    const html = renderDashboardPageHtml({ ...input, askEnabled: true });
    expect(html).toContain('href="#ask"');
    expect(html).toContain('<details class="dashboard-ask">');
    expect(html).toContain('id="ask"');
    expect(html).toContain("data-guest-dashboard");
    expect(html).toContain(`${ASK_STYLED_ATTRIBUTE}=""`);
    expect(html).toContain(`${ASK_BOX_ATTRIBUTE}=""`);
    expect(html).toContain(`${ASK_NAME_ATTRIBUTE}="Test Brain"`);
    expect(html).toContain("/ask/assets/dashboard.js");
    expect(html).toContain("/ask/assets/dashboard.css");
    expect(html).not.toContain("mock-enable");
    expect(html).not.toContain("What’s on your mind?");
    expect(html.indexOf("data-guest-dashboard")).toBeLessThan(
      html.indexOf('id="knowledge"'),
    );
  });
});
