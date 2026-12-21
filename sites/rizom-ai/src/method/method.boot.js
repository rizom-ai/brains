/** Progressive enhancement for /method, /hubs, /challenge and the pledge on /support. All copy comes from the rendered sections. */
(() => {
  const byId = (id) => document.getElementById(id);
  const stacked = matchMedia("(max-width: 55rem)");

  function bindPlate(plate) {
    const views = [...plate.querySelectorAll("[data-view]")];
    const lenses = [...document.querySelectorAll(".study .lens")];
    const short = matchMedia("(max-width: 55rem) and (height < 40rem)");
    let current = 0;
    function show(index) {
      current = index;
      byId("number").textContent = `FIG. 0${index + 1}`;
      byId("description").textContent = views[index].dataset.view;
      views.forEach((view, i) => view.classList.toggle("active", index === i));
      lenses.forEach((button, i) =>
        button.setAttribute("aria-pressed", index === i + 1),
      );
    }
    plate.querySelector(".controls").hidden = false;
    byId("prev").onclick = () =>
      show((current + views.length - 1) % views.length);
    byId("next").onclick = () => show((current + 1) % views.length);
    lenses.forEach((button, i) => {
      button.disabled = false;
      button.onclick = () => {
        show(i + 1);
        if (short.matches) plate.scrollIntoView({ block: "center" });
      };
    });
    // Leave a manual selection alone until the next dimension passes the reading line.
    let reading = 0;
    function follow() {
      if (short.matches) return;
      const line = innerHeight * (stacked.matches ? 0.75 : 0.58);
      const next = lenses.filter(
        (button) => button.getBoundingClientRect().top < line,
      ).length;
      if (next !== reading) {
        reading = next;
        show(next);
      }
    }
    addEventListener("scroll", follow, { passive: true });
    addEventListener("resize", follow);
    follow();
  }

  function bindCheck(form) {
    const steps = [...form.querySelectorAll("[data-dimension]")];
    const title = byId("check-title");
    const context = byId("context");
    const advance = byId("advance");
    const heading = title.textContent;
    const intro = context.textContent;
    const next = advance.textContent;
    const dimension = byId("dimension");
    const fields = [...form.querySelectorAll("fieldset")];
    const selected = (field) => field.querySelector("input:checked");
    const arms = [...document.querySelectorAll(".answer-map .arm")];
    let step = 0;

    byId("check").hidden = false;
    document.querySelector('.study a[href="#exercise"]').hidden = false;
    arms.forEach((arm) => {
      const path = arm.querySelector("path");
      const mid = path.getPointAtLength(path.getTotalLength() / 2);
      const symbol = arm.querySelector(".symbol");
      symbol.setAttribute("x", mid.x);
      symbol.setAttribute("y", mid.y + 12);
    });
    function updateMap() {
      arms.forEach((arm, i) => {
        const choice = selected(fields[i])?.value ?? "";
        arm.dataset.choice = choice;
        arm.classList.toggle("active", Math.floor(i / 2) === step);
        arm.querySelector(".symbol").textContent =
          choice === "no" ? "×" : choice === "unsure" ? "?" : "";
      });
    }
    function profile() {
      document.querySelectorAll("#findings .finding").forEach((finding, i) => {
        const pair = [...steps[i].querySelectorAll("fieldset")];
        finding.querySelectorAll(".reading span").forEach((slot, j) => {
          const field = pair[j];
          const label = selected(field).closest("label").textContent;
          slot.textContent = `${i * 2 + j + 1}. ${field.dataset.label}: ${label}`;
        });
        // Recommend one action. Uncertainty prompts a question, never a negative score.
        const choices = pair.map((field) => selected(field).value);
        const priority = ["no", "partly", "unsure"].find((value) =>
          choices.includes(value),
        );
        const focus = pair[choices.indexOf(priority)];
        let advice = finding.dataset.strength;
        if (focus) {
          const { inquiry, finding: observation, action } = focus.dataset;
          advice = `${priority === "unsure" ? inquiry : observation} ${action}`;
        }
        finding.querySelector(".advice").textContent = advice;
      });
    }
    function show(index, initial = false) {
      step = index;
      const complete = step === steps.length;
      form.hidden = complete;
      byId("profile").hidden = !complete;
      byId("handoff").hidden = !complete;
      title.textContent = complete ? title.dataset.profile : heading;
      context.textContent = complete ? context.dataset.profile : intro;
      steps.forEach((group, i) => {
        group.hidden = i !== step;
        group.querySelectorAll("fieldset").forEach((field) => {
          field.disabled = group.hidden;
        });
      });
      if (complete) profile();
      else {
        dimension.textContent = steps[step].dataset.dimension;
        byId("position").textContent = step + 1;
        form
          .querySelectorAll(".progress span")
          .forEach((part, i) => part.classList.toggle("visited", i <= step));
        byId("back").hidden = step === 0;
        advance.textContent =
          step === steps.length - 1 ? advance.dataset.finish : next;
      }
      updateMap();
      if (!initial) {
        (complete ? title : dimension).focus({ preventScroll: true });
        const start =
          !complete && stacked.matches && innerHeight < 740
            ? form
            : byId("exercise");
        start.scrollIntoView({ behavior: "instant" });
      }
    }
    form.onchange = updateMap;
    form.onsubmit = (event) => {
      event.preventDefault();
      show(step + 1);
    };
    byId("back").onclick = () => show(step - 1);
    byId("review").onclick = () => show(0);
    byId("restart").onclick = () => {
      form.reset();
      byId("introduction").reset();
      byId("findings")
        .querySelectorAll(".reading span,.advice")
        .forEach((node) => {
          node.textContent = "";
        });
      show(0);
    };
    show(0, true);
  }

  // /contact is the Foundation's existing @brains/forms target. Its page issues
  // a per-visitor token; never put a token in a static build or fetch one for a quiz.
  function bindContact(form) {
    const error = form.querySelector(".form__error");
    const submit = form.querySelector("button");
    const notice = form.parentElement.querySelector(".form__notice");
    // The check's own controls, on a page that has a check.
    const controls = ["restart", "review"].map(byId).filter(Boolean);
    const lock = (locked) =>
      controls.forEach((control) => {
        control.disabled = locked;
      });
    let token;
    // A form that needs this script is hidden until it runs.
    form.hidden = false;
    form.onreset = () => {
      token = undefined;
      notice.hidden = true;
      form.hidden = false;
      error.hidden = true;
    };
    form.onsubmit = async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      const body = new URLSearchParams(new FormData(form));
      // A contact request keeps a name, an address and a message: the
      // form's topic and any other answer lead the message, each answer
      // under its label, and what was left empty is left out.
      const lead = [
        form.dataset.topic,
        ...[...form.querySelectorAll("[data-lead]")].map((field) => {
          const answer = String(body.get(field.name) ?? "").trim();
          body.delete(field.name);
          return answer && `${field.dataset.lead}: ${answer}`;
        }),
      ].filter(Boolean);
      if (lead.length)
        body.set(
          "message",
          [lead.join("\n"), String(body.get("message") ?? "").trim()]
            .filter(Boolean)
            .join("\n\n"),
        );
      error.hidden = true;
      submit.disabled = true;
      lock(true);
      try {
        // A stalled connection must not leave the review/reset controls locked.
        const signal = AbortSignal.timeout(20000);
        if (!token) {
          const page = await fetch(form.action, {
            mode: "same-origin",
            signal,
            cache: "no-store",
          });
          if (!page.ok) throw new Error();
          const doc = new DOMParser().parseFromString(
            await page.text(),
            "text/html",
          );
          token = doc.querySelector(
            'form[action^="/contact"] input[name="token"]',
          )?.value;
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
        form.reset();
        form.hidden = true;
        notice.hidden = false;
        notice.focus();
      } catch {
        error.hidden = false;
      } finally {
        submit.disabled = false;
        lock(false);
      }
    };
  }

  if (byId("figure")) bindPlate(byId("figure"));
  document.querySelectorAll('form[action="/contact"]').forEach(bindContact);
  if (byId("test")) bindCheck(byId("test"));
})();
