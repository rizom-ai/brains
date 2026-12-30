import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";

/** The image files pasted or dropped in the writing at one moment. */
export type BodyImageUpload =
  | { kind: "uploading"; count: number }
  /** Which files were not added, and why. */
  | { kind: "failed"; message: string }
  | { kind: "ended" };

export type BodyImageUploadStep = "fail" | "end" | "putAway";

export const bodyImageUploadMachine: StateMachine<
  BodyImageUpload["kind"],
  BodyImageUploadStep
> = defineStateMachine({
  name: "body image upload",
  initial: ["uploading"],
  states: ["uploading", "failed", "ended"],
  steps: {
    fail: { from: ["uploading"], to: "failed" },
    end: { from: ["uploading"], to: "ended" },
    putAway: { from: ["failed"], to: "ended" },
  },
});

/** The uploads that still have something to say, by id. */
export type BodyImageUploads = Readonly<Record<string, BodyImageUpload>>;

/** Files start uploading. What failed before has been read by now. */
export function uploadStarted(
  held: BodyImageUploads,
  id: string,
  count: number,
): BodyImageUploads {
  return { ...failuresPutAway(held), [id]: { kind: "uploading", count } };
}

/** One upload's end: all of it in the writing, or not. */
export function uploadSettled(
  held: BodyImageUploads,
  id: string,
  failure: string | null,
): BodyImageUploads {
  const now = held[id];
  if (!now) return held;
  return kept({
    ...held,
    [id]:
      failure === null
        ? stepped(bodyImageUploadMachine, now, "end", { kind: "ended" })
        : stepped(bodyImageUploadMachine, now, "fail", {
            kind: "failed",
            message: failure,
          }),
  });
}

export function failuresPutAway(held: BodyImageUploads): BodyImageUploads {
  return kept(
    Object.fromEntries(
      Object.entries(held).map(([id, upload]) => [
        id,
        stepped(bodyImageUploadMachine, upload, "putAway", { kind: "ended" }),
      ]),
    ),
  );
}

/** What the writer is told: every failure, then what is still uploading. */
export function uploadsSaid(held: BodyImageUploads): string | null {
  const uploads = Object.values(held);
  const failures = uploads.flatMap((upload) =>
    upload.kind === "failed" ? [upload.message] : [],
  );
  const count = uploads.reduce(
    (sum, upload) => sum + (upload.kind === "uploading" ? upload.count : 0),
    0,
  );
  const said = [
    ...failures,
    ...(count > 0
      ? [count === 1 ? "Adding the image…" : `Adding ${count} images…`]
      : []),
  ];
  return said.length > 0 ? said.join(" · ") : null;
}

function kept(held: BodyImageUploads): BodyImageUploads {
  return Object.fromEntries(
    Object.entries(held).filter(([, upload]) => upload.kind !== "ended"),
  );
}
