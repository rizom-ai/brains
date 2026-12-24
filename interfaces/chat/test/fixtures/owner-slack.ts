import {
  OwnerSlackAdapter,
  privateChatLogger,
} from "../../src/owner-slack-adapter";
import { slackAdapterConfigSchema } from "../../src/config";

// A real SDK event dispatch without a socket or any Web API calls.
const routed: string[] = [];
let acknowledgements = 0;
class LocalSlack extends OwnerSlackAdapter {
  protected override processEventPayload(
    payload: Parameters<OwnerSlackAdapter["processEventPayload"]>[0],
  ): void {
    routed.push(String(payload.event_id));
  }
  async receive(
    team_id: string,
    api_app_id: string,
    channel: string,
  ): Promise<void> {
    const event_id = `${team_id}:${api_app_id}:${channel}`;
    await this.routeSocketEvent(
      { team_id, api_app_id, event_id, event: { type: "message", channel } },
      "events_api",
      async () => {
        acknowledgements++;
      },
    );
  }
}
const adapter: LocalSlack = new LocalSlack(
  {
    teamId: "T1",
    appId: "A1",
    botUserId: "U1",
    adapter: slackAdapterConfigSchema.parse({
      mode: "socket",
      appToken: "xapp-fixture",
      botToken: "xoxb-fixture",
      allowedChannels: ["C1"],
      allowDMs: false,
    }),
  },
  privateChatLogger((message) => {
    throw new Error(message);
  }),
  () => Promise.resolve(false),
);
await adapter.receive("T2", "A1", "C1");
await adapter.receive("T1", "A2", "C1");
await adapter.receive("T1", "A1", "C2");
await adapter.receive("T1", "A1", "D1");
await adapter.receive("T1", "A1", "C1");
console.log(JSON.stringify({ routed, acknowledgements }));
