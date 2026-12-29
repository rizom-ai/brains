/**
 * Drawing a piece in the editor: the drawer's fields and what they say,
 * the email drawing asks for, and each drawing on its way. Parts of the
 * editor's script, which runs them in its own scope.
 */
import { ACCESS_PATH, DRAW_CODE_PATH, DRAWS_PER_DAY } from "./access";
import { DRAW_PATH, DRAWN_PATH } from "./draw";

/**
 * The drawer's fields for drawing a piece and for the email drawing asks
 * for, and what each says when it is refused.
 */
export const DRAW_FIELDS: string = `  // Drawing a piece: described, drawn in the stage's style, then put on the
  // screen being written and kept in the drawer for this visit.
  const draw = drawer?.querySelector("[data-draw]");
  const drawPrompt = draw?.querySelector("input");
  const drawKind = draw?.querySelector("[data-draw-kind]");
  const drawGo = draw?.querySelector("button");
  const drawSay = draw?.querySelector("[data-draw-status]");
  const drawn = drawer?.querySelector("[data-drawn]");
  const DRAW_SAYS = {
    "rate-limited": "That is enough drawing for now. Try again in an hour.",
    allowance: "You've drawn ${DRAWS_PER_DAY} today; more tomorrow.",
    spent: "Drawing is paused: this site's drawing budget is used up for now.",
    unavailable: "Drawing is not available here.",
    invalid: "Describe the piece in a few words.",
    failed: "That didn't work; it isn't counted. Try again.",
    stalled: "That one is taking too long. Try again later.",
  };
  // Drawing is free with an email: asked for at the first draw, verified by
  // a link. The outline waits in this browser meanwhile, for the link's tab.
  const access = drawer?.querySelector("[data-draw-access]");
  const accessEmail = access?.querySelector('input[type="email"]');
  const accessQuiet = access?.querySelector("[data-access-quiet]");
  const accessSend = access?.querySelector("[data-access-send]");
  const accessSay = access?.querySelector("[data-access-status]");
  const accessCode = access?.querySelector("[data-access-code]");
  const accessCodeLabel = access?.querySelector("[data-access-code-label]");
  const accessCodeField = accessCode?.querySelector("input");
  const accessCodeSend = access?.querySelector("[data-access-code-send]");
  const ACCESS_SAYS = {
    "invalid-email": "That doesn't look like an email address.",
    "rate-limited": "Too many links asked for here. Try again in an hour.",
    unavailable: "No link can be sent from here right now.",
    insecure: "Drawing takes your email, and this page is open over plain http, where a sign-in could be read. Open it over https; if this is your brain, set its domain in brain.yaml first.",
    failed: "That didn't go through. Try again.",
  };`;

/**
 * Drawing once this browser may: the email asked for and verified by a
 * link or a code, and each drawing on its way until it lands.
 */
export const DRAWING_LOGIC: string = `  const DRAFT = "paperstage-draft";
  const remember = () => {
    try {
      localStorage.setItem(DRAFT, JSON.stringify({ markdown: text.value, prompt: drawPrompt?.value ?? "", kind: drawKind?.value ?? "piece", ...(editing ? { edit: editing } : {}) }));
    } catch {}
  };
  const askEmail = (say) => {
    if (!access) return;
    access.hidden = false;
    if (accessSay) accessSay.textContent = say ?? "";
    accessEmail?.focus({ preventScroll: true });
  };
  const verified = () => {
    if (access) access.hidden = true;
    drawing(false, "You can draw now.");
    try {
      localStorage.removeItem(DRAFT);
    } catch {}
    onVerified.forEach((run) => run());
  };
  // While the link is on its way: drawing resumes here once it is opened.
  const watchAccess = (tries) =>
    new Promise((resolve) => setTimeout(resolve, 4000))
      .then(() => fetch("${ACCESS_PATH}", { cache: "no-store" }))
      .then((response) => (response.ok ? response.json() : { verified: false }))
      .then((answer) => {
        if (answer.verified) return verified();
        if (tries > 1) return watchAccess(tries - 1);
      })
      .catch(() => {});
  const sendLink = () => {
    const email = accessEmail?.value.trim() ?? "";
    if (!accessEmail?.checkValidity() || email === "") {
      if (accessSay) accessSay.textContent = ACCESS_SAYS["invalid-email"];
      return accessEmail?.focus();
    }
    remember();
    if (accessSend) accessSend.disabled = true;
    if (accessSay) accessSay.textContent = "Sending…";
    fetch("${ACCESS_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, news: !accessQuiet?.checked }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (accessSend) accessSend.disabled = false;
        if (!ok) {
          if (accessSay) accessSay.textContent = ACCESS_SAYS[answer.error] ?? ACCESS_SAYS.failed;
          return;
        }
        if (accessSay) accessSay.textContent = "Check your inbox: open the link there, and drawing starts here.";
        if (accessCode) accessCode.hidden = false;
        if (accessCodeLabel) accessCodeLabel.hidden = false;
        watchAccess(150);
      })
      .catch(() => {
        if (accessSend) accessSend.disabled = false;
        if (accessSay) accessSay.textContent = ACCESS_SAYS.failed;
      });
  };
  accessSend?.addEventListener("click", sendLink);
  // The code from the mail, for an app or browser the link opens outside of.
  const CODE_SAYS = { "wrong-code": "That code didn't work.", "rate-limited": "Too many tries. Try again in an hour." };
  const sendCode = () => {
    const code = (accessCodeField?.value ?? "").replace(/\\s/g, "");
    if (!/^\\d{6}$/.test(code)) {
      if (accessSay) accessSay.textContent = CODE_SAYS["wrong-code"];
      return accessCodeField?.focus();
    }
    if (accessCodeSend) accessCodeSend.disabled = true;
    fetch("${DRAW_CODE_PATH}", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) })
      .then((response) => response.json().catch(() => ({})).then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (accessCodeSend) accessCodeSend.disabled = false;
        if (ok) return verified();
        if (accessSay) accessSay.textContent = CODE_SAYS[answer.error] ?? ACCESS_SAYS[answer.error] ?? ACCESS_SAYS.failed;
      })
      .catch(() => {
        if (accessCodeSend) accessCodeSend.disabled = false;
        if (accessSay) accessSay.textContent = ACCESS_SAYS.failed;
      });
  };
  accessCodeSend?.addEventListener("click", sendCode);
  accessCodeField?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    sendCode();
  });
  accessEmail?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    sendLink();
  });
  // Each drawing on its way and how it stands, for the one line that says
  // so. A notice (came, failed) holds that line a few seconds first.
  const onTheWay = new Map();
  let noteUntil = 0;
  const report = () => {
    if (!drawSay || Date.now() < noteUntil) return;
    drawSay.textContent = comingSay([...onTheWay.values()], Date.now());
  };
  const note = (say) => {
    if (drawSay) drawSay.textContent = say;
    // Said below the Draw it card: brought into the sheet's view.
    if (say) drawSay?.scrollIntoView({ block: "nearest" });
    noteUntil = say ? Date.now() + 6000 : 0;
  };
  const drawing = (busy, say) => {
    if (drawGo) drawGo.disabled = busy;
    note(say);
    if (!say) report();
  };
  // Put on the screen being written, unless it came after a reload: then
  // it waits in the drawer.
  const keep = (id, alt, depth, put = true) => {
    const url = "${DRAWN_PATH}/" + id + ".webp";
    served[id] = url;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ps-editor__piece";
    const shape = depth ? 'place="bottom" size="full" depth="' + depth + '" enter="rise" keep' : 'size="m" enter="rise"';
    button.dataset.actor = '<!-- .actor: src="' + id + '" alt="' + alt.replace(/["<>]/g, "") + '" ' + shape + ' -->';
    const img = document.createElement("img");
    img.alt = "";
    img.src = url;
    const name = document.createElement("span");
    name.className = "ps-editor__name";
    name.textContent = alt;
    button.title = alt;
    button.append(img, name);
    drawn?.append(button);
    if (drawn) drawn.hidden = false;
    if (put) insert(button.dataset.actor);
  };
  // Drawings on their way, remembered in this browser: a reload, or a tab
  // closed and opened again, still gets them.
  const coming = () => {
    try {
      return stillComing(JSON.parse(localStorage.getItem(PENDING_DRAWINGS) ?? "[]"), Date.now());
    } catch {
      return [];
    }
  };
  const setComing = (list) => {
    try {
      localStorage.setItem(PENDING_DRAWINGS, JSON.stringify(list));
    } catch {}
  };
  const landed = (id) => setComing(coming().filter((other) => other.id !== id));
  // Asks every few seconds while the job is alive: waiting for a turn, then
  // drawing, with the time it has taken since it began.
  const wait = (item, put, started) =>
    new Promise((resolve) => setTimeout(resolve, 3000))
      .then(() => fetch("${DRAW_PATH}/" + item.id, { cache: "no-store" }))
      .then(
        (response) => (response.ok ? response.json() : { status: "failed" }),
        () => ({ status: "offline" }),
      )
      .then((answer) => {
        const settle = (say) => {
          landed(item.id);
          onTheWay.delete(item.id);
          note(say);
          report();
        };
        if (answer.status === "drawn") {
          settle(put ? "" : "Your drawing came: it is in Pictures.");
          return keep(item.id, item.alt, item.depth, put);
        }
        if (answer.status === "failed") return settle(DRAW_SAYS.failed);
        // Past the limit it may still come, so it is not said to be uncounted.
        if (Date.now() - item.at > WAIT_LIMIT_MS) return settle(DRAW_SAYS.stalled);
        const begun = answer.status === "drawing" ? (started ?? Date.now()) : started;
        if (answer.status !== "offline") {
          onTheWay.set(item.id, {
            status: answer.status === "waiting" ? "waiting" : "drawing",
            ahead: answer.ahead,
            since: begun ?? Date.now(),
          });
          report();
        }
        return wait(item, put, begun);
      });
  const ask = () => {
    const prompt = drawPrompt?.value.trim() ?? "";
    if (prompt.length < 3) return drawing(false, DRAW_SAYS.invalid);
    const [kind, depth] = (drawKind?.value ?? "piece").split(" ");
    // Busy only while asking: once it is queued, the next can be described.
    drawing(true, "Asking for your drawing…");
    fetch("${DRAW_PATH}", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prompt, stage: named(), kind, ...(depth ? { depth } : {}) }),
    })
      .then((response) => response.json().then((answer) => ({ ok: response.ok, answer })))
      .then(({ ok, answer }) => {
        if (!ok && answer.error === "email-needed") {
          drawing(false, "");
          return askEmail();
        }
        if (!ok) return drawing(false, DRAW_SAYS[answer.error] ?? DRAW_SAYS.failed);
        const item = { id: answer.id, alt: prompt, ...(depth ? { depth } : {}), at: Date.now() };
        setComing([...coming(), item]);
        if (drawPrompt?.value.trim() === prompt) drawPrompt.value = "";
        onTheWay.set(item.id, { status: "waiting", ahead: 0, since: Date.now() });
        drawing(false, "");
        return wait(item, true);
      })
      .catch(() => drawing(false, DRAW_SAYS.failed));
  };
  drawGo?.addEventListener("click", ask);
  // Drawings asked for before a reload: they land in the drawer.
  const resumed = coming();
  resumed.forEach((item) => {
    onTheWay.set(item.id, { status: "waiting", ahead: 0, since: Date.now() });
    wait(item, false);
  });
  if (resumed.length > 0) note(resumed.length === 1 ? "Your drawing is still on its way." : resumed.length + " drawings are still on their way.");
  // Back from the link: the outline as it was left, and the drawer open.
  const arrived = new URLSearchParams(location.search).get("drawing");
  if (arrived === "ready" || arrived === "expired") {
    history.replaceState(null, "", location.pathname);
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT) ?? "null");
    } catch {}
    const restored = draft && typeof draft.markdown === "string" && draft.markdown.trim() && !text.value.trim();
    if (restored) {
      form.querySelector("[data-starter]")?.remove();
      text.value = draft.markdown;
      if (drawPrompt && typeof draft.prompt === "string") drawPrompt.value = draft.prompt;
      if (drawKind && typeof draft.kind === "string") drawKind.value = draft.kind;
      // An edit goes on: Save still saves over the paperstage it started from.
      if (draft.edit && typeof draft.edit.key === "string" && typeof draft.edit.version === "string") enterEdit(draft.edit);
      play();
      if (drawer?.hidden) toggle?.click();
    }
    // Without a draft the starter stays, and says how the link went.
    const tell = (say) => {
      const starterSay = form.querySelector("[data-starter] [data-starter-status]");
      if (starterSay) starterSay.textContent = say;
    };
    const ready = () => {
      verified();
      if (!restored) tell("You can draw now: Pictures, then Draw it.");
    };
    // A link used before, in a browser that may draw already, is not news.
    if (arrived === "ready") ready();
    else
      fetch("${ACCESS_PATH}", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : { verified: false }))
        .catch(() => ({ verified: false }))
        .then((answer) => {
          if (answer.verified) return ready();
          askEmail("Link expired, send a new one.");
          if (!restored) tell("That link expired. Draw it asks for a new one.");
        });
  }
  drawPrompt?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    ask();
  });
  drawer?.addEventListener("click", (event) => {
    if (event.target.closest("[data-draw]")) return;
    const button = event.target.closest("[data-actor]");
    if (button) (swapping ? swapTo(button.dataset.actor) : insert(button.dataset.actor));
  });`;
