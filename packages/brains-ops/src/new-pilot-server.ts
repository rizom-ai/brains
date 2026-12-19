import { originFirewallRules } from "@brains/deploy-support";
import { z } from "@brains/utils/zod";

const id = z.number().int().positive();
const resource = z.object({
  id,
  name: z.string(),
  created: z.iso.datetime(),
  labels: z.record(z.string(), z.string()),
});
const server = resource.extend({
  status: z.string(),
  locked: z.boolean(),
  location: z.object({ name: z.string() }),
  server_type: z.object({ name: z.string() }),
  image: z.object({
    name: z.literal("ubuntu-22.04"),
    type: z.literal("system"),
  }),
  public_net: z.object({
    ipv4: z.object({ ip: z.ipv4(), id }),
    firewalls: z.array(z.object({ id, status: z.string() })),
  }),
  volumes: z.tuple([]),
  private_net: z.tuple([]),
});
const action = z.object({
  id,
  command: z.string(),
  status: z.enum(["running", "success", "error"]),
  resources: z.array(z.object({ type: z.string(), id })),
});
const page = z.object({ pagination: z.object({ next_page: z.null() }) });
const firewall = resource.extend({
  applied_to: z.array(
    z.object({ type: z.literal("server"), server: z.object({ id }) }),
  ),
  rules: z.array(
    z.object({
      direction: z.literal("in"),
      protocol: z.string(),
      port: z.string().nullish(),
      source_ips: z.array(z.string()),
    }),
  ),
});
type Rule = z.input<typeof firewall>["rules"][number];
function rulesKey(rules: Rule[]): string {
  return JSON.stringify(
    rules
      .map((r) =>
        JSON.stringify([r.protocol, r.port ?? null, [...r.source_ips].sort()]),
      )
      .sort(),
  );
}

export interface NewServerOptions {
  token: string;
  instance: string;
  runId: string;
  runner: string;
  keyName: string;
  clientKey: string;
  serverType: string;
  location: string;
  current: () => Promise<void>;
  prove: (ip: string, remaining: () => number) => Promise<string>;
}

/** No adoption, resume, deletion, cloud-init data or DNS. A lost create response
 * leaves a uniquely labelled resource for operator inspection, not a retry. */
export async function newPilotServer(options: NewServerOptions): Promise<{
  serverId: number;
  key: string;
  receipt: {
    runId: string;
    created: string;
    creationAction: number;
    firewallId: number;
    proved: string;
  };
}> {
  const { instance, token, runId, location, serverType } = options;
  const labels = { brain: instance, provision: runId };
  const selector = `?label_selector=${encodeURIComponent(`brain=${instance}`)}`;
  const origin = `${instance}-origin`;
  let deadline = Date.now() + 120_000;
  function remaining(): number {
    const ms = deadline - Date.now();
    if (ms <= 0) throw new Error("Provisioning window expired");
    return ms;
  }
  async function api<T>(
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
  ): Promise<T> {
    const res = await fetch(`https://api.hetzner.cloud/v1/${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(Math.min(10_000, remaining())),
      ...(body === undefined
        ? {}
        : { method: "POST", body: JSON.stringify(body) }),
    });
    if (!res.ok) throw new Error(`Provisioning request failed (${res.status})`);
    const result = schema.safeParse(await res.json().catch(() => undefined));
    if (!result.success)
      throw new Error("Unexpected or ambiguous provisioning response");
    return result.data;
  }
  function owned(item: z.infer<typeof resource>, name: string): boolean {
    return (
      item.name === name &&
      item.labels["brain"] === instance &&
      item.labels["provision"] === runId
    );
  }
  const empty = z.object({ servers: z.tuple([]), meta: page });
  await api(`servers${selector}`, empty);
  await api(`servers?name=${instance}`, empty);
  await api(
    `firewalls${selector}`,
    z.object({ firewalls: z.tuple([]), meta: page }),
  );
  const {
    ssh_keys: [client],
  } = await api(
    `ssh_keys?name=${encodeURIComponent(options.keyName)}`,
    z.object({
      ssh_keys: z.tuple([
        z.object({ id, name: z.string(), public_key: z.string() }),
      ]),
      meta: page,
    }),
  );
  if (
    client.name !== options.keyName ||
    client.public_key.trim().split(/\s+/).slice(0, 2).join(" ") !==
      options.clientKey
  )
    throw new Error("Deployment client key differs from the provider key");
  const normal = await originFirewallRules((url) =>
    fetch(url, { redirect: "error", signal: AbortSignal.timeout(10_000) }),
  );
  const restricted: Rule[] = [
    {
      direction: "in",
      protocol: "tcp",
      port: "22",
      source_ips: [`${options.runner}/32`],
    },
  ];
  await options.current();
  const { firewall: createdFirewall } = await api(
    "firewalls",
    z.object({ firewall }),
    { name: origin, labels, rules: restricted },
  );
  const firewallId = createdFirewall.id;
  console.log(`Provisioning run ${runId}: firewall ${firewallId}`);
  function checkFirewall(
    value: z.infer<typeof firewall>,
    serverId: number | undefined,
    rules: Rule[],
  ): void {
    if (
      !owned(value, origin) ||
      value.id !== firewallId ||
      value.created !== createdFirewall.created ||
      value.applied_to.length !== (serverId ? 1 : 0) ||
      value.applied_to[0]?.server.id !== serverId ||
      rulesKey(value.rules) !== rulesKey(rules)
    )
      throw new Error("Unexpected provisioning firewall, rules or attachment");
  }
  async function inspectFirewall(
    serverId: number | undefined,
    rules: Rule[],
  ): Promise<void> {
    const {
      firewalls: [found],
    } = await api(
      `firewalls${selector}`,
      z.object({ firewalls: z.tuple([firewall]), meta: page }),
    );
    checkFirewall(found, serverId, rules);
  }
  checkFirewall(createdFirewall, undefined, restricted);
  await inspectFirewall(undefined, restricted);
  await options.current();
  await api(`servers${selector}`, empty);
  const start = Date.now();
  const { server: created, action: creation } = await api(
    "servers",
    z.object({ server, action }),
    {
      name: instance,
      labels,
      server_type: serverType,
      location,
      image: "ubuntu-22.04",
      ssh_keys: [client.id],
      firewalls: [{ firewall: firewallId }],
      start_after_create: false,
    },
  );
  const serverId = created.id;
  console.log(
    `Provisioning run ${runId}: server ${serverId}, created ${created.created}, action ${creation.id}`,
  );
  const timestamp = Date.parse(created.created);
  deadline = Math.min(start, timestamp) + 300_000;
  if (
    !owned(created, instance) ||
    timestamp < start - 10_000 ||
    timestamp > Date.now() + 10_000
  )
    throw new Error("Not a fresh creation receipt for this run");
  async function completed(
    initial: z.infer<typeof action>,
    command: string,
    type: "server" | "firewall",
    target: number,
  ): Promise<void> {
    const settle = async (step: z.infer<typeof action>): Promise<void> => {
      remaining();
      if (
        step.command !== command ||
        step.id !== initial.id ||
        step.status === "error" ||
        !step.resources.some((r) => r.type === type && r.id === target)
      )
        throw new Error("Unexpected or failed provisioning action");
      if (step.status === "success") return;
      await Bun.sleep(2000);
      return settle(
        (await api(`${type}s/actions/${initial.id}`, z.object({ action })))
          .action,
      );
    };
    return settle(initial);
  }
  await completed(creation, "create_server", "server", serverId);
  async function inspect(
    status: "off" | "running",
    rules: Rule[],
  ): Promise<void> {
    const {
      servers: [s],
    } = await api(
      `servers${selector}`,
      z.object({ servers: z.tuple([server]), meta: page }),
    );
    const [applied] = s.public_net.firewalls;
    if (
      !owned(s, instance) ||
      s.id !== serverId ||
      s.created !== created.created ||
      s.status !== status ||
      s.locked ||
      s.location.name !== location ||
      s.server_type.name !== serverType ||
      s.public_net.ipv4.id !== created.public_net.ipv4.id ||
      s.public_net.ipv4.ip !== created.public_net.ipv4.ip ||
      s.public_net.firewalls.length !== 1 ||
      applied?.id !== firewallId ||
      applied.status !== "applied"
    )
      throw new Error(
        "Server assignment or firewall differs from creation receipt",
      );
    await inspectFirewall(serverId, rules);
  }
  await inspect("off", restricted);
  const power = await api(
    `servers/${serverId}/actions/poweron`,
    z.object({ action }),
    {},
  );
  await completed(power.action, "start_server", "server", serverId);
  await inspect("running", restricted);
  const key = await options.prove(created.public_net.ipv4.ip, remaining);
  remaining();
  const proved = new Date().toISOString();
  await options.current();
  await inspect("running", restricted);
  // Future jobs use different runners. Restore only the normal origin rules on
  // this exact firewall, never a label-selected existing resource.
  const change = await api(
    `firewalls/${firewallId}/actions/set_rules`,
    z.object({ actions: z.array(action).min(1) }),
    { rules: normal },
  );
  for (const step of change.actions) {
    if (step.resources.some((r) => r.type === "server" && r.id !== serverId))
      throw new Error("Unexpected firewall target");
    await completed(
      step,
      step.command === "apply_firewall"
        ? "apply_firewall"
        : "set_firewall_rules",
      "firewall",
      firewallId,
    );
  }
  await inspect("running", normal);
  remaining();
  return {
    serverId,
    key,
    receipt: {
      runId,
      created: created.created,
      creationAction: creation.id,
      firewallId,
      proved,
    },
  };
}
