import type { ClassRuntimeState } from "@brains/sdk/internal/interface-runtime";
import { createDefaultGuestPolicy } from "./guest-preset";
import { GuestAdmission, type GuestBudgetStatus } from "./guest-admission";
import type { EnabledGuestPolicy } from "./guest-policy";
import type { GuestSpend } from "./guest-spend";

export interface GuestDoorStatus extends GuestBudgetStatus {
  /** The brain's budget has money left, and guest chat can answer. */
  enabled: boolean;
  /** The brain's budget has money left. */
  funded: boolean;
  ready: boolean;
  origin: string;
}
interface ControlContext {
  readonly runtimeState: ClassRuntimeState;
  readonly siteUrl: string | undefined;
  readonly previewUrl: string | undefined;
  /** The brain's one budget, which guest chat spends from. */
  readonly spend: GuestSpend;
}

/**
 * Guest chat on the site, managed by the brain itself: open exactly while the
 * brain's budget, set in Studio under Brain → Spending, has money left and
 * the guest profile is ready. There is no separate switch.
 */
export class GuestAccessControl {
  readonly policy: EnabledGuestPolicy | undefined;
  private readonly admission: GuestAdmission | undefined;
  private readonly ready: () => boolean;
  constructor(
    context: ControlContext,
    ready: () => boolean,
    available: boolean,
    model: string,
    now?: () => number,
  ) {
    this.ready = ready;
    // The site itself, and its preview when it has its own host.
    const origin = context.siteUrl;
    if (!available || !origin || new URL(origin).protocol !== "https:") return;
    const preview = context.previewUrl;
    const previewOrigin =
      preview && preview !== origin && new URL(preview).protocol === "https:"
        ? preview
        : undefined;
    const defaults = createDefaultGuestPolicy(origin, model, previewOrigin);
    if (!defaults.enabled) return;
    this.policy = { ...defaults, budgeted: true };
    this.admission = new GuestAdmission(context.runtimeState, this.policy, {
      spend: context.spend,
      ...(now ? { now } : {}),
    });
  }

  /**
   * The owner's view of the door: the brain's budget, and whether it answers.
   * Undefined while the budget cannot be read.
   */
  async status(): Promise<GuestDoorStatus | undefined> {
    if (!this.policy || !this.admission) return undefined;
    const state = await this.admission.accessStatus();
    if (!state) return undefined;
    return {
      ...state,
      enabled: state.enabled && this.ready(),
      funded: state.enabled,
      ready: this.ready(),
      origin: this.policy.origin,
    };
  }

  /** Hands a budget guest chat kept itself to the brain, once. */
  async adoptLegacyBudget(): Promise<void> {
    await this.admission?.adoptLegacyBudget();
  }

  /**
   * The brain has a budget, used up or not. Undefined while the budget cannot
   * be read.
   */
  async hasBudget(): Promise<boolean | undefined> {
    if (!this.admission) return false;
    const state = await this.admission.accessStatus();
    return state ? state.budgetMicroUsd > 0 : undefined;
  }

  /**
   * The brain's budget has money left: the site offers guest chat. Unlike
   * isOpen, this does not wait for the guest profile, which is not ready
   * while the search index loads after a restart. Undefined while the budget
   * cannot be read.
   */
  async isFunded(): Promise<boolean | undefined> {
    if (!this.admission) return false;
    const state = await this.admission.accessStatus();
    return state ? state.enabled : undefined;
  }

  /** Guest chat can answer: the brain's budget has money left and the guest profile is ready. */
  async isOpen(): Promise<boolean> {
    return (await this.isFunded()) === true && this.ready();
  }
}
