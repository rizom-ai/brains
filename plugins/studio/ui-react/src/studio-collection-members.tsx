/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { GROUPING_PAGE_LIMIT } from "../../src/grouping-query";
import { studioEntityPath } from "../../src/studio-paths";
import type { CollectionMembersPage } from "./api";
import { isPlainLinkClick } from "./link-click";
import { useStudioApi } from "./studio-api-context";
import { StudioCollectionPager } from "./studio-collection-controls";
import { collectionMemberStyles as styles } from "./studio-collection-members.styles";
import { editorClassName, editorStyles } from "./studio-editor.styles";
import { libraryStyles } from "./studio-library.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { typographyStyles } from "./studio-typography.styles";
import { entityTitle, formatUpdated, studioPrincipalId } from "./ui-utils";

/** The entries an opened collection holds, each a link that opens it. */
export function CollectionMembersList(props: {
  page: CollectionMembersPage | undefined;
  offset: number;
  onPage: (offset: number) => void;
  retry?: () => void;
  onOpen: (entityId: string, entityType: string) => void;
}): ReactElement {
  const { page, offset, retry } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const move = (by: number): void => {
    heading.current?.focus();
    props.onPage(Math.max(0, offset + by));
  };
  return (
    <section
      data-studio-collection-members=""
      aria-labelledby="studio-collection-members"
      className={editorClassName("", styles.section)}
    >
      <div className={editorClassName("", styles.head)}>
        <h2
          id="studio-collection-members"
          ref={heading}
          tabIndex={-1}
          className={editorClassName("", typographyStyles.eyebrow)}
        >
          Members
        </h2>
        {!retry && (
          <span role="status" className={editorClassName("", styles.count)}>
            {page
              ? page.total
                ? page.label
                : `${page.label} yet.`
              : "Loading members…"}
          </span>
        )}
      </div>
      {retry && (
        <p role="alert">
          Could not load members.{" "}
          <Button type="button" onClick={retry}>
            Retry
          </Button>
        </p>
      )}
      {page?.entities.map((entity, index) => (
        <a
          key={JSON.stringify([entity.entityType, entity.id])}
          href={studioEntityPath(
            getStudioRouterBasePath(),
            entity.entityType,
            entity.id,
          )}
          data-studio-record=""
          className={editorClassName(
            "",
            libraryStyles.row,
            libraryStyles.recordLink,
            editorStyles.listingRow,
          )}
          onClick={(event) => {
            if (!isPlainLinkClick(event)) return;
            event.preventDefault();
            props.onOpen(entity.id, entity.entityType);
          }}
        >
          <span className={editorClassName("", libraryStyles.index)}>
            {String(offset + index + 1).padStart(2, "0")}
          </span>
          <span
            className={editorClassName("", libraryStyles.title)}
            title={entity.id}
          >
            {entityTitle(entity, entity.path?.at(-1))}
          </span>
          <time
            className={editorClassName("", libraryStyles.updated)}
            dateTime={entity.updated}
          >
            {formatUpdated(entity.updated)}
          </time>
        </a>
      ))}
      {page && (
        <StudioCollectionPager
          label="Collection members"
          offset={offset}
          count={page.entities.length}
          total={page.total}
          loading={false}
          hasNext={offset + GROUPING_PAGE_LIMIT < page.total}
          onPrevious={() => move(-GROUPING_PAGE_LIMIT)}
          onNext={() => move(GROUPING_PAGE_LIMIT)}
        />
      )}
    </section>
  );
}

/** The editor mounts a fresh list for each principal and collection. */
export function StudioCollectionMembers(props: {
  entityType: string;
  entityId: string;
  onOpen: (entityId: string, entityType: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const [offset, setOffset] = useState(0);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: [
      "studio",
      "collection-members",
      props.entityType,
      props.entityId,
      studioPrincipalId(),
      offset,
    ],
    queryFn: ({ signal }) =>
      api.fetchCollectionMembers(
        props.entityType,
        props.entityId,
        offset,
        signal,
      ),
  });
  // A deletion can remove the last page between reads.
  const last = data
    ? Math.floor(Math.max(0, data.total - 1) / GROUPING_PAGE_LIMIT) *
      GROUPING_PAGE_LIMIT
    : offset;
  useEffect(() => {
    if (!isError && !isFetching && offset > last) setOffset(last);
  }, [offset, last, isError, isFetching]);
  return (
    <CollectionMembersList
      page={isError || offset > last ? undefined : data}
      offset={offset}
      onPage={setOffset}
      onOpen={props.onOpen}
      {...(isError && { retry: () => void refetch() })}
    />
  );
}
