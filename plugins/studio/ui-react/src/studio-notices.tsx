/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { useRouter, type RouterHistory } from "@tanstack/react-router";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { noticeStyles } from "./studio-notices.styles";

/** What came of something whose page the person has left. */
export interface StudioNotice {
  message: string;
  link?: { label: string; path: string } | undefined;
}

interface StudioNotices {
  shown: readonly StudioNotice[];
  say: (notice: StudioNotice) => void;
  putAway: (notice: StudioNotice) => void;
  open: (path: string) => void;
}

const nowhere = (): void => undefined;
const StudioNoticeContext = createContext<StudioNotices>({
  shown: [],
  say: nowhere,
  putAway: nowhere,
  open: nowhere,
});

export function StudioNoticeProvider(props: {
  children: ReactNode;
}): ReactElement {
  const history: RouterHistory = useRouter().history;
  const [shown, setShown] = useState<readonly StudioNotice[]>([]);
  // A notice has done its work once the page it links to is open.
  useEffect(
    () =>
      history.subscribe(({ location }) =>
        setShown((held) =>
          held.some(({ link }) => link?.path === location.href)
            ? held.filter(({ link }) => link?.path !== location.href)
            : held,
        ),
      ),
    [history],
  );
  const notices = useMemo(
    (): StudioNotices => ({
      shown,
      say: (notice) => setShown((held) => [...held, notice]),
      putAway: (notice) =>
        setShown((held) => held.filter((other) => other !== notice)),
      open: (path) => history.push(path),
    }),
    [shown, history],
  );
  return (
    <StudioNoticeContext.Provider value={notices}>
      {props.children}
    </StudioNoticeContext.Provider>
  );
}

/** Tells the person something on whatever page they are by then. */
export function useStudioNotice(): StudioNotices["say"] {
  return useContext(StudioNoticeContext).say;
}

/** The notices, under the top bar of every page, until each is put away. */
export function StudioNoticeLines(): ReactElement {
  const { shown, putAway, open } = useContext(StudioNoticeContext);
  return (
    <div
      aria-live="polite"
      data-studio-notices=""
      {...stylex.props(noticeStyles.band)}
    >
      {shown.map((notice, index) => (
        <div key={index} {...stylex.props(noticeStyles.line)}>
          <p {...stylex.props(noticeStyles.message)}>{notice.message}</p>
          <span {...stylex.props(noticeStyles.actions)}>
            {notice.link && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => open(notice.link?.path ?? "")}
              >
                {notice.link.label}
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => putAway(notice)}
            >
              Dismiss
            </Button>
          </span>
        </div>
      ))}
    </div>
  );
}
