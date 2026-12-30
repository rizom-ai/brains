/**
 * Editing a made paperstage and making one, in the editor. Part of the
 * editor's script, which runs it in its own scope.
 */
import { machineSource } from "@brains/utils/state-machine";
import { makingMachine } from "./making-machine";
import {
  EDITOR_PAGE_PATH,
  EDIT_PATH,
  MINE_PATH,
  PASTE_MAX_LENGTH,
  PASTE_PAGE_PATH,
  SAVE_PATH,
} from "./state";

/**
 * A made paperstage loaded to edit, its owner proved by the token kept at
 * Make or by signing in, and one Make at a time.
 */
export const MAKING_LOGIC: string = `  // Editing a made paperstage: its outline loaded, Make saving over the
  // same link. The browser that made it proves it by the form's token, kept
  // here at Make; any other signs in with the claim's email.
  const MADE = "paperstage-made";
  const madeTokens = () => {
    try {
      const list = JSON.parse(localStorage.getItem(MADE) ?? "[]");
      return Array.isArray(list) ? list.filter((token) => typeof token === "string") : [];
    } catch {
      return [];
    }
  };
  const hexOf = (buffer) => [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const secretFor = (key) =>
    window.crypto?.subtle
      ? Promise.all(
          madeTokens().map((token) =>
            crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)).then((digest) => [token, hexOf(digest)]),
          ),
        )
          .then((pairs) => pairs.find(([, hash]) => hash === key)?.[0])
          .catch(() => undefined)
      : Promise.resolve(undefined);
  const editSay = form.querySelector("[data-edit-notice]");
  const EDIT_SAYS = {
    changed: "This paperstage changed elsewhere. Reload to get the newest version.",
    "not-found": "This paperstage is gone.",
    expired: "This paperstage has expired.",
    invalid: "Write an outline of at most ${PASTE_MAX_LENGTH.toLocaleString("en-US")} characters.",
    "rate-limited": "Too many saves. Try again in an hour.",
    failed: "That didn't go through. Try again.",
  };
  const sayEdit = (say) => {
    if (!editSay) return;
    editSay.textContent = say;
    editSay.hidden = !say;
    const copy = form.querySelector("[data-example-copy]");
    if (copy) copy.hidden = true;
  };
  let editing = null;
  const enterEdit = (state) => {
    editing = state;
    form.querySelectorAll('button[type="submit"]').forEach((button) => {
      button.textContent = "Save";
      button.title = "Update the existing link";
    });
    form.querySelector('[data-sharing]').textContent = 'Save updates the same link.';
  };
  // The draft stays kept in this browser while its owner signs in.
  const signIn = (key) => {
    keepDraft();
    leaving = true;
    location.assign("${MINE_PATH}?edit=" + key);
  };
  const postJson = (path, body) =>
    fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((response) =>
      response
        .json()
        .catch(() => ({}))
        .then((answer) => ({ status: response.status, answer })),
    );
  const askedEdit = form.dataset.edit;
  if (askedEdit)
    secretFor(askedEdit)
      .then((secret) =>
        postJson("${EDIT_PATH}", secret ? { key: askedEdit, secret } : { key: askedEdit }).then(({ status, answer }) => {
          if (status === 401) return signIn(askedEdit);
          if (status !== 200) return sayEdit(EDIT_SAYS[answer.error] ?? EDIT_SAYS.failed);
          putOutline(answer.markdown, "bring");
          baseline = answer.markdown;
          // Changes not yet saved, from before a reload, come back over it.
          const kept = keptDraft();
          if (kept !== null) bringBack(kept);
          enterEdit({ key: askedEdit, version: answer.version, ...(secret ? { secret } : {}) });
          keepReady = true;
          play();
        }),
      )
      .catch(() => sayEdit(EDIT_SAYS.failed));
  // The token comes at Make, so opening the editor counts against no limit.
  const MAKE_SAYS = {
    "rate-limited": "Too many paperstages made here this hour. Try again later.",
    capacity: "No paperstages can be made right now. Try again later.",
    unavailable: "No paperstages can be made right now. Try again later.",
    failed: "That didn't go through. Try again.",
  };
  // One Make at a time: its buttons wait until the answer, and come back
  // when it fails or the page is shown again from the history.
  const MAKING = ${machineSource(makingMachine)};
  let making = "ready";
  const makingStep = (step) => {
    const next = MAKING.next(making, step);
    if (next === undefined) return false;
    making = next;
    form.querySelectorAll('button[type="submit"]').forEach((button) => {
      button.disabled = making !== "ready";
      button.toggleAttribute("aria-busy", making !== "ready");
    });
    return true;
  };
  const tokenField = form.querySelector('input[name="token"]');
  // A page drawn with a token was drawn again after a refusal: its outline
  // went with that token.
  if (tokenField?.value) sent = { token: tokenField.value, markdown: text.value };
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    leaving = false;
    if (!makingStep("return")) return;
    // The made talk's page forgot the draft: what was sent is made.
    if (sent?.kept && keptDraft() === null) baseline = sent.markdown;
  });
  form.addEventListener("submit", (event) => {
    // Past the limit, Make says so here, before asking for anything.
    const length = lengthSay(text.value.length);
    if (length.over) {
      event.preventDefault();
      countLength();
      sayEdit("This outline is too long to make: " + length.say + ".");
      (wordsOn ? wordsField : text).focus({ preventScroll: true });
      return;
    }
    if (!editing) {
      // Another outline than the one a token went with needs its own.
      if (tokenField && sent?.token === tokenField.value && sent.markdown !== text.value) tokenField.value = "";
      if (tokenField && !tokenField.value) {
        event.preventDefault();
        if (!makingStep("prepare")) return;
        sayEdit("");
        const submitter = event.submitter;
        fetch("${EDITOR_PAGE_PATH}/token", { method: "POST", cache: "no-store" })
          .then((response) =>
            response
              .json()
              .catch(() => ({}))
              .then((answer) => ({ ok: response.ok, answer })),
          )
          .then(({ ok, answer }) => {
            if (!ok || typeof answer.token !== "string") {
              makingStep("refuse");
              return sayEdit(MAKE_SAYS[answer.error] ?? MAKE_SAYS.failed);
            }
            tokenField.value = answer.token;
            form.requestSubmit(submitter && submitter.form === form ? submitter : undefined);
            // Emptied or grown past the limit meanwhile, it did not go.
            makingStep("refuse");
          })
          .catch(() => {
            makingStep("refuse");
            sayEdit(MAKE_SAYS.failed);
          });
        return;
      }
      // The post itself goes once; the page it leads to is the answer.
      if (!makingStep("send")) {
        event.preventDefault();
        return;
      }
      noteChange();
      if (changedHere && unsaved(text.value, baseline)) milestone('create-request');
      // Kept with its token until the made talk's page forgets it.
      const token = tokenField?.value ?? "";
      sent = { token, markdown: text.value };
      keepDraft();
      sent.kept = keptDraft() !== null;
      leaving = true;
      // Made here: the token is this browser's proof, to edit it later.
      if (token)
        try {
          localStorage.setItem(MADE, JSON.stringify([token, ...madeTokens().filter((kept) => kept !== token)].slice(0, 100)));
        } catch {}
      return;
    }
    event.preventDefault();
    if (!makingStep("save")) return;
    sayEdit("");
    const { key, version, secret } = editing;
    const markdown = text.value;
    postJson("${SAVE_PATH}", { key, version, markdown, ...(secret ? { secret } : {}) })
      .then(({ status, answer }) => {
        if (status === 200) {
          makingStep("finish");
          // Back from the talk's page, the next save starts from this one.
          editing = { ...editing, version: answer.version ?? version };
          baseline = markdown;
          leaving = true;
          forgetDraft();
          return location.assign("${PASTE_PAGE_PATH}/" + key + (answer.review ? "?review=1" : ""));
        }
        makingStep("refuse");
        if (status === 401) return signIn(key);
        sayEdit(EDIT_SAYS[answer.error] ?? EDIT_SAYS.failed);
      })
      .catch(() => {
        makingStep("refuse");
        sayEdit(EDIT_SAYS.failed);
      });
  });`;
