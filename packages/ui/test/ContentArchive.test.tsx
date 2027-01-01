import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ContentArchive } from "../src/ContentArchive";
import { Pagination } from "../src/Pagination";

const items = ["2026-06-01", "2026-03-01", "2025-07-01", "2025-02-01"].map(
  (date) => ({ id: date, date, title: date, url: `/entries/${date}` }),
);

test("the featured entry introduces its year and later years show their own counts", () => {
  const html = renderToStaticMarkup(
    <ContentArchive label="Notes" items={items} />,
  );
  expect(html).toContain('aria-label="Latest"');
  expect(html.match(/· finished/g)).toHaveLength(1);
  expect(html).toContain("2 notes · finished");
});

test("the archive and page links agree on the first page and the next page", () => {
  const pagination = {
    currentPage: 2,
    totalPages: 3,
    pageSize: 4,
    totalItems: 12,
  };
  const archive = renderToStaticMarkup(
    <ContentArchive
      label="Posts"
      items={items}
      pagination={pagination}
      baseUrl="/posts/"
    />,
  );
  const links = renderToStaticMarkup(
    <Pagination {...pagination} baseUrl="/posts/" />,
  );
  expect(archive).not.toContain('aria-label="Latest"');
  expect(archive.match(/2 posts · finished/g)).toHaveLength(2);
  for (const html of [archive, links]) {
    expect(html).toContain('href="/posts/"');
    expect(html).toContain('href="/posts/page/3"');
  }
});
