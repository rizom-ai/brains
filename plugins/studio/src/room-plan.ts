import { z } from "@brains/utils/zod";
import {
  roomMissedContract,
  roomsListContract,
  type AuthPrincipal,
  type Room,
} from "@brains/contracts";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import type { StudioContext } from "./studio-context";
import type { RoomVault } from "./room-vault";
import { roomAnalyst, type RoomAssignments } from "./room-assignments";
import { relatedMessage } from "./room-missed";
import {
  ruleSchema,
  type PlanView,
  type Rule,
  type PlanAction,
} from "./room-plan-contract";

type Owner = Pick<AuthPrincipal, "userId" | "personId">;
interface Entry {
  rule: Rule;
  seen: string[];
  person: string;
  since: number;
  expires: number;
}
interface Plan {
  revision: number;
  profile: string;
  through: number;
  entries: Entry[];
}
const schema: z.ZodType<Plan> = z.object({
  revision: z.number(),
  profile: z.string(),
  through: z.number(),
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
function visible(plan: Plan, rooms: Room[]): PlanView {
  const { profile, through, revision } = plan;
  const rules = plan.entries.flatMap(({ rule, person }) => {
    const room = eligible(rooms, rule.roomId, person);
    if (!room) return [];
    return [
      {
        ...rule,
        match: room.recent?.some((m) => m.id === rule.match)
          ? rule.match
          : undefined,
      },
    ];
  });
  return { profile, through, revision, rules, observed: Date.now() };
}
/** One sealed private plan. Scheduler claims advance before generation; a stale result cannot recreate stopped work. */
export class RoomPlan {
  private readonly vault: RoomVault;
  constructor(vault: RoomVault) {
    this.vault = vault;
  }
  private async snapshot(
    owner: Owner,
  ): Promise<{ key: string; token: string | null; plan: Plan }> {
    const key = this.vault.key("plan", scope(owner));
    const { data, token } = await this.vault.read(key, schema);
    return {
      key,
      token,
      plan: data ?? { revision: 0, profile: "", through: 0, entries: [] },
    };
  }
  async view(owner: Owner, rooms: Room[]): Promise<PlanView> {
    return visible((await this.snapshot(owner)).plan, rooms);
  }
  async change(
    owner: Owner,
    rooms: Room[],
    action: PlanAction,
    now: number = Date.now(),
  ): Promise<PlanView | null> {
    const { key, token, plan } = await this.snapshot(owner);
    if (action.kind === "read") return visible(plan, rooms);
    if (action.revision !== plan.revision) return null;
    if (action.kind === "profile") plan.profile = action.text;
    if (action.kind === "visit")
      plan.through = Math.max(plan.through, Math.min(now, action.through));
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
  async tick(
    owner: Owner,
    rooms: Room[],
    now: number,
    run: (ids: string[], rule: Rule) => Promise<string | null>,
  ): Promise<void> {
    const { key, token, plan } = await this.snapshot(owner);
    const entry = plan.entries.find(
      (e) => e.expires <= now || (e.rule.remaining && e.rule.next <= now),
    );
    if (!entry) return;
    const { rule } = entry;
    const room = eligible(rooms, rule.roomId, entry.person);
    if (!room || now >= entry.expires) {
      plan.entries = plan.entries.filter((e) => e !== entry);
      plan.revision++;
      await this.vault.replace(key, token, plan);
      return;
    }
    const ids = (room.recent ?? [])
      .filter((m) => m.sentAt >= entry.since && !entry.seen.includes(m.id))
      .map((m) => m.id);
    entry.seen = Array.from(new Set([...ids, ...entry.seen])).slice(0, 100);
    const period = rule.cadence === "weekly" ? 7 * 86400000 : 86400000;
    if (rule.cadence) {
      const elapsed = Math.floor((now - rule.next) / period) + 1;
      rule.next += elapsed * period;
      rule.remaining = Math.max(0, rule.remaining - elapsed);
    } else {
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
      const match = await run(ids, rule);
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
  ): () => void {
    const stop = new AbortController();
    let busy = false;
    const poll = async (): Promise<void> => {
      if (busy || stop.signal.aborted) return;
      busy = true;
      try {
        const keys = await this.vault.keys("plan:");
        if (!keys.size) return;
        const people = await runtime.auth()?.listUsers();
        for (const owner of people ?? []) {
          stop.signal.throwIfAborted();
          if (
            owner.status !== "active" ||
            owner.permissionLevel === "public" ||
            !keys.has(this.vault.key("plan", scope(owner)))
          )
            continue;
          const { plan } = await this.snapshot(owner);
          const now = Date.now();
          if (
            !plan.entries.some(
              (e) =>
                e.expires <= now || (e.rule.remaining && e.rule.next <= now),
            )
          )
            continue;
          const { userId } = owner;
          const view = await context.messaging.request(roomsListContract, {
            userId,
          });
          if (view.status !== "answered") continue;
          await this.tick(owner, view.data.rooms, now, async (ids, rule) => {
            const source = await context.messaging.request(roomMissedContract, {
              userId,
              roomId: rule.roomId,
            });
            if (source.status !== "answered" || !source.data.hasBrain)
              throw new Error("Room unavailable");
            stop.signal.throwIfAborted();
            if (rule.cadence) {
              const result = await assignments.request(
                JSON.stringify([owner.personId, userId, rule.roomId]),
                {
                  action: "start",
                  id: crypto.randomUUID(),
                  instruction: rule.topic,
                },
                source.data,
                roomAnalyst(context),
              );
              return result.state === "working" ? "started" : result.state;
            }
            return (
              await relatedMessage(
                context,
                source.data,
                { topic: rule.topic, ids },
                AbortSignal.any([stop.signal, AbortSignal.timeout(60000)]),
              )
            ).id;
          });
        }
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(
      () =>
        void poll().catch(() =>
          runtime.logger.warn("Private room checks unavailable"),
        ),
      60000,
    ).unref();
    return (): void => {
      stop.abort();
      clearInterval(timer);
    };
  }
}
