/**
 * The pledge form on /support, sent through the brain's contact form. That
 * form takes a name, an email and a message, with the token its own page
 * issues: who the visitor writes for and their fund or organization go in
 * as the first lines of the message. Without this script the form stays
 * closed and the link to /contact stands in its place.
 */
(() => {
  const form = document.getElementById("pledge-form");
  if (!form) return;
  const within = form.parentElement;
  const error = form.querySelector(".sup-pledge__error");
  const notice = within.querySelector(".sup-pledge__notice");
  const submit = form.querySelector("button");
  const labelOf = (name) =>
    form.querySelector(`label[for="pledge-${name}"]`).textContent;
  let token;
  within.querySelector(".sup-pledge__fallback").hidden = true;
  form.hidden = false;
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const data = new FormData(form);
    const value = (name) => String(data.get(name) ?? "").trim();
    const body = new URLSearchParams({
      name: value("name"),
      email: value("email"),
      message: [
        [
          form.dataset.topic,
          ...["kind", "organization"]
            .filter((name) => value(name))
            .map((name) => `${labelOf(name)}: ${value(name)}`),
        ].join("\n"),
        value("message"),
      ]
        .filter(Boolean)
        .join("\n\n"),
      website: value("website"),
    });
    error.hidden = true;
    submit.disabled = true;
    try {
      const signal = AbortSignal.timeout(20000);
      if (!token) {
        const page = await fetch(form.action, {
          mode: "same-origin",
          signal,
          cache: "no-store",
        });
        if (!page.ok) throw new Error();
        token = new DOMParser()
          .parseFromString(await page.text(), "text/html")
          .querySelector('form[action^="/contact"] input[name="token"]')?.value;
        if (!token) throw new Error();
      }
      body.set("token", token);
      const response = await fetch(form.action, {
        method: "POST",
        mode: "same-origin",
        signal,
        body,
      });
      // Keep the token on an interrupted POST: the forms engine deduplicates retries.
      if (response.status === 409) token = undefined;
      const url = new URL(response.url);
      if (
        !response.ok ||
        !response.redirected ||
        url.pathname !== "/contact/thanks" ||
        url.searchParams.get("sent") !== "1"
      )
        throw new Error();
      token = undefined;
      form.reset();
      form.hidden = true;
      notice.hidden = false;
      notice.focus();
    } catch {
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  };
})();
