import type { CapacityLimit } from "@brains/contracts";
import type { FormAdmissionPolicy } from "./admission-state";

/** One admission window's use across all visitors. */
export interface FormAdmissionUsage {
  requests: number;
  forms: number;
  submissions: number;
}

/** A form's admission limits for the capacity report: each policy value,
 * this window's use where it is counted for everyone, and its brain.yaml
 * path. Per-network use is left out: it differs by visitor. */
export function formCapacity(options: {
  formId: string;
  pluginId: string;
  policy: FormAdmissionPolicy;
  usage: FormAdmissionUsage;
}): CapacityLimit[] {
  const { policy, usage } = options;
  const area = `form ${options.formId}`;
  const setIn = (field: keyof FormAdmissionPolicy): string =>
    `brain.yaml plugins.${options.pluginId}.intake.admission.${field}`;
  const counted = (
    noun: "requests" | "forms" | "submissions",
    global: "globalRequests" | "globalForms" | "globalSubmissions",
    network: "networkRequests" | "networkForms" | "networkSubmissions",
  ): CapacityLimit[] => [
    {
      area,
      limit: `${noun} per window, all visitors`,
      value: policy[global],
      unit: noun,
      used: usage[noun],
      setIn: setIn(global),
    },
    {
      area,
      limit: `${noun} per window, one network`,
      value: policy[network],
      unit: noun,
      setIn: setIn(network),
    },
  ];
  return [
    ...counted("requests", "globalRequests", "networkRequests"),
    ...counted("forms", "globalForms", "networkForms"),
    ...counted("submissions", "globalSubmissions", "networkSubmissions"),
    {
      area,
      limit: "window",
      value: policy.windowSeconds,
      unit: "seconds",
      setIn: setIn("windowSeconds"),
    },
  ];
}
