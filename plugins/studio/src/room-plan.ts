import { sha256Hex } from "@brains/utils/hash";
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
  ruleMachine,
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
import {
  proposal,
  destination,
  linkedReplies,
  preparedRequest,
  steppedRequest,
  type ChatRequestWrite,
  type Proposal,
  type RequestAction,
} from "./chat-request";
import { chatRequestMachine, chatRequestState } from "./chat-request-machine";
type Owner = Pick<AuthPrincipal, "userId" | "personId"> | AuthPrincipal;
import { evidenceKey, followSchema } from "./room-plan-contract";
const tracked = z.object({
  refs: followSchema,
  versions: z.string().array(),
  changed: z.number().optional(),
  requirements: z.number().array().optional(),
  members: z.string(),
});
function members(rows: Fact[]): string {
  return sha256Hex(
    JSON.stringify(
      rows.map((r) => JSON.stringify([r.entityType, r.id])).sort(),
    ),
  );
}
function versions(refs: z.infer<typeof followSchema>, rows: Fact[]): string[] {
  return refs.sources.map(
    (ref) =>
      rows.find((row) => row.entityType === ref.entityType && row.id === ref.id)
        ?.updated ?? "",
  );
}
type Source = (
  owner: AuthPrincipal,
  id: string,
  evidence?: boolean,
) => Promise<Fact[] | null>;
interface Entry {
  rule: Rule;
  seen: string[];
  person: string;
  since: number;
  expires: number;
}
interface Plan {
  follow?: z.infer<typeof tracked> | undefined;
  requests?: Proposal[] | undefined;
  monitor?: Monitor | undefined;
  revision: number;
  profile: string;
  entries: Entry[];
  asks: RoomAsk[];
  done: string[];
}
const schema: z.ZodType<Plan> = z.object({
  monitor: monitorSchema.optional(),
  follow: tracked.optional(),
  requests: proposal.array().max(20).optional(),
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
  const replies = linkedReplies(plan.requests ?? [], rooms, Date.now());
  if (replies.length) view.replies = replies;
  if (plan.monitor) {
    const { id, last, failed, daily, weekly, expires, morning } = plan.monitor;
    view.monitoring = {
      id,
      last,
      failed,
      daily,
      weekly,
      expires,
      ready: plan.follow ? undefined : morning?.at,
      ...(plan.follow && {
        session: plan.follow.refs.session,
        changed: plan.follow.changed,
        requirements: plan.follow.requirements?.flatMap(
          (n) => plan.follow?.refs.requirements?.[n - 1] ?? [],
        ),
      }),
    };
  }
  return view;
}
import { reviewStyle, type ReviewStyle } from "./review-style";
/** One sealed private plan. Scheduler claims advance before generation; a stale result cannot recreate stopped work. */
export class RoomPlan {
  async style(
    owner: Owner,
    session: string,
    save?: ReviewStyle,
  ): Promise<ReviewStyle | null> {
    if (!(await this.privateChat?.(owner, session))) return null;
    const key = this.vault.key("review-style", scope(owner));
    const { data, token } = await this.vault.read(key, reviewStyle);
    const current = data ?? { revision: 0, choices: [] };
    if (!save) return current;
    if (current.revision !== save.revision) return null;
    const next = reviewStyle.parse({ ...save, revision: save.revision + 1 });
    return (await this.vault.replace(key, token, next)) ? next : null;
  }
  private readonly vault: RoomVault;
  private readonly source: Source | undefined;
  private readonly privateChat:
    ((owner: Owner, session: string) => Promise<boolean>) | undefined;
  constructor(
    vault: RoomVault,
    source?: Source,
    privateChat?: (owner: Owner, session: string) => Promise<boolean>,
  ) {
    this.privateChat = privateChat;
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
  /** Null when nothing was sent; "unconfirmed" when it may have been. */
  async request(
    owner: Owner,
    rooms: Room[],
    action: RequestAction,
    deliver?: (p: Proposal) => Promise<string | undefined>,
  ): Promise<PlanView | "unconfirmed" | null> {
    if (!(await this.privateChat?.(owner, action.session))) return null;
    const { plan, key, token } = await this.snapshot(owner);
    const now = Date.now();
    const requests = (plan.requests = (plan.requests ?? []).filter(
      (p) => chatRequestState(p, now) !== "expired",
    ));
    if (action.kind === "prepare") {
      const audience = destination(rooms, action.roomId, action.recipient);
      if (!audience || requests.length >= 20) return null;
      const { kind: _kind, ...details } = action;
      const pending = preparedRequest({ ...details, audience }, now);
      requests.push(pending);
      return (await this.vault.replace(key, token, plan))
        ? { ...visible(plan, rooms), proposal: pending }
        : null;
    }
    const pending = requests.find(
      (p) => p.id === action.id && p.session === action.session,
    );
    if (!pending) return null;
    const step = action.kind === "send" ? "claim" : "cancel";
    // It left already: whether it arrived is told by the conversation.
    if (!chatRequestMachine.can(chatRequestState(pending, now), step))
      return "unconfirmed";
    if (action.kind === "cancel") {
      plan.requests = requests.filter((p) => p !== pending);
      return (await this.vault.replace(key, token, plan))
        ? visible(plan, rooms)
        : null;
    }
    if (
      !deliver ||
      pending.audience !== destination(rooms, pending.roomId, pending.recipient)
    )
      return null;
    // Consume before transport: even an interrupted reply must not permit a second send.
    // Where another yes came first, the answer is that it left already.
    if (!(await this.writeRequest(owner, pending.id, { step: "claim" })))
      return this.request(owner, rooms, action);
    const messageId = await deliver(pending);
    if (!messageId) {
      await this.writeRequest(owner, pending.id, { step: "doubt" });
      return "unconfirmed";
    }
    const sent = await this.writeRequest(owner, pending.id, {
      step: "arrive",
      messageId,
    });
    // It was sent, even if a reply can no longer be linked to it.
    return {
      ...visible(sent?.plan ?? plan, rooms),
      proposal: sent?.request ?? { ...pending, text: "", messageId },
    };
  }
  /**
   * Store a step of one message, over whatever else changed in the plan
   * meanwhile; undefined when it may not take it, or every try lost a race.
   */
  private async writeRequest(
    owner: Owner,
    id: string,
    write: ChatRequestWrite,
    tries = 3,
  ): Promise<{ plan: Plan; request: Proposal } | undefined> {
    const { key, token, plan } = await this.snapshot(owner);
    const current = plan.requests?.find((p) => p.id === id);
    const request = current && steppedRequest(current, write, Date.now());
    if (!request) return undefined;
    plan.requests = plan.requests?.map((p) => (p === current ? request : p));
    if (await this.vault.replace(key, token, plan)) return { plan, request };
    return tries > 1
      ? this.writeRequest(owner, id, write, tries - 1)
      : undefined;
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
        plan.follow ||
        m?.id !== action.id ||
        m.expires <= now ||
        !("permissionLevel" in owner)
      )
        return null;
      const rows = await this.source?.(owner, m.project, !!plan.follow);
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
      delete plan.follow;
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
      if (
        action.follow &&
        !(await this.privateChat?.(owner, action.follow.session))
      )
        return null;
      const rows = await this.source?.(owner, action.project, !!action.follow);
      if (!rows) return null;
      if (action.follow) {
        const initial = versions(action.follow, rows);
        if (
          initial.includes("") ||
          action.follow.sources.some(
            (ref, i) => ref.updated !== undefined && ref.updated !== initial[i],
          )
        )
          return null;
        plan.follow = {
          refs: action.follow,
          versions: initial,
          members: members(rows),
        };
      }
      const initialMonitor = {
        id: crypto.randomUUID(),
        project: action.project,
        expires: now + 28 * 86400000,
        next: now,
        daily: action.first,
        weekly: action.weekly,
        last: 0,
        failed: false,
        current: [],
      };
      plan.monitor = action.follow
        ? {
            ...initialMonitor,
            last: now,
            next: Math.min(action.first, now + 900000),
          }
        : checkProject(initialMonitor, rows, owner.userId, now);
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
      delete plan.follow;
      plan.revision++;
    } else if (state.next <= now) {
      try {
        const rows =
          plan.follow &&
          !(await this.privateChat?.(owner, plan.follow.refs.session))
            ? null
            : await this.source(owner, state.project, !!plan.follow);
        if (rows) {
          plan.monitor = plan.follow
            ? {
                ...state,
                failed: false,
                last: now,
                next: now + 900000,
                current: [],
                morning: undefined,
                week: undefined,
              }
            : checkProject(state, rows, owner.userId, now);
          if (plan.follow) {
            const watch = plan.follow;
            const next = versions(watch.refs, rows);
            const membership = members(rows);
            if (
              membership !== watch.members ||
              next.some((v, i) => v !== watch.versions[i])
            ) {
              // An earlier change they have not looked at yet still counts.
              const open =
                watch.changed !== undefined &&
                !plan.done.includes(evidenceKey(state.id, watch.changed))
                  ? (watch.requirements ?? [])
                  : [];
              const affected = watch.refs.sources.flatMap((ref, i) =>
                next[i] !== watch.versions[i] ? (ref.requirements ?? []) : [],
              );
              watch.requirements = [...new Set([...open, ...affected])].sort(
                (a, b) => a - b,
              );
              watch.members = membership;
              plan.follow.changed = now;
              plan.follow.versions = next;
            }
          }
        } else {
          delete plan.monitor;
          delete plan.follow;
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
    rule.status = ruleMachine.take(rule.status, active ? "claim" : "skip");
    const claim = await this.vault.replace(key, token, plan);
    if (!claim || !active) return;
    let step: Parameters<typeof ruleMachine.take>[1];
    try {
      const match = await run(rule, ids, source);
      if (rule.cadence)
        step =
          match === "started" ? "start" : match === "busy" ? "defer" : "fail";
      else if (match && ids.includes(match)) {
        rule.match = match;
        step = "match";
      } else step = "rest";
    } catch {
      // Preserve a visible failure, not provider details or private text. A claimed interval must never be replayed.
      step = "fail";
    }
    rule.status = ruleMachine.take(rule.status, step);
    if (await this.vault.replace(key, claim, plan)) return;
    // A concurrent preference change may coexist with a completed check, never a cancelled or superseded generation.
    const latest = await this.snapshot(owner);
    const slot = latest.plan.entries.find(
      (e) =>
        e.rule.id === rule.id &&
        e.rule.next === rule.next &&
        ruleMachine.can(e.rule.status, step),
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
