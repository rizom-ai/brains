import { z } from "@brains/utils/zod";
import {
  roomMissedContract,
  roomsListContract,
  type AuthPrincipal,
  type Room,
  type RoomMissedView,
  type RoomsView,
} from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";
import type { RoomVault } from "./room-vault";
import { roomAnalyst, type RoomAssignments } from "./room-assignments";
import { fitting, relatedMessage } from "./room-missed";
import { askSchema, keptAsks, type RoomAsk } from "./room-asks";
import {
  ruleSchema,
  type PlanView,
  type Rule,
  type PlanAction,
} from "./room-plan-contract";

import {
  monitorSchema,
  checkProject,
  visibleReport,
  type Fact,
  type Monitor,
} from "./project-monitor";
type Owner = Pick<AuthPrincipal, "userId" | "personId"> | AuthPrincipal;
type Source = (owner: AuthPrincipal, id: string) => Promise<Fact[] | null>;
interface Entry {
  rule: Rule;
  seen: string[];
  person: string;
  since: number;
  expires: number;
}
interface Plan {
  monitor?: Monitor | undefined;
  revision: number;
  profile: string;
  entries: Entry[];
  asks: RoomAsk[];
  done: string[];
}
const schema: z.ZodType<Plan> = z.object({
  monitor: monitorSchema.optional(),
  revision: z.number(),
  profile: z.string(),
  // Absent in a plan of before there was a list.
  asks: z.array(askSchema).default([]),
  done: z.array(z.string()).default([]),
  entries: z.array(
    z.object({
      rule: ruleSchema,
      person: z.string(),
      seen: z.array(z.string()),
      since: z.number(),
      expires: z.number(),
    }),
  ),
});
const interval = 15 * 60000;
/** What was taken off the list, the newest first. */
const MOST_DONE = 400;
/** More than a room can be read back, so nothing is checked twice. */
const MOST_SEEN = 500;

/** What a check reads and does as the person who asked for it. */
export interface PlanWork {
  read: (roomId: string) => Promise<RoomMissedView>;
  run: (
    rule: Rule,
    ids: string[],
    source: RoomMissedView,
  ) => Promise<string | null>;
}
type Rooms = Pick<RoomsView, "rooms" | "waitsFor">;
const scope = ({ personId, userId }: Owner): string =>
  JSON.stringify([personId, userId]);
const eligible = (
  rooms: Room[],
  roomId: string,
  person?: string,
): Room | undefined =>
  rooms.find(
    (r) =>
      r.id === roomId &&
      r.access === "ready" &&
      r.kind !== "brain" &&
      r.people.some((p) => p.is === "brain") &&
      r.people.some((p) => p.is === "you" && (!person || p.id === person)),
  );
/** Whether a room cannot be told yet, rather than being gone for them. */
const isAwaited = ({ rooms, waitsFor }: Rooms, roomId: string): boolean =>
  waitsFor !== undefined ||
  ["starting", "keys-elsewhere"].includes(
    rooms.find(({ id }) => id === roomId)?.access ?? "",
  );
const isDue = (entry: Entry, now: number): boolean =>
  entry.expires <= now || (entry.rule.remaining > 0 && entry.rule.next <= now);

function visible(plan: Plan, rooms: Room[]): PlanView {
  const { profile, revision, asks, done } = plan;
  const rules = plan.entries
    .filter(({ rule, person }) => eligible(rooms, rule.roomId, person))
    .map(({ rule }) => rule);
  const view: PlanView = { profile, revision, rules, asks, done };
  if (plan.monitor) {
    const { id, last, failed, daily, weekly, expires, morning } = plan.monitor;
    view.monitoring = {
      id,
      last,
      failed,
      daily,
      weekly,
      expires,
      ready: morning?.at,
    };
  }
  return view;
}
/** One sealed private plan. Scheduler claims advance before generation; a stale result cannot recreate stopped work. */
export class RoomPlan {
  private readonly vault: RoomVault;
  private readonly source: Source | undefined;
  constructor(vault: RoomVault, source?: Source) {
    this.vault = vault;
    this.source = source;
  }
  private async snapshot(
    owner: Owner,
  ): Promise<{ key: string; token: string | null; plan: Plan }> {
    const key = this.vault.key("plan", scope(owner));
    const { data, token } = await this.vault.read(key, schema);
    return {
      key,
      token,
      plan: data ?? {
        revision: 0,
        profile: "",
        entries: [],
        asks: [],
        done: [],
      },
    };
  }
  async view(owner: Owner, rooms: Room[]): Promise<PlanView> {
    return visible((await this.snapshot(owner)).plan, rooms);
  }
  /** The plan as it is, with what waits for them now remembered in it. */
  private async read(owner: Owner, rooms: Room[]): Promise<PlanView> {
    const { key, token, plan } = await this.snapshot(owner);
    const asks = keptAsks(plan.asks, rooms);
    const isNews = JSON.stringify(asks) !== JSON.stringify(plan.asks);
    plan.asks = asks;
    // Nobody changed a setting, so the revision stays. A write that lost a
    // race is made up for by the next look.
    if (isNews) await this.vault.replace(key, token, plan);
    return visible(plan, rooms);
  }
  /** Each stands on its own, so none is refused for another made meanwhile. */
  private async finish(
    owner: Owner,
    rooms: Room[],
    action: Extract<PlanAction, { kind: "done" }>,
    triesLeft = 3,
  ): Promise<PlanView | null> {
    const { key, token, plan } = await this.snapshot(owner);
    const others = plan.done.filter((one) => one !== action.key);
    plan.done = (action.on ? [action.key, ...others] : others).slice(
      0,
      MOST_DONE,
    );
    if (await this.vault.replace(key, token, plan)) return visible(plan, rooms);
    return triesLeft > 1
      ? this.finish(owner, rooms, action, triesLeft - 1)
      : null;
  }
  async change(
    owner: Owner,
    rooms: Room[],
    action: PlanAction,
    now: number = Date.now(),
  ): Promise<PlanView | null> {
    if (action.kind === "read") return this.read(owner, rooms);
    if (action.kind === "done") return this.finish(owner, rooms, action);
    const { key, token, plan } = await this.snapshot(owner);
    if (action.kind === "report") {
      const m = plan.monitor;
      if (
        m?.id !== action.id ||
        m.expires <= now ||
        !("permissionLevel" in owner)
      )
        return null;
      const rows = await this.source?.(owner, m.project);
      // Stopped meanwhile: it is gone. Anything else may have changed freely.
      const { plan: latest } = await this.snapshot(owner);
      if (!rows || latest.monitor?.id !== m.id) return null;
      return {
        ...visible(plan, rooms),
        report: visibleReport(m, rows, owner.userId, now),
      };
    }
    if (action.revision !== plan.revision) return null;
    if (action.kind === "unmonitor") {
      if (plan.monitor?.id !== action.id) return null;
      delete plan.monitor;
    }
    if (action.kind === "monitor") {
      if (
        plan.monitor ||
        !("permissionLevel" in owner) ||
        action.first <= now ||
        action.first > now + 86400000 ||
        action.weekly < action.first ||
        action.weekly > now + 7 * 86400000
      )
        return null;
      const rows = await this.source?.(owner, action.project);
      if (!rows) return null;
      plan.monitor = checkProject(
        {
          id: crypto.randomUUID(),
          project: action.project,
          expires: now + 28 * 86400000,
          next: now,
          daily: action.first,
          weekly: action.weekly,
          last: 0,
          failed: false,
          current: [],
        },
        rows,
        owner.userId,
        now,
      );
    }
    if (action.kind === "profile") plan.profile = action.text;
    if (action.kind === "stop")
      plan.entries = plan.entries.filter((e) => e.rule.id !== action.id);
    if (action.kind === "watch" || action.kind === "schedule") {
      const schedule = action.kind === "schedule" ? action : undefined;
      if (
        schedule &&
        (schedule.first <= now || schedule.first > now + 7 * 86400000)
      )
        return null;
      const days = schedule?.cadence === "weekly" ? 28 : 7;
      const room = eligible(rooms, action.roomId);
      const person = room?.people.find((p) => p.is === "you")?.id;
      plan.entries = plan.entries.filter((e) => e.expires > now);
      if (
        !room ||
        !person ||
        plan.entries.length >= 4 ||
        plan.entries.some(
          (e) => e.rule.roomId === room.id && e.rule.topic === action.topic,
        )
      )
        return null;
      plan.entries.push({
        person,
        since: now,
        expires: schedule ? schedule.first + days * 86400000 : now + 86400000,
        seen: room.recent?.map((m) => m.id) ?? [],
        rule: {
          id: crypto.randomUUID(),
          roomId: room.id,
          topic: action.topic,
          next: schedule?.first ?? now + interval,
          cadence: schedule?.cadence,
          remaining: schedule ? (days === 28 ? 4 : 7) : 96,
          status: "scheduled",
        },
      });
    }
    plan.revision++;
    return (await this.vault.replace(key, token, plan))
      ? visible(plan, rooms)
      : null;
  }
  async monitor(owner: AuthPrincipal, now: number): Promise<void> {
    const { plan, key, token } = await this.snapshot(owner);
    const state = plan.monitor;
    if (!state || !this.source) return;
    if (state.expires <= now) {
      delete plan.monitor;
      plan.revision++;
    } else if (state.next <= now) {
      try {
        const rows = await this.source(owner, state.project);
        if (rows) plan.monitor = checkProject(state, rows, owner.userId, now);
        else {
          delete plan.monitor;
          plan.revision++;
        }
      } catch {
        // Never publish partial reads or retry missed editions.
        state.failed = true;
        state.next = now + interval;
      }
    } else return;
    await this.vault.replace(key, token, plan);
  }
  /** Every check that is due, each on its own: one that fails holds up none. */
  async tick(
    owner: Owner,
    view: Rooms,
    now: number,
    work: PlanWork,
  ): Promise<void> {
    const { plan } = await this.snapshot(owner);
    for (const entry of plan.entries)
      if (isDue(entry, now)) await this.check(owner, view, now, work, entry);
  }
  private async check(
    owner: Owner,
    view: Rooms,
    now: number,
    { read, run }: PlanWork,
    due: Entry,
  ): Promise<void> {
    const { roomId } = due.rule;
    const isOver = now >= due.expires;
    // Its room is still starting: it stays due, and is looked at again.
    if (!isOver && isAwaited(view, roomId)) return;
    const isOpen = !isOver && eligible(view.rooms, roomId, due.person);
    const source = isOpen ? await read(roomId).catch(() => null) : null;
    if (isOpen && !source) return;
    // Another host may have gone ahead while the room was read.
    const { key, token, plan } = await this.snapshot(owner);
    const entry = plan.entries.find(
      ({ rule }) => rule.id === due.rule.id && rule.next === due.rule.next,
    );
    if (!entry) return;
    if (!source) {
      plan.entries = plan.entries.filter((e) => e !== entry);
      plan.revision++;
      await this.vault.replace(key, token, plan);
      return;
    }
    const { rule } = entry;
    const said = source.said.filter(
      (message) =>
        !message.own &&
        message.id !== undefined &&
        message.sentAt >= entry.since &&
        !entry.seen.includes(message.id),
    );
    const checked = fitting(said);
    const ids = checked.flatMap(({ id }) => id ?? []);
    const period = rule.cadence === "weekly" ? 7 * 86400000 : 86400000;
    if (rule.cadence) {
      const elapsed = Math.floor((now - rule.next) / period) + 1;
      rule.next += elapsed * period;
      rule.remaining = Math.max(0, rule.remaining - elapsed);
    } else {
      const since = Math.max(entry.since, rule.next - interval);
      rule.skipped =
        checked.length < said.length ||
        (!source.isAll && (source.reaches ?? 0) > since) ||
        undefined;
      entry.seen = [...new Set([...ids, ...entry.seen])].slice(0, MOST_SEEN);
      rule.next = now + interval;
      rule.remaining--;
    }
    // Only the current slot can run. Do not send stale analysis hours after its scheduled time.
    const active = rule.cadence
      ? now - (rule.next - period) < interval
      : ids.length > 0;
    rule.status = active ? "checking" : "quiet";
    const claim = await this.vault.replace(key, token, plan);
    if (!claim || !active) return;
    try {
      const match = await run(rule, ids, source);
      if (rule.cadence) {
        rule.status =
          match === "started"
            ? "started"
            : match === "busy"
              ? "busy"
              : "failed";
      } else if (match && ids.includes(match)) {
        rule.match = match;
        rule.status = "matched";
      } else rule.status = "quiet";
    } catch {
      // Preserve a visible failure, not provider details or private text. A claimed interval must never be replayed.
      rule.status = "failed";
    }
    if (await this.vault.replace(key, claim, plan)) return;
    // A concurrent preference change may coexist with a completed check, never a cancelled or superseded generation.
    const latest = await this.snapshot(owner);
    const slot = latest.plan.entries.find(
      (e) =>
        e.rule.id === rule.id &&
        e.rule.next === rule.next &&
        e.rule.status === "checking",
    );
    if (slot) {
      slot.rule = rule;
      await this.vault.replace(key, latest.token, latest.plan);
    }
  }
  async assignments(owner: Owner, rooms: Room[]): Promise<string[]> {
    const keys = await this.vault.keys("assignment:");
    return rooms
      .filter(
        (room) =>
          eligible([room], room.id) &&
          keys.has(
            this.vault.key(
              "assignment",
              JSON.stringify([owner.personId, owner.userId, room.id]),
            ),
          ),
      )
      .map((room) => room.id);
  }
  start(
    runtime: ServiceRuntime,
    context: StudioContext,
    assignments: RoomAssignments,
    /** Tell someone that a scheduled analysis is ready for them. */
    tell: (userId: string) => Promise<void>,
  ): () => void {
    const stop = new AbortController();
    const unavailable = (): void =>
      runtime.logger.warn("Private room checks unavailable");
    const look = async (owner: AuthPrincipal): Promise<void> => {
      const { plan } = await this.snapshot(owner);
      const now = Date.now();
      if (plan.monitor) await this.monitor(owner, now);
      if (!plan.entries.some((entry) => isDue(entry, now))) return;
      const { userId, personId } = owner;
      const view = await context.messaging.request(roomsListContract, {
        userId,
      });
      if (view.status !== "answered") return;
      await this.tick(owner, view.data, now, {
        read: async (roomId) => {
          const source = await context.messaging.request(roomMissedContract, {
            userId,
            roomId,
          });
          if (source.status !== "answered" || !source.data.hasBrain)
            throw new Error("Room unavailable");
          return source.data;
        },
        run: async (rule, ids, source) => {
          stop.signal.throwIfAborted();
          if (!rule.cadence)
            return (
              await relatedMessage(
                context,
                source,
                { topic: rule.topic, ids },
                AbortSignal.any([stop.signal, AbortSignal.timeout(60000)]),
              )
            ).id;
          const result = await assignments.request(
            JSON.stringify([personId, userId, rule.roomId]),
            {
              action: "start",
              id: crypto.randomUUID(),
              instruction: rule.topic,
            },
            source,
            roomAnalyst(context),
            { finished: () => void tell(userId).catch(unavailable) },
          );
          return result.state === "working" ? "started" : result.state;
        },
      });
    };
    let busy = false;
    const poll = async (): Promise<void> => {
      if (busy || stop.signal.aborted) return;
      busy = true;
      try {
        const keys = await this.vault.keys("plan:");
        if (!keys.size) return;
        for (const owner of (await runtime.auth()?.listUsers()) ?? []) {
          stop.signal.throwIfAborted();
          if (
            owner.status !== "active" ||
            owner.permissionLevel === "public" ||
            !keys.has(this.vault.key("plan", scope(owner)))
          )
            continue;
          // One person's plan that cannot be read holds up nobody else's.
          await look(owner).catch(unavailable);
        }
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(
      () => void poll().catch(unavailable),
      60000,
    ).unref();
    return (): void => {
      stop.abort();
      clearInterval(timer);
    };
  }
}
