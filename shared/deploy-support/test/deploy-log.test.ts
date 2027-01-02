import { beforeEach, describe, expect, it } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess, type ProcessResult } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  installKamal,
  renderDeployWorkflow,
  resolveDeployScriptPath,
} from "../src";
import { redact } from "../src/deploy-scripts/deploy-log";

const { steps } = z
  .looseObject({
    jobs: z.looseObject({
      deploy: z.looseObject({
        steps: z.array(
          z.looseObject({
            run: z.string().optional(),
            shell: z.string().optional(),
          }),
        ),
      }),
    }),
  })
  .parse(
    Bun.YAML.parse(
      renderDeployWorkflow({ secretNames: [], bootstrapSecrets: [] }),
    ),
  ).jobs.deploy;

let root: string;

const command = (name: string, body: string): void =>
  writeFileSync(join(root, "bin", name), `#!/usr/bin/env bash\n${body}\n`, {
    mode: 0o755,
  });

beforeEach(() => {
  root = createTempDirSync("deploy-log-");
  mkdirSync(join(root, "bin"));
  command("ruby", "echo root");
  // The server is this machine: the last argument is what runs there.
  command("ssh", 'bash -c "${!#}"');
});

/** Runs the workflow's step that has `part` in it, in the shell it asks for. */
async function runStep(part: string): Promise<ProcessResult> {
  const step = steps.find(({ run }) => run?.includes(part));
  // GitHub adds `pipefail` only when a step names its shell.
  const options = step?.shell === "bash" ? ["-eo", "pipefail"] : ["-e"];
  return runProcess(
    [
      "bash",
      ...options,
      "-c",
      (step?.run ?? "").replaceAll(
        "bun deploy/scripts",
        `${process.execPath} ${dirname(resolveDeployScriptPath("verify-host.ts"))}`,
      ),
    ],
    {
      cwd: root,
      env: {
        PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}`,
        SERVER_IP: "192.0.2.1",
        BRAIN_SSH_CONFIG: join(root, "ssh_config"),
      },
    },
  );
}

/** A container's log as `docker logs --timestamps` prints it. */
const stamped = (log: string): string =>
  log
    .split("\n")
    .map((line) => `2027-01-01T07:16:01.378313719Z ${line}`)
    .join("\n");

/**
 * What Kamal 2.12.0 printed for a container that never answered its health
 * check, with the container's whole log in it.
 */
const kamalFailure = (containerLog: string): string =>
  `  INFO [7eae1ee0] Running docker container ls --all --filter 'name=^brain-web-0f3c9a1b2c3d4e5f60718293a4b5c6d7e8f90a1b$' --quiet on 192.0.2.1
  INFO [7eae1ee0] Finished in 0.002 seconds with exit status 0 (successful).
 ERROR Failed to boot web on 192.0.2.1
  INFO First web container is unhealthy on 192.0.2.1, not booting any other roles
  INFO [4ef489ae] Running docker container ls --all --filter 'name=^brain-web-0f3c9a1b2c3d4e5f60718293a4b5c6d7e8f90a1b$' --quiet | xargs docker logs --timestamps 2>&1 on 192.0.2.1
  INFO [4ef489ae] Finished in 0.003 seconds with exit status 0 (successful).
 ERROR ${stamped(containerLog)}
  INFO [8fa65a59] Finished in 0.003 seconds with exit status 0 (successful).
 ERROR {"Status":"unhealthy","FailingStreak":3,"Log":[{"ExitCode":22,"Output":"curl: (22) The requested URL returned error: 503"}]}
Releasing the deploy lock...
  ERROR (SSHKit::Command::Failed): Exception while executing on host 192.0.2.1: docker exit status: 256
docker stdout: Nothing written
docker stderr: Error: target failed to become healthy within configured timeout (30s)`;

/** What a brain logs at its first start, and what people then do with it. */
const brainLog = `[migrate] [2027-01-01T07:15:58.861Z] Skipping interface "chat": missing required config
Brain git-broker runtime ready
[web] [2027-01-01T07:16:01.064Z] [a2a] A2A interface registered {
  domain: "brain.example.com",
}
[web] [2027-01-01T07:16:01.219Z] [auth-service] Passkey setup required: https://brain.example.com/setup?token=setup_2d61649f-a5ee-4d0d-b542-b2e3af4e6785 (works once, until 2027-01-02T07:16:01.000Z; restart the brain for a new link)
[web] [2027-01-01T07:16:01.272Z] [brain] ✅ brain v0.2.0 ready
Brain web runtime ready
[worker] [2027-01-01T07:16:03.207Z] [EmbeddingJobHandler] Embedding job failed {
  entityId: "why-i-am-leaving-my-job",
  error: DrizzleQueryError: Failed query: insert into "entities" ("id") values (?)
params: Nobody knows this yet
and here is a second line,
}
[web] [2027-01-01T07:16:04.207Z] [email] Mail from ada@example.org was held
[web] [2027-01-01T07:16:04.307Z] [chat] One\rtwo\u2028three words of a message
{"ts":"2027-01-01T07:16:05.000Z","level":"info","role":"web","msg":"Sign-in from 203.0.113.9"}`;

const secrets = [
  "setup_",
  "2d61649f",
  "b2e3af4e6785",
  "why-i-am-leaving-my-job",
  "Nobody knows this yet",
  "second line",
  "words of a message",
  "ada@example.org",
  "203.0.113.9",
];

describe("the workflow log of a failed deploy", () => {
  it("has none of the brain's log that Kamal prints", async () => {
    writeFileSync(join(root, "kamal.log"), kamalFailure(brainLog));
    command("bundle", `cat "${root}/kamal.log"; exit 1`);

    const { exitCode, stdout } = await runStep("kamal setup");

    expect(secrets.filter((secret) => stdout.includes(secret))).toEqual([]);
    // Why it failed is still there, and so is the failure itself.
    expect(stdout).toContain("Failed to boot web");
    expect(stdout).toContain('"Status":"unhealthy"');
    expect(stdout).toContain(
      "docker stderr: Error: target failed to become healthy",
    );
    expect(exitCode).toBe(1);
  });

  it("says how much of the brain's log stays on the server, and how to read it", async () => {
    writeFileSync(join(root, "kamal.log"), kamalFailure(brainLog));
    command("bundle", `cat "${root}/kamal.log"; exit 1`);

    const { stdout } = await runStep("kamal setup");

    expect(stdout).toContain(
      `brain: ${brainLog.split("\n").length} other lines of its log stay on the server`,
    );
    expect(stdout).toContain("docker logs");
  });

  it("has what the brain itself says about a start that failed", async () => {
    const reason = `[migrate] The brain's models cannot run:
  openai:text-embedding-3-small needs OPENAI_API_KEY

Add to your .env file:

  OPENAI_API_KEY=your-api-key-here

Brain not started: a check that runs before migrating failed, as printed above. No migration ran.`;
    writeFileSync(join(root, "kamal.log"), kamalFailure(reason));
    command("bundle", `cat "${root}/kamal.log"; exit 1`);

    const { stdout } = await runStep("kamal setup");

    expect(
      stdout.split("\n").filter((line) => line.startsWith("brain: ")),
    ).toEqual([
      "brain: [migrate] The brain's models cannot run:",
      "brain:   openai:text-embedding-3-small needs OPENAI_API_KEY",
      "brain: Add to your .env file:",
      "brain:   OPENAI_API_KEY=[redacted]",
      "brain: Brain not started: a check that runs before migrating failed, as printed above. No migration ran.",
    ]);
  });

  it("has the reason of a brain that gave up after it had logged, without what people wrote", async () => {
    writeFileSync(
      join(root, "kamal.log"),
      kamalFailure(`${brainLog}
[web] Database error: Failed query: insert into "entities" ("id") values (?)
params: Nobody knows this yet
and here is a second line

The data directory was left untouched.
[worker] [2027-01-01T07:16:06.000Z] [email] Mail from ada@example.org was held
Brain web child exited with code 1`),
    );
    command("bundle", `cat "${root}/kamal.log"; exit 1`);

    const { stdout } = await runStep("kamal setup");

    expect(secrets.filter((secret) => stdout.includes(secret))).toEqual([]);
    expect(stdout).toContain(
      'brain: [web] Database error: Failed query: insert into "entities" ("id") values (?)',
    );
    expect(stdout).toContain("brain: params: [left out]");
    expect(stdout).toContain("brain: Brain web child exited with code 1");
  });

  it("has the end of a deploy that worked as Kamal printed it", async () => {
    const output =
      "  INFO First web container is healthy on localhost, booting any other roles\n  Finished all in 41.2 seconds\n";
    writeFileSync(join(root, "kamal.log"), output);
    command("bundle", `cat "${root}/kamal.log"`);

    expect(await runStep("kamal setup")).toEqual({
      exitCode: 0,
      stdout: output,
      stderr: "",
    });
  });

  it("was read from the Kamal version the workflows install", () => {
    // Another version can print a container's log in another form: run a boot
    // that fails with it, and compare what it prints with `kamalFailure`.
    expect(installKamal).toContain('gem "kamal", "2.12.0"');
  });

  it("has the proxy's own messages, and none of its requests", async () => {
    // As kamal-proxy v0.9.2 writes them.
    writeFileSync(
      join(root, "proxy.log"),
      `{"time":"2027-01-01T06:55:55.406204417Z","level":"INFO","msg":"Deploying","service":"brain-web","targets":["4f2d6a1c9b7e:8080"],"hosts":["brain.example.com"],"paths":["/"],"tls":false}
{"time":"2027-01-01T06:55:55.409996083Z","level":"INFO","msg":"Target health updated","target":"4f2d6a1c9b7e:8080","state":"unhealthy","was":"adding"}
{"time":"2027-01-01T06:55:55.441466849Z","level":"INFO","msg":"Request","host":"brain.example.com","path":"/setup","status":200,"client_addr":"172.18.0.1","remote_addr":"203.0.113.9","user_agent":"Mozilla/5.0","query":"token=setup_2d61649f-a5ee-4d0d-b542-b2e3af4e6785"}
`,
    );
    command(
      "docker",
      `case "$*" in
  ps*) printf 'NAMES STATUS\\nbrain-web-1 Exited (1) 5 seconds ago\\n' ;;
  logs*) cat "${root}/proxy.log" ;;
  *) echo "asked for more: $*" ;;
esac`,
    );

    const { exitCode, stdout } = await runStep("kamal-proxy");

    expect(stdout).toBe(`NAMES STATUS
brain-web-1 Exited (1) 5 seconds ago
--- kamal-proxy messages ---
{"time":"2027-01-01T06:55:55.406204417Z","level":"INFO","msg":"Deploying","service":"brain-web"}
{"time":"2027-01-01T06:55:55.409996083Z","level":"INFO","msg":"Target health updated","target":"4f2d6a1c9b7e:8080","state":"unhealthy","was":"adding"}
`);
    expect(exitCode).toBe(0);
  });
});

describe("redact", () => {
  it.each([
    [
      "Passkey setup required: https://brain.example.com/setup?token=setup_2d61649f-a5ee-4d0d-b542-b2e3af4e6785 (works once)",
      "Passkey setup required: https://brain.example.com/setup?[redacted] (works once)",
    ],
    [
      "GET /oauth/callback?code=abc&state=xyz 302",
      "GET /oauth/callback?[redacted] 302",
    ],
    ["opened setup_2d61649f-a5ee-4d0d-b542-b2e3af4e6785", "opened [redacted]"],
    [
      "fatal: unable to access 'https://x-access-token:ghp_abc@github.com/ada/notes.git/'",
      "fatal: unable to access 'https://[redacted]@github.com/ada/notes.git/'",
    ],
    ["Authorization: Bearer abc.def", "Authorization: [redacted]"],
    ['{"cookie":"brain_session=abc; theme=dark"}', '{"cookie":[redacted]'],
    ["sent Bearer 3f9aX7kQ2mZ8", "sent Bearer [redacted]"],
    ["401 for sk-proj-Ab3dE5fG7hJ9kL1mN2pQ4rS6tU8vW0xY", "401 for [redacted]"],
    [
      "bad id eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2ln",
      "bad id [redacted]",
    ],
    ["GIT_SYNC_TOKEN=abc is refused", "GIT_SYNC_TOKEN=[redacted] is refused"],
    ['"apiKey": "abc def", "port": 8080', '"apiKey": [redacted], "port": 8080'],
    [
      "Mail from Ada <ada.l+x@mail.example.org> and jörg@müller.example",
      "Mail from Ada <[e-mail address]> and [e-mail address]",
    ],
    [
      "from 203.0.113.9:41296, [2001:db8::7]:443 and ::ffff:203.0.113.9.",
      "from [IP address]:41296, [[IP address]]:443 and ::ffff:[IP address].",
    ],
  ])("takes out what opens or names something: %s", (line, expected) => {
    expect(redact(line)).toBe(expected);
  });

  it.each([
    "gpt-6-luna needs OPENAI_API_KEY",
    "  openai:text-embedding-3-small needs OPENAI_API_KEY",
    "  - BRAIN_ENCRYPTION_KEY (environment variable): Too small: expected string to have >=32 characters",
    "Unknown model claude-haiku-4-5-20251001 in @rizom/brain@0.2.0-alpha.1347",
    "curl: (7) Failed to connect to 127.0.0.1 port 8080 after 07:16:05",
    "File: /app/brain.yaml, line 3, column 12",
    '  INFO [57fb08ca] Running docker run --detach --name brain-web-0f3c9a1b2c3d4e5f60718293a4b5c6d7e8f90a1b --env NODE_ENV="production" --env-file .kamal/apps/brain/env/roles/web.env',
    'docker exec kamal-proxy kamal-proxy deploy brain-web --target="4f2d6a1c9b7e:8080" --deploy-timeout="30s" --log-request-header="Cache-Control"',
  ])("leaves what says where a deploy stopped: %s", (line) => {
    expect(redact(line)).toBe(line);
  });
});
