import { describe, expect, it } from "bun:test";
import {
  hardenedSshOptions,
  sshConfigLines,
  sshOptionArgs,
} from "../src/ssh-options";

const hardened = [
  "IdentitiesOnly yes",
  "BatchMode yes",
  "StrictHostKeyChecking yes",
  "UserKnownHostsFile /pins/known_hosts",
  "GlobalKnownHostsFile /pins/known_hosts",
  "UpdateHostKeys no",
  "ForwardAgent no",
];

describe("hardenedSshOptions", () => {
  it("trusts only the given key file and the pinned host key, never a prompt or an agent", () => {
    expect(
      hardenedSshOptions("/pins/known_hosts").map(
        ([name, value]) => `${name} ${value}`,
      ),
    ).toEqual(hardened);
  });

  it("renders as ssh arguments with a caller's own options after the shared set", () => {
    expect(
      sshOptionArgs([
        ...hardenedSshOptions("/pins/known_hosts"),
        ["ConnectTimeout", "10"],
      ]),
    ).toEqual(
      [...hardened, "ConnectTimeout 10"].flatMap((line) => [
        "-o",
        line.replace(" ", "="),
      ]),
    );
  });

  it("renders as indented ssh config lines", () => {
    expect(
      sshConfigLines([
        ...hardenedSshOptions("/pins/known_hosts"),
        ["ControlPath", "none"],
      ]),
    ).toBe(
      [...hardened, "ControlPath none"].map((line) => `  ${line}\n`).join(""),
    );
  });

  it("refuses an empty value or one that would start another config line", () => {
    for (const value of ["", "a\nHost *", "a\rb", "a\0b"]) {
      expect(() => sshOptionArgs([["UserKnownHostsFile", value]])).toThrow(
        "SSH option UserKnownHostsFile",
      );
      expect(() => sshConfigLines([["ProxyCommand", value]])).toThrow(
        "SSH option ProxyCommand",
      );
    }
    expect(sshConfigLines([["ProxyCommand", "bash /guard"]])).toBe(
      "  ProxyCommand bash /guard\n",
    );
  });
});
