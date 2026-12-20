import { spawn } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { isIPv4 } from "node:net";
import { isAbsolute } from "node:path";
import { Duplex } from "node:stream";
import { connect } from "node:tls";
import { requireEnv } from "./helpers";

// The operator supplies both pins independently of the server and of the
// credentials being deployed. Never accept a fingerprint printed by the host.
const fingerprint = /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/;
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

function validName(name: string): boolean {
  const labels = name.split(".");
  return (
    name.length <= 253 &&
    labels.length > 1 &&
    labels.every((part) => label.test(part)) &&
    !isIPv4(name)
  );
}

function checkCertificate(cert: X509Certificate, pin: string): void {
  const now = Date.now();
  if (
    cert.fingerprint256 !== pin ||
    !(Date.parse(cert.validFrom) <= now) ||
    !(Date.parse(cert.validTo) > now + 30 * 86400_000)
  )
    throw new Error("Unapproved or expiring origin certificate");
}

async function probe(
  target: string,
  config: string,
  ca: string,
  host: string,
  names: string[],
  pin: string,
): Promise<void> {
  // Only relay bytes. TLS, chain validation and SNI stay on the runner.
  const relay = spawn("ssh", ["-F", config, target, "exec nc 127.0.0.1 443"], {
    env: { HOME: process.env["HOME"], PATH: process.env["PATH"] },
    stdio: ["pipe", "pipe", "ignore"],
  });
  const closed = once(relay, "close");
  const pipe = Duplex.from({ readable: relay.stdout, writable: relay.stdin });
  const socket = connect({
    socket: pipe,
    ca,
    servername: host,
    host,
    rejectUnauthorized: true,
    minVersion: "TLSv1.2",
  });
  const timer = setTimeout(
    () => socket.destroy(new Error("Origin timeout")),
    45000,
  );
  try {
    await Promise.race([
      new Promise<void>((resolve, reject) => {
        // Keep the listeners through teardown. Destroying a duplex relay can
        // emit another abort after a completed handshake.
        pipe.on("error", reject);
        socket.on("error", reject);
        socket.once("secureConnect", resolve);
      }),
      closed.then(() => {
        throw new Error("Origin relay closed");
      }),
    ]);
    if (!socket.authorized) throw new Error("Untrusted origin");
    const leaf = new X509Certificate(socket.getPeerCertificate().raw);
    checkCertificate(leaf, pin);
    const actual = leaf.subjectAltName?.split(", ").sort();
    if (
      leaf.ca ||
      actual?.length !== names.length ||
      names.some((name, i) => actual[i] !== `DNS:${name}`)
    )
      throw new Error("Expected exactly the approved origin names");
  } finally {
    clearTimeout(timer);
    socket.destroy();
    relay.kill("SIGKILL");
    await closed;
  }
}

async function verifyOrigin(): Promise<void> {
  const config = requireEnv("BRAIN_SSH_CONFIG");
  const ip = requireEnv("SERVER_IP");
  const user = process.env["SSH_USER"] ?? "root";
  const names = [requireEnv("BRAIN_DOMAIN"), requireEnv("PREVIEW_DOMAIN")];
  const www = process.env["WWW_DOMAIN"];
  if (www) names.push(www);
  const pin = requireEnv("ORIGIN_LEAF_SHA256");
  if (
    !isAbsolute(config) ||
    !isIPv4(ip) ||
    !/^[a-z_][a-z0-9_-]*$/.test(user) ||
    !names.every(validName) ||
    new Set(names).size !== names.length ||
    !fingerprint.test(pin)
  )
    throw new Error("Invalid origin inputs");
  const root = new X509Certificate(readFileSync(requireEnv("ORIGIN_CA_FILE")));
  checkCertificate(root, requireEnv("ORIGIN_CA_SHA256"));
  if (!root.ca || !root.verify(root.publicKey))
    throw new Error("Expected a trusted root");
  // Reserialize only the pinned root, never other certificates in the file.
  const sorted = [...names].sort();
  for (const host of names)
    await probe(`${user}@${ip}`, config, root.toString(), host, sorted, pin);
}

try {
  await verifyOrigin();
  console.log(
    "Verified the dedicated origin certificate for every configured hostname.",
  );
} catch {
  console.error(
    "Origin verification failed. Check SSH, relay, approved names, pins and certificate lifetime.",
  );
  process.exitCode = 1;
}
