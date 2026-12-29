import { z } from "./zod";

/**
 * Import first in a browser bundle whose page has a Content-Security-Policy.
 * Zod otherwise tries `new Function` once, which the policy refuses and the
 * browser reports as a violation on every load.
 */
z.config({ jitless: true });
