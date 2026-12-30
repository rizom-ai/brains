import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { PastedPaperstage } from "./paste";

/** Whether a pasted paperstage goes by itself: its record says until when. */
export type PastedLifetime = "expiring" | "kept" | "removed";

/**
 * A pasted paperstage expires, unless someone keeps it with their email or
 * the owner publishes it. Kept is for good: one taken back to a draft does
 * not start expiring again.
 */
export const lifetimeMachine: StateMachine<PastedLifetime, "keep" | "expire"> =
  defineStateMachine({
    name: "pasted paperstage's lifetime",
    initial: ["expiring"],
    states: ["expiring", "kept", "removed"],
    steps: {
      keep: { from: ["expiring"], to: "kept" },
      expire: { from: ["expiring"], to: "removed" },
    },
  });

/**
 * Where a stored paperstage's lifetime is; a removed one is not stored. One
 * published, or made public by hand, is kept whatever its record says.
 */
export function lifetimeOf(
  paperstage: Pick<PastedPaperstage, "metadata" | "visibility">,
): PastedLifetime {
  const { expiresAt, status } = paperstage.metadata;
  return expiresAt === undefined ||
    status === "published" ||
    paperstage.visibility === "public"
    ? "kept"
    : "expiring";
}

/** When a paperstage that expires does so (ISO time); undefined for a kept one. */
export function endOf(
  paperstage: Pick<PastedPaperstage, "metadata" | "visibility">,
): string | undefined {
  return lifetimeMachine.can(lifetimeOf(paperstage), "expire")
    ? paperstage.metadata.expiresAt
    : undefined;
}

/** The paperstage kept for good: its record names no end any more. */
export function keptForGood(paperstage: PastedPaperstage): PastedPaperstage {
  const { expiresAt: _end, ...metadata } = paperstage.metadata;
  return { ...paperstage, metadata };
}

/** Where a pasted paperstage is with the gallery. */
export type GalleryPlace = "out" | "asked" | "shown" | "in-review";

/**
 * A pasted paperstage's way into the gallery and out of it. It is spread
 * over two records: the paperstage says whether it is shown, and a claim on
 * it whether the owner still has to look at it. Only the owner's yes to an
 * open ask shows it. An edit takes it out, and its claim asks again: the ask
 * is written first, so a brain that stops in between leaves a shown
 * paperstage with an ask too many, never one that left with none.
 */
export const galleryMachine: StateMachine<
  GalleryPlace,
  "ask" | "show" | "takeOut" | "turnDown"
> = defineStateMachine({
  name: "pasted paperstage in the gallery",
  initial: ["out"],
  states: ["out", "asked", "shown", "in-review"],
  steps: {
    ask: { from: ["out"], to: "asked" },
    show: { from: ["asked", "in-review"], to: "shown" },
    /** Its maker changed what it says. */
    takeOut: { from: ["shown"], to: "in-review" },
    /** The owner marks the ask done without showing it. */
    turnDown: { from: ["asked", "in-review"], to: "out" },
  },
});

/** A claim's word on the gallery: whether its ask waits for the owner, and whether an edit made it. */
export interface GalleryAsk {
  open: boolean;
  edited: boolean;
}

/** Where a paperstage is with the gallery, by its record and a claim's ask. */
export function galleryPlaceOf(
  paperstage: Pick<PastedPaperstage, "metadata">,
  ask?: GalleryAsk,
): GalleryPlace {
  if (paperstage.metadata.status === "published") return "shown";
  if (ask?.open !== true) return "out";
  return ask.edited ? "in-review" : "asked";
}
