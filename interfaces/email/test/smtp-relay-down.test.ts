import { createServer, type Server } from "node:net";
import { afterEach, expect, it, spyOn } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import type { ChannelDeliveryInput } from "@brains/plugins";
import { createEmailPlugin } from "./email-plugin";
import { createSmtpTransport } from "../src/smtp";

const servers: Server[] = [];
const closeAll = (): Promise<unknown> =>
  Promise.all(
    servers
      .splice(0)
      .map((server) => new Promise((done) => server.close(done))),
  );
afterEach(closeAll);

/** A relay on this machine: it takes every message, or hangs up after one. */
async function relay(
  port: number,
  acknowledges = true,
): Promise<{ port: number; took: string[] }> {
  const took: string[] = [];
  const server = createServer((socket) => {
    let data: string | undefined;
    socket.on("error", () => undefined);
    socket.write("220 relay\r\n");
    socket.on("data", (chunk) => {
      const text = String(chunk);
      if (data !== undefined) {
        data += text;
        if (!data.endsWith("\r\n.\r\n")) return;
        took.push(data);
        data = undefined;
        if (acknowledges) socket.write("250 taken\r\n");
        else socket.destroy();
      } else if (/^EHLO/i.test(text))
        socket.write("250-relay\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH/i.test(text)) socket.write("235 welcome\r\n");
      else if (/^DATA/i.test(text)) {
        data = "";
        socket.write("354 go on\r\n");
      } else if (/^QUIT/i.test(text)) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    });
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
  const address = server.address();
  return {
    port: typeof address === "object" && address ? address.port : 0,
    took,
  };
}

const message: ChannelDeliveryInput = {
  recipient: "bea@example.com",
  subject: "You are invited",
  text: "Here is your link",
  idempotencyKey: "invitation:1",
  sensitivity: "secret",
};

/** The brain's mail over the real mail library, to a relay at this port. */
async function mailTo(
  port: number,
): Promise<(input: ChannelDeliveryInput) => Promise<unknown>> {
  const harness = createPluginHarness();
  spyOn(harness.getMockShell(), "getProfile").mockReturnValue({
    name: "A brain",
  });
  await harness.installPlugin(
    createEmailPlugin(
      {
        transport: "smtp",
        smtp: { host: "127.0.0.1", port, user: "u", password: "p" },
        from: "brain@example.com",
      },
      {
        retryDelayMs: 0,
        // The relay here speaks no TLS; nothing else is changed.
        smtpTransportFactory: (options) =>
          createSmtpTransport({ ...options, requireTLS: false }),
      },
    ),
  );
  await harness.finalizeRegistration();
  const delivery = harness
    .getMockShell()
    .getChannelRegistry()
    .getDeliveryProvider("email");
  if (!delivery) throw new Error("No email provider");
  return (input) => delivery.send(input);
}

it("sends a mail asked for while the relay was down once it is back", async () => {
  const { port } = await relay(0);
  await closeAll();
  const send = await mailTo(port);

  expect(await send(message)).toEqual({
    status: "failed",
    failureCode: "smtp_not_connected",
  });
  const back = await relay(port);

  expect(await send(message)).toMatchObject({ status: "sent" });
  expect(back.took).toHaveLength(1);
});

it("does not send again a mail the relay took without saying so", async () => {
  const { port, took } = await relay(0, false);
  const send = await mailTo(port);

  const unconfirmed = {
    status: "failed",
    failureCode: "smtp_delivery_unconfirmed",
  };
  expect(await send(message)).toEqual(unconfirmed);
  expect(await send(message)).toEqual(unconfirmed);
  expect(took).toHaveLength(1);
});
