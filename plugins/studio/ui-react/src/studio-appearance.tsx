/** @jsxImportSource react */
import { StudioStatus } from "./studio-status";
import {
  Button,
  ConfirmDialog,
  NativeSelect,
  Textarea,
  useAction,
} from "@brains/app-ui-react";
import {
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
  const { data, isError, refetch } = useQuery({
    queryKey: ["studio", "image-library", "public", offset, limit],
    queryFn: () =>
      api.media.fetchImageLibrary({ offset, limit, publicOnly: true }),
  });
  if (isError)
    return (
      <StudioStatus tone="error" onRetry={() => void refetch()}>
        Could not load public images.
      </StudioStatus>
    );
  if (!data)
    return <StudioStatus tone="busy">Loading public images…</StudioStatus>;
  if (!data.total)
    return (
      <StudioStatus tone="info">
        No public images yet. Add a public image in Library first.
      </StudioStatus>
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
  const saving = useAction();
  const dirty =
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
    saving.clear();
  }
  const save = (): Promise<boolean> =>
    saving.run(
      async () => {
        const response = await api.postJson(
          dashboardAppearancePath,
          draft,
          transport,
        );
        if (response.status === 409)
          return {
            failed:
              "Someone else saved changes. Copy your introduction before reloading to review them.",
          };
        if (response.status === 400)
          return {
            failed:
              "Choose images and records that are still public, or remove them.",
          };
        if (!response.ok) throw new Error("Save failed");
        const saved = dashboardAppearanceViewSchema.parse(
          await response.json(),
        );
        setView(saved);
        setDraft(saved.appearance);
        setPicker(undefined);
        return { done: "Saved to the public Dashboard." };
      },
      {
        // A lost connection or unreadable reply can follow a successful write.
        // Keep the draft and its revision; never retry a public change silently.
        failed: "Could not confirm the save. Your changes are still here.",
      },
    );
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
        aria-label="Dashboard content preview"
        id="appearance-preview"
      >
        <div {...stylex.props(s.bar)}>
          <span {...stylex.props(s.caption)}>Content preview</span>
          <a
            {...stylex.props(base.portal)}
            href={view.href}
            target="_blank"
            rel="noopener noreferrer"
          >
            View published Dashboard ↗
          </a>
        </div>
        <div {...stylex.props(s.card)}>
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
        <fieldset
          disabled={saving.running}
          {...stylex.props(s.group, base.stack)}
        >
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
              <strong>Featured on the overview</strong>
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
        {saving.failure && (
          <StudioStatus tone="error">{saving.failure}</StudioStatus>
        )}
        <div {...stylex.props(s.buttons, s.line)}>
          <Button
            variant="primary"
            disabled={saving.running || !dirty}
            onClick={() => void save()}
          >
            {saving.running ? "Saving…" : "Save appearance"}
          </Button>
          <Button
            variant="ghost"
            disabled={saving.running || !dirty}
            onClick={() => {
              // Whole: what was never published is not in it to overwrite.
              setDraft(view.appearance);
              saving.clear();
              setPicker(undefined);
            }}
          >
            Discard changes
          </Button>
        </div>
        {saving.state.kind === "done" ? (
          <StudioStatus tone="good">{saving.state.said}</StudioStatus>
        ) : dirty && saving.state.kind === "resting" ? (
          <StudioStatus tone="info">Not yet published</StudioStatus>
        ) : null}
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
            {saving.running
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
  const { state, failure, run, forget } = useAction<
    DashboardAppearanceView,
    string
  >();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void run(
      async () => {
        const response = await api.fetch(dashboardAppearancePath, {
          ...transport,
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Load failed");
        return {
          done: dashboardAppearanceViewSchema.parse(await response.json()),
        };
      },
      {
        failed: "Could not load Dashboard appearance.",
      },
    );
    return (): void => {
      controller.abort();
      forget();
    };
  }, [api, run, forget, attempt]);
  return (
    <div {...stylex.props(base.connectionPage, s.page)}>
      <StudioPageHead
        barTitle="Appearance"
        model={{
          access: studioAccessRequirement("admin"),
          title: "Dashboard appearance",
          totals: [],
        }}
        intro="Choose what visitors see on your Dashboard. Colors and fonts follow your site theme, or Rizom’s if you don’t have one."
      />
      {state.kind === "done" ? (
        <AppearanceEditor initial={state.said} />
      ) : failure ? (
        <StudioStatus
          tone="error"
          placement="section"
          onRetry={() => setAttempt((n) => n + 1)}
        >
          {failure}
        </StudioStatus>
      ) : (
        <StudioStatus tone="busy" placement="section">
          Loading appearance…
        </StudioStatus>
      )}
    </div>
  );
}
