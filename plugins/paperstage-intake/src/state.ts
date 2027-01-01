import type { FormAdmissionOptions, FormStorageOptions } from "@brains/forms";

/** A pasted paperstage's id: this prefix, a dash and the 64-hex key in its link. */
export const PASTE_ID_PREFIX = "paperstage-paste";
/** Where a pasted paperstage is shown: `/paperstage/<key>`. */
export const PASTE_PAGE_PATH = "/paperstage";
/** The editor, where a paperstage is written: top level, to be easy to share. */
export const EDITOR_PAGE_PATH = "/write";
/** Where the editor asks for a paperstage's outline to edit (POST). */
export const EDIT_PATH = "/paperstage/edit";
/** Where the editor saves an edited outline over its paperstage (POST). */
export const SAVE_PATH = "/paperstage/save";
/** My paperstages: where signing in starts and lands. */
export const MINE_PATH = "/paperstage/mine";
/** Where a signed-in browser keeps what it made with its email (POST). */
export const MADE_PATH = "/paperstage/mine/made";
/** How long an unclaimed paperstage lives. */
export const PASTE_LIFETIME_DAYS = 30;
/** The longest outline a visitor may paste, in characters. */
export const PASTE_MAX_LENGTH = 60000;

export const PASTE_ADMISSION: FormAdmissionOptions = {
  namespace: "paperstage-paste.admission",
  idPrefix: PASTE_ID_PREFIX,
};
export const PASTE_SLOTS: FormStorageOptions = {
  namespace: "paperstage-paste.storage",
  idPrefix: PASTE_ID_PREFIX,
};

export const CLAIM_ID_PREFIX = "paperstage-claim";
export const CLAIM_ADMISSION: FormAdmissionOptions = {
  namespace: "paperstage-claim.admission",
  idPrefix: CLAIM_ID_PREFIX,
};
export const CLAIM_SLOTS: FormStorageOptions = {
  namespace: "paperstage-claim.storage",
  idPrefix: CLAIM_ID_PREFIX,
};

const KEY = /^[a-f0-9]{64}$/;

/** The key in a pasted paperstage's link, from its id. */
export function keyOf(id: string): string | undefined {
  const key = id.slice(PASTE_ID_PREFIX.length + 1);
  return id.startsWith(`${PASTE_ID_PREFIX}-`) && KEY.test(key)
    ? key
    : undefined;
}

/** A pasted paperstage's id, from the key in its link. */
export function idOf(key: string): string | undefined {
  return KEY.test(key) ? `${PASTE_ID_PREFIX}-${key}` : undefined;
}

/** A key anywhere in a link; the claim page's script reads it too. */
export const KEY_IN_LINK: RegExp = /(?:^|\/)([a-f0-9]{64})(?:[/?#]|$)/;

/** The key named anywhere in a link a visitor typed or pasted. */
export function keyInLink(link: string): string | undefined {
  return KEY_IN_LINK.exec(link.trim())?.[1];
}
