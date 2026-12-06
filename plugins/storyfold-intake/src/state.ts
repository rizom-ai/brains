import type { FormAdmissionOptions, FormStorageOptions } from "@brains/forms";

/** A pasted storyfold's id: this prefix, a dash and the 64-hex key in its link. */
export const PASTE_ID_PREFIX = "storyfold-paste";
/** Where a pasted storyfold is shown: `/storyfold/<key>`. */
export const PASTE_PAGE_PATH = "/storyfold";
/** How long an unclaimed storyfold lives. */
export const PASTE_LIFETIME_DAYS = 30;
/** The longest outline a visitor may paste, in characters. */
export const PASTE_MAX_LENGTH = 60000;

export const PASTE_ADMISSION: FormAdmissionOptions = {
  namespace: "storyfold-paste.admission",
  idPrefix: PASTE_ID_PREFIX,
};
export const PASTE_SLOTS: FormStorageOptions = {
  namespace: "storyfold-paste.storage",
  idPrefix: PASTE_ID_PREFIX,
};

export const CLAIM_ID_PREFIX = "storyfold-claim";
export const CLAIM_ADMISSION: FormAdmissionOptions = {
  namespace: "storyfold-claim.admission",
  idPrefix: CLAIM_ID_PREFIX,
};
export const CLAIM_SLOTS: FormStorageOptions = {
  namespace: "storyfold-claim.storage",
  idPrefix: CLAIM_ID_PREFIX,
};

const KEY = /^[a-f0-9]{64}$/;

/** The key in a pasted storyfold's link, from its id. */
export function keyOf(id: string): string | undefined {
  const key = id.slice(PASTE_ID_PREFIX.length + 1);
  return id.startsWith(`${PASTE_ID_PREFIX}-`) && KEY.test(key)
    ? key
    : undefined;
}

/** A pasted storyfold's id, from the key in its link. */
export function idOf(key: string): string | undefined {
  return KEY.test(key) ? `${PASTE_ID_PREFIX}-${key}` : undefined;
}

/** The key named anywhere in a link a visitor typed or pasted. */
export function keyInLink(link: string): string | undefined {
  return /(?:^|\/)([a-f0-9]{64})(?:[/?#]|$)/.exec(link.trim())?.[1];
}
