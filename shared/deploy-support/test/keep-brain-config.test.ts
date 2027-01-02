import { beforeEach, describe, expect, it } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import {
  renderDeployWorkflow,
  renderPreDeployHook,
  resolveDeployScriptPath,
} from "../src";

const steps = z
  .looseObject({
    jobs: z.looseObject({
      deploy: z.looseObject({
        steps: z.array(
          z.looseObject({
            run: z.string().optional(),
            if: z.string().optional(),
            env: z.record(z.string(), z.string()).nullish(),
          }),
        ),
      }),
    }),
  })
  .parse(
    Bun.YAML.parse(
      renderDeployWorkflow({ secretNames: [], bootstrapSecrets: [] }),
    ),
  ).jobs.deploy.steps;
const stepOf = (run: string): number =>
  steps.findIndex((step) => step.run?.includes(run));

let root: string;
let server: string;

const config = (): string => readFileSync(join(server, "brain.yaml"), "utf8");
const running = (...ids: string[]): void =>
  writeFileSync(join(root, "running"), ids.map((id) => `${id}\n`).join(""));
const startedAt = (time: string): void =>
  writeFileSync(join(root, "started"), time);
const command = (name: string, body: string): void =>
  writeFileSync(join(root, "bin", name), `#!/usr/bin/env bash\n${body}\n`, {
    mode: 0o755,
  });

/** The server is a directory; `/opt` in what a step sends there is that. */
beforeEach(() => {
  root = createTempDirSync("keep-brain-config-");
  server = join(root, "opt");
  mkdirSync(server);
  mkdirSync(join(root, "bin"));
  mkdirSync(join(root, ".kamal/hooks"), { recursive: true });
  writeFileSync(join(root, ".kamal/hooks/pre-deploy"), renderPreDeployHook());
  command("ruby", "echo root");
  command(
    "ssh",
    `while [ "$1" != bash ]; do shift; done; sed "s#/opt/#${server}/#g" | "$@"`,
  );
  // Like scp, it writes into the file that is there.
  command("scp", `cat "$3" >"${server}/\${4##*/opt/}"`);
  startedAt("2026-12-01T08:00:00.123456789Z");
  command(
    "docker",
    `case "$1" in
  ps) cat "${root}/running" ;;
  inspect) case "$*" in *.Name*) echo "/brain-web-$2" ;; *) cat "${root}/started" ;; esac ;;
  exec) echo "brain-web  example.com  /  old:8080  running  no" ;;
  restart) echo "\${!#}" >>"${root}/restarted" ;;
esac`,
  );
  // What Kamal does: the hook, then the new container, then an end.
  command(
    "bundle",
    `KAMAL_HOSTS=192.0.2.1 bash .kamal/hooks/pre-deploy || exit 1
[ -z "\${KAMAL_LEAVES:-}" ] || printf '%s\\n' $KAMAL_LEAVES >"${root}/running"
exit "\${KAMAL_EXIT:-0}"`,
  );
});

/** Runs the workflow's own steps that decide about `brain.yaml`. */
async function deploy(
  brainYaml: string,
  kamal: { leaves: string; exit: number; runnerDies?: boolean },
): Promise<string> {
  writeFileSync(join(root, "brain.yaml"), brainYaml);
  const relevant = steps.filter(({ run }) =>
    /keep-brain-config\.ts|kamal setup/.test(run ?? ""),
  );
  const kept = kamal.runnerDies ? relevant.slice(0, -1) : relevant;
  return kept.reduce<Promise<string>>(async (earlier, step) => {
    const output = await earlier;
    const result = await runProcess(
      [
        "bash",
        "-c",
        (step.run ?? "").replaceAll(
          "bun deploy/scripts",
          `${process.execPath} ${dirname(resolveDeployScriptPath("verify-host.ts"))}`,
        ),
      ],
      {
        cwd: root,
        env: {
          PATH: `${join(root, "bin")}:${process.env["PATH"] ?? ""}`,
          ...step.env,
          SERVER_IP: "192.0.2.1",
          BRAIN_SSH_CONFIG: join(root, "ssh_config"),
          KAMAL_LEAVES: kamal.leaves,
          KAMAL_EXIT: String(kamal.exit),
        },
      },
    );
    return output + result.stdout + result.stderr;
  }, Promise.resolve(""));
}

const failed = { leaves: "", exit: 1 };

describe("brain.yaml on the server after a deploy", () => {
  it("is the running brain's own again when the deploy failed", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running("old");
    const { ino } = statSync(join(server, "brain.yaml"));

    const output = await deploy("model: no-key\n", failed);

    expect(config()).toBe("model: works\n");
    // The running container has this file mounted, not its name.
    expect(statSync(join(server, "brain.yaml")).ino).toBe(ino);
    expect(output).toContain("brain.yaml is the running brain's again");
    expect(existsSync(join(root, "restarted"))).toBe(false);
    expect(existsSync(join(server, "brain-before-deploy"))).toBe(false);
  });

  it("is read again by a brain that started while the new one was there", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running("old");
    startedAt(new Date().toISOString());

    await deploy("model: no-key\n", failed);

    expect(config()).toBe("model: works\n");
    expect(readFileSync(join(root, "restarted"), "utf8")).toBe("old\n");
  });

  it("is the new one when the new brain runs, also when a later part fails", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running("old");
    await deploy("model: better\n", { leaves: "new", exit: 0 });
    expect(config()).toBe("model: better\n");

    await deploy("model: best\n", { leaves: "newer", exit: 1 });
    expect(config()).toBe("model: best\n");
    expect(existsSync(join(server, "brain-before-deploy"))).toBe(false);
  });

  it("stays what a brain that is stopped had when its repair failed", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running();
    await deploy("model: no-key\n", failed);
    expect(config()).toBe("model: works\n");
  });

  it("is left alone on a server that had none", async () => {
    running();
    await deploy("model: no-key\n", failed);
    expect(config()).toBe("model: no-key\n");
    expect(existsSync(join(server, "brain-before-deploy"))).toBe(false);
  });

  it("comes back with the next deploy when the runner was lost", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running("old");
    await deploy("model: no-key\n", { ...failed, runnerDies: true });
    expect(config()).toBe("model: no-key\n");

    await deploy("model: also-wrong\n", failed);
    expect(config()).toBe("model: works\n");
  });

  it("is not guessed while the old and the new brain both run", async () => {
    writeFileSync(join(server, "brain.yaml"), "model: works\n");
    running("old");

    const output = await deploy("model: better\n", {
      leaves: "old new",
      exit: 1,
    });

    expect(config()).toBe("model: better\n");
    expect(output).toContain("the old and the new brain both run");
    expect(output).toContain(
      "stop that one on the server and deploy again: docker stop --time 30 brain-web-new\n",
    );
    // Once one of them is gone, the next deploy knows.
    running("old");
    await deploy("model: also-wrong\n", failed);
    expect(config()).toBe("model: works\n");
  });

  it("comes back through the link a backup volume makes of it", async () => {
    mkdirSync(join(server, "brain-volume"));
    const target = join(server, "brain-volume/brain.yaml");
    writeFileSync(target, "model: works\n");
    symlinkSync(target, join(server, "brain.yaml"));
    running("old");

    await deploy("model: no-key\n", failed);

    expect(readFileSync(target, "utf8")).toBe("model: works\n");
  });
});

describe("the Deploy workflow", () => {
  it("keeps the configuration before the backup reads it, and settles it whatever Kamal did", () => {
    const keep = stepOf("bun deploy/scripts/keep-brain-config.ts");
    const settle = stepOf("keep-brain-config.ts --settle");
    expect(keep).toBeGreaterThan(stepOf("verify-host.ts"));
    expect(keep).toBeLessThan(stepOf("create-predeploy-backup.ts"));
    expect(settle).toBe(stepOf("kamal setup") + 1);
    expect(steps[settle]?.if).toBe(
      "${{ always() && steps.keep_config.outcome == 'success' }}",
    );
  });
});
