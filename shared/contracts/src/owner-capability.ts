import { z } from "@brains/utils/zod";

/** Operational switches, never plugin names or a package installation surface. */
export const capabilityIds: readonly [
  "topic-extraction",
  "faq-capture",
  "channel-pickup",
] = ["topic-extraction", "faq-capture", "channel-pickup"];
export type CapabilityId = (typeof capabilityIds)[number];
export function capabilityPath(id: CapabilityId): string {
  return `/api/capabilities/${id}`;
}
export const automationPolicySchema: z.ZodEnum<{
  enabled: "enabled";
  paused: "paused";
}> = z.enum(["enabled", "paused"]);
export type AutomationPolicy = z.output<typeof automationPolicySchema>;
export interface CapabilityView {
  management: "owner" | "operator" | "missing-key";
  revision: number;
  enabled: boolean;
  prerequisite?: string | undefined;
  scope: string;
}
export const capabilityViewSchema: z.ZodType<CapabilityView> = z.strictObject({
  management: z.enum(["owner", "operator", "missing-key"]),
  revision: z.number().int().nonnegative(),
  enabled: z.boolean(),
  prerequisite: z.string().optional(),
  scope: z.string(),
});
export interface CapabilityChange {
  revision: number;
  action: "pause" | "enable";
}
export const capabilityChangeSchema: z.ZodType<CapabilityChange> =
  z.strictObject({
    revision: z.number().int().nonnegative(),
    action: z.enum(["pause", "enable"]),
  });
