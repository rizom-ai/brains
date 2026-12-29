import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { PluginStatus, type PluginInfo } from "./types";

/**
 * An installed plugin. Its finalize and ready hooks run while it is
 * initialized, and one that throws fails it. A disabled plugin is torn down
 * for good: nothing initializes it again.
 */
export const pluginMachine: StateMachine<
  PluginStatus,
  "initialize" | "fail" | "disable"
> = defineStateMachine({
  name: "plugin",
  initial: [PluginStatus.REGISTERED],
  states: [
    PluginStatus.REGISTERED,
    PluginStatus.INITIALIZED,
    PluginStatus.ERROR,
    PluginStatus.DISABLED,
  ],
  steps: {
    initialize: {
      from: [PluginStatus.REGISTERED],
      to: PluginStatus.INITIALIZED,
    },
    /** A hook may still throw after the plugin was disabled under it. */
    fail: {
      from: [
        PluginStatus.REGISTERED,
        PluginStatus.INITIALIZED,
        PluginStatus.ERROR,
        PluginStatus.DISABLED,
      ],
      to: PluginStatus.ERROR,
    },
    /** A failed plugin is torn down too, and stays the failure it is. */
    disable: {
      from: [PluginStatus.REGISTERED, PluginStatus.INITIALIZED],
      to: PluginStatus.DISABLED,
    },
  },
});

export function stepPlugin(
  info: PluginInfo,
  step: "initialize" | "disable",
): void {
  info.status = pluginMachine.take(info.status, step);
}

export function failPlugin(info: PluginInfo, error: Error): void {
  info.status = pluginMachine.take(info.status, "fail");
  info.error = error;
}
