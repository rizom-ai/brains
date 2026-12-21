/** @jsxImportSource react */
import {
  Button,
  ConfirmDialog,
  NativeSelect,
  Textarea,
} from "@brains/app-ui-react";
import {
  dashboardAccents,
  dashboardFeatureKinds as features,
  dashboardAppearancePath,
  dashboardAppearanceViewSchema,
  dashboardIntroductionLimit,
  type DashboardAppearance,
  type DashboardAppearanceView,
} from "@brains/contracts/dashboard-appearance";
import { OperatorMasthead } from "@brains/operator-view-react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useEffect, useState, type ReactElement } from "react";
import { STUDIO_THUMBNAIL_WIDTH } from "../../src/studio-thumbnail";
import { useStudioApi } from "./studio-api-context";
import { StudioEntityImage } from "./studio-entity-image";
import { accountStyles as base } from "./studio-account.styles";
import { appearanceStyles as s } from "./studio-appearance.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";

const transport = {
  mode: "same-origin",
  redirect: "error",
  cache: "no-store",
} as const;
const fields = { logoId: "Logo or avatar", coverId: "Cover image" };
type ImageField = keyof typeof fields;
const limit = 12;
const labels = {
  works: "Published work",
  questions: "Published answer",
  topics: "Topic",
  skills: "Skill",
  peers: "Connected Brain",
};

function PublicImages({
  choose,
}: {
  choose: (id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const [offset, setOffset] = useState(0);
  const { data, isError } = useQuery({
    queryKey: ["studio", "image-library", "public", offset, limit],
    queryFn: () => api.fetchImageLibrary({ offset, limit, publicOnly: true }),
  });
  if (isError) return <p role="alert">Could not load public images.</p>;
  if (!data) return <p role="status">Loading public images…</p>;
  if (!data.total)
    return (
      <p role="status">
        No public images yet. Add a public image in Library first.
      </p>
    );
  return (
    <div {...stylex.props(base.stack)}>
      <div {...stylex.props(s.grid)}>
        {data.images.map(({ id, title, alt }) => (
          <button
            type="button"
            key={id}
            {...stylex.props(s.tile)}
            onClick={() => choose(id)}
          >
            <StudioEntityImage
              {...stylex.props(s.thumb)}
              imageId={id}
              alt=""
              thumbnailWidth={STUDIO_THUMBNAIL_WIDTH}
            />
            {title || alt || id}
          </button>
        ))}
      </div>
      {data.total > limit && (
        <div {...stylex.props(s.buttons)}>
          <Button
            disabled={offset === 0}
            onClick={() => setOffset(offset - limit)}
          >
            Previous
          </Button>
          <Button
            disabled={offset + limit >= data.total}
            onClick={() => setOffset(offset + limit)}
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}

function AppearanceEditor({
  initial,
}: {
  initial: DashboardAppearanceView;
}): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState(initial);
  const [draft, setDraft] = useState(initial.appearance);
  const [picker, setPicker] = useState<ImageField>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const dirty =
    draft.accent !== view.appearance.accent ||
    draft.introduction !== view.appearance.introduction ||
    draft.logoId !== view.appearance.logoId ||
    draft.coverId !== view.appearance.coverId ||
    features.some(
      (kind) => draft.featured?.[kind] !== view.appearance.featured?.[kind],
    );
  const blocker = useBlocker({
    shouldBlockFn: () => dirty,
    enableBeforeUnload: dirty,
    withResolver: true,
  });
  function change(patch: Partial<DashboardAppearance>): void {
    setDraft({ ...draft, ...patch });
    setError("");
    setNotice("");
  }
  async function save(): Promise<void> {
    setBusy(true);
    setError("");
    try {
      const response = await api.postJson(
        dashboardAppearancePath,
        draft,
        transport,
      );
      if (response.status === 409) {
        setError(
          "Someone else saved changes. Copy your introduction before reloading to review them.",
        );
        return;
      }
      if (response.status === 400) {
        setError(
          "Choose images and records that are still public, or remove them.",
        );
        return;
      }
      if (!response.ok) throw new Error("Save failed");
      const saved = dashboardAppearanceViewSchema.parse(await response.json());
      setView(saved);
      setDraft(saved.appearance);
      setPicker(undefined);
      setNotice("Saved to the public Dashboard.");
    } catch {
      // A lost connection or unreadable reply can follow a successful write.
      // Keep the draft and its revision; never retry a public change silently.
      setError("Could not confirm the save. Your changes are still here.");
    } finally {
      setBusy(false);
    }
  }
  const preview = (
    id: string | null,
  ): ((className: string) => ReactElement) | undefined =>
    id
      ? (className: string): ReactElement => (
          <StudioEntityImage imageId={id} className={className} alt="" />
        )
      : undefined;
  function imageField(key: ImageField): ReactElement {
    const open = picker === key;
    return (
      <div {...stylex.props(s.line, base.stack)}>
        <div {...stylex.props(s.bar)}>
          <strong>{fields[key]}</strong>
          <div {...stylex.props(s.buttons)}>
            {draft[key] && (
              <Button
                variant="link"
                aria-label={`Remove ${fields[key]}`}
                onClick={() => change({ [key]: null })}
              >
                Remove
              </Button>
            )}
            <Button
              aria-expanded={open}
              aria-label={`${open ? "Close" : draft[key] ? "Change" : "Choose"} ${fields[key]}`}
              onClick={() => setPicker(open ? undefined : key)}
            >
              {open ? "Close" : draft[key] ? "Change" : "Choose"}
            </Button>
          </div>
        </div>
        {open && (
          <PublicImages
            choose={(id) => {
              change({ [key]: id });
              setPicker(undefined);
            }}
          />
        )}
      </div>
    );
  }
  return (
    <div {...stylex.props(s.layout)}>
      <section
        {...stylex.props(s.preview)}
        aria-label="Live Dashboard preview"
        id="appearance-preview"
      >
        <div {...stylex.props(s.bar)}>
          <span {...stylex.props(s.caption)}>Live preview</span>
          <a
            {...stylex.props(base.portal)}
            href={view.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            View published Dashboard ↗
          </a>
        </div>
        <div {...stylex.props(s.card)} data-profile-accent={draft.accent}>
          <OperatorMasthead
            heading="h2"
            title={view.title}
            description={draft.introduction.trim() || view.description}
            avatar={preview(draft.logoId)}
            cover={preview(draft.coverId)}
          />
        </div>
      </section>
      <div {...stylex.props(base.stack)}>
        <fieldset disabled={busy} {...stylex.props(s.group, base.stack)}>
          <fieldset {...stylex.props(s.group)}>
            <legend>
              <strong>Accent</strong> · {draft.accent}
            </legend>
            <div {...stylex.props(s.choices)}>
              {dashboardAccents.map((accent) => (
                <label
                  key={accent}
                  title={accent}
                  data-profile-accent={accent}
                  {...stylex.props(s.option)}
                >
                  <input
                    type="radio"
                    {...stylex.props(s.radio)}
                    name="accent"
                    value={accent}
                    aria-label={accent}
                    checked={draft.accent === accent}
                    onChange={() => change({ accent })}
                  />
                  <span {...stylex.props(s.pigment)} aria-hidden="true">
                    {draft.accent === accent ? "✓" : ""}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div {...stylex.props(base.field)}>
            <div {...stylex.props(s.bar)}>
              <label htmlFor="appearance-intro">
                <strong>Introduction</strong>
              </label>
              <span {...stylex.props(s.caption)}>
                {draft.introduction.length} / {dashboardIntroductionLimit}
              </span>
            </div>
            <Textarea
              id="appearance-intro"
              aria-describedby="intro-help"
              xstyle={s.field}
              maxLength={dashboardIntroductionLimit}
              value={draft.introduction}
              placeholder={
                view.description || "Introduce this Brain to visitors"
              }
              onChange={(event) =>
                change({ introduction: event.currentTarget.value })
              }
            />
            <span {...stylex.props(base.rowDetail)} id="intro-help">
              Leave blank to use the description from your profile.
            </span>
          </div>
          {features.some(
            (kind) => view.choices.length || draft.featured?.[kind],
          ) && (
            <div {...stylex.props(s.line, base.stack)}>
              <strong>Featured on Canopy</strong>
              <span {...stylex.props(base.rowDetail)}>
                Choose what visitors see first. Automatic selections follow your
                public content.
              </span>
              {features.map((kind) => {
                const options = view.choices.filter(
                  (choice) => choice.kind === kind,
                );
                const value = draft.featured?.[kind];
                if (!options.length && !value) return null;
                return (
                  <label key={kind} {...stylex.props(base.stack)}>
                    {labels[kind]}
                    <NativeSelect
                      value={value ?? ""}
                      onChange={(event) => {
                        const featured = { ...draft.featured };
                        if (event.currentTarget.value)
                          featured[kind] = event.currentTarget.value;
                        else delete featured[kind];
                        change({ featured });
                      }}
                    >
                      <option value="">Automatic</option>
                      {value &&
                        !options.some((choice) => choice.id === value) && (
                          <option value={value} disabled>
                            Unavailable — choose another
                          </option>
                        )}
                      {options.map((choice) => (
                        <option value={choice.id} key={choice.id}>
                          {choice.title}
                        </option>
                      ))}
                    </NativeSelect>
                  </label>
                );
              })}
            </div>
          )}
          {imageField("logoId")}
          {imageField("coverId")}
          <span {...stylex.props(base.rowDetail)}>
            Only public Library images are available. The cover is cropped to
            fit each screen.
          </span>
        </fieldset>
        {error && (
          <p role="alert" {...stylex.props(base.feedback, base.feedbackError)}>
            {error}
          </p>
        )}
        <div {...stylex.props(s.buttons, s.line)}>
          <Button
            variant="primary"
            disabled={busy || !dirty}
            onClick={() => void save()}
          >
            {busy ? "Saving…" : "Save appearance"}
          </Button>
          <Button
            variant="ghost"
            disabled={busy || !dirty}
            onClick={() => {
              change(view.appearance);
              setPicker(undefined);
            }}
          >
            Discard changes
          </Button>
        </div>
        <span role="status" {...stylex.props(base.rowDetail)}>
          {notice || (dirty ? "Not yet published" : "")}
        </span>
      </div>
      {blocker.status === "blocked" && (
        <ConfirmDialog
          titleId="appearance-leave"
          title="Leave Appearance?"
          mark="↩"
          cancelLabel="Stay"
          confirmLabel="Leave"
          onCancel={() => blocker.reset()}
          onConfirm={() => blocker.proceed()}
        >
          <p>
            {busy
              ? "Saving is still in progress. Leaving will not cancel it."
              : "Your unpublished changes will be lost."}
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

export default function StudioAppearance(): ReactElement {
  const api = useStudioApi();
  const [view, setView] = useState<DashboardAppearanceView>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void api
      .fetch(dashboardAppearancePath, {
        ...transport,
        signal: controller.signal,
      })
      .then(async (response) => {
        if (!response.ok) throw new Error("Load failed");
        const initial = dashboardAppearanceViewSchema.parse(
          await response.json(),
        );
        if (!controller.signal.aborted) setView(initial);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return (): void => controller.abort();
  }, [api]);
  return (
    <div {...stylex.props(base.connectionPage, headStyles.inset, s.page)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: "Appearance",
          totals: [],
        }}
        intro="Personalise your public Dashboard. Your website and Studio stay the same."
      />
      {view ? (
        <AppearanceEditor initial={view} />
      ) : failed ? (
        <p role="alert">Could not open Appearance. Reload to try again.</p>
      ) : (
        <p role="status">Loading appearance…</p>
      )}
    </div>
  );
}
