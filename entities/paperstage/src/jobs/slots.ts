/**
 * Drawing, redrawing and writing an outline spend their time waiting on an
 * AI provider, not on this server: they run this many at once in slots of
 * their own, beside the brain's shared ones. What they cost is held by the
 * brain's spending budget; a brain sets other slots in `jobQueue.slots`.
 */
export const AI_JOB_SLOTS = 12;
