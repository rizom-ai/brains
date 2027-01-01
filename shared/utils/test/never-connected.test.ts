import { createServer, type Server } from "node:net";
import { expect, it } from "bun:test";
import { neverConnected } from "../src/never-connected";

async function listening(server: Server): Promise<number> {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (typeof address !== "object" || !address) throw new Error("No port");
  return address.port;
}

const close = (server: Server): Promise<unknown> =>
  new Promise((done) => server.close(done));

const post = (port: number): Promise<unknown> =>
  fetch(`http://127.0.0.1:${port}/`, { method: "POST", body: "x" }).catch(
    (error: unknown) => error,
  );

it("knows a request nobody listened for from one whose connection dropped", async () => {
  // It reads the request, and hangs up without a word.
  const server = createServer((socket) => {
    socket.on("error", () => undefined);
    socket.once("data", () => socket.destroy());
  });
  const port = await listening(server);

  expect(neverConnected(await post(port))).toBe(false);
  await close(server);
  expect(neverConnected(await post(port))).toBe(true);
});

it("takes a host that has no address as never connected, and a timeout as unknown", () => {
  const noHost = Object.assign(new Error("getaddrinfo ENOTFOUND"), {
    syscall: "getaddrinfo",
  });
  expect(neverConnected(noHost)).toBe(true);
  expect(
    neverConnected(new DOMException("It timed out.", "TimeoutError")),
  ).toBe(false);
  expect(neverConnected("a string")).toBe(false);
});
