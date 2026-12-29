/**
 * Runs the patched Matrix adapter's session saving outside the chat test
 * harness, which replaces the adapter and its `chat` dependency with mocks
 * for the whole test process. Prints the state rows the adapter left, as JSON.
 * Usage: bun matrix-adapter-session.ts <encrypted|plain>
 */
import { createMatrixAdapter } from "@beeper/chat-adapter-matrix";

const encrypted = process.argv[2] === "encrypted";
const rows = new Map<string, unknown>([
  [
    "matrix:session:http%3A%2F%2Fhomeserver.test:user:%40_brain%3Abrain.test",
    { accessToken: "syt_old_session" },
  ],
]);
const state = {
  get: async (key: string): Promise<unknown> => rows.get(key) ?? null,
  set: async (key: string, value: unknown): Promise<void> => {
    rows.set(key, value);
  },
  delete: async (key: string): Promise<void> => {
    rows.delete(key);
  },
};
const adapter = createMatrixAdapter({
  baseURL: "http://homeserver.test",
  auth: {
    type: "password",
    username: "_brain",
    password: "secret",
    userID: "@_brain:brain.test",
  },
  encryption: () =>
    encrypted
      ? { deviceID: "brain-chat-1", recoveryKey: "EsTc recovery" }
      : undefined,
});
// The adapter's own steps of initialize, without its login and sync.
Reflect.set(adapter, "stateAdapter", state);
Reflect.apply(Reflect.get(adapter, "applyEncryption"), adapter, []);
await Reflect.apply(Reflect.get(adapter, "persistSession"), adapter, [
  {
    accessToken: "syt_new_session",
    userID: "@_brain:brain.test",
    deviceID: "brain-chat-1",
  },
]);
console.log(JSON.stringify([...rows]));
