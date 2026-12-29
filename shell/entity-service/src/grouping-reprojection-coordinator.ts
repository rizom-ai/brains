import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { GroupingProjectionTarget } from "./grouping-projection-state";

type GroupingReprojectionState = "unready" | "scanning" | "ready";

type GroupingReprojectionStep = "scan" | "finish" | "fail" | "invalidate";

const groupingReprojectionMachine: StateMachine<
  GroupingReprojectionState,
  GroupingReprojectionStep
> = defineStateMachine({
  name: "grouping reprojection",
  initial: ["unready"],
  states: ["unready", "scanning", "ready"],
  steps: {
    scan: { from: ["unready", "ready"], to: "scanning" },
    finish: { from: ["scanning"], to: "ready" },
    fail: { from: ["scanning"], to: "unready" },
    /** A scan that is running reads the current definitions as it ends. */
    invalidate: { from: ["unready", "ready"], to: "unready" },
  },
});

/** Passes one scan makes while definitions keep changing under it. */
const MAX_PASSES = 4;

interface ReprojectionDependencies {
  pending(): GroupingProjectionTarget[];
  complete(targets: readonly GroupingProjectionTarget[]): void;
  refresh(): Promise<void>;
  project(
    targets: readonly GroupingProjectionTarget[] | undefined,
  ): Promise<void>;
}

/** Caller-triggered scans only: no timers, durable jobs or persistent readiness. */
export class GroupingReprojection {
  private readonly dependencies: ReprojectionDependencies;
  private state: GroupingReprojectionState = "unready";
  /** The scan that is running, or the last one. */
  private scan: Promise<void> = Promise.resolve();
  private fullRequested = false;

  constructor(dependencies: ReprojectionDependencies) {
    this.dependencies = dependencies;
  }

  public isReady(): boolean {
    return this.state === "ready" && !this.hasWork();
  }

  public invalidate(): void {
    if (groupingReprojectionMachine.can(this.state, "invalidate"))
      this.step("invalidate");
  }

  public run(full = false): Promise<void> {
    this.fullRequested ||= full || this.state === "unready";
    if (this.state === "scanning") return this.scan;
    if (this.isReady()) return Promise.resolve();
    this.step("scan");
    this.scan = this.drain(MAX_PASSES).catch((error: unknown) => {
      this.step("fail");
      throw error;
    });
    return this.scan;
  }

  private step(step: GroupingReprojectionStep): void {
    this.state = groupingReprojectionMachine.take(this.state, step);
  }

  private hasWork(): boolean {
    return this.fullRequested || this.dependencies.pending().length > 0;
  }

  private async drain(passes: number): Promise<void> {
    if (passes === 0)
      throw new Error(
        "Grouping definitions changed repeatedly during reprojection; retry when changes settle",
      );
    await this.dependencies.refresh();
    const targets = this.dependencies.pending();
    const full = this.fullRequested;
    this.fullRequested = false;
    try {
      if (full || targets.length > 0)
        await this.dependencies.project(full ? undefined : targets);
    } catch (error) {
      this.fullRequested ||= full;
      throw error;
    }
    this.dependencies.complete(targets);
    // A source change during the pass cannot publish readiness for an older set.
    await this.dependencies.refresh();
    if (this.hasWork()) return this.drain(passes - 1);
    this.step("finish");
  }
}
