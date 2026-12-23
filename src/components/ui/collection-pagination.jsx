import { useEffect, useMemo, useState } from "react";

import { Button } from "./button";

export const LARGE_LIST_PAGE_SIZE = 50;

export function usePaginatedItems(items, options = {}) {
  const { pageSize = LARGE_LIST_PAGE_SIZE, resetKey } = options;
  const source = Array.isArray(items) ? items : [];
  const safePageSize = Math.max(1, Number(pageSize) || LARGE_LIST_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(source.length / safePageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey, safePageSize]);

  useEffect(() => {
    setPage((current) => Math.min(Math.max(1, current), pageCount));
  }, [pageCount]);

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * safePageSize;
    return source.slice(start, start + safePageSize);
  }, [page, safePageSize, source]);

  return {
    paginatedItems,
    paginationProps: {
      itemCount: source.length,
      page,
      pageCount,
      pageSize: safePageSize,
      onPageChange: setPage,
    },
  };
}

export function CollectionPagination({
  itemCount,
  page,
  pageCount,
  pageSize = LARGE_LIST_PAGE_SIZE,
  onPageChange,
  label = "Records",
  className = "",
}) {
  if (itemCount <= pageSize) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(itemCount, page * pageSize);

  return (
    <nav
      aria-label={`${label} pagination`}
      className={`collection-pagination mt-4 border-t border-border pt-3 ${className}`}
    >
      <p className="collection-pagination__status text-sm text-muted-foreground" aria-live="polite">
        {first}–{last} of {itemCount} · Page {page} of {pageCount}
      </p>
      <div className="collection-pagination__actions">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          aria-label={`Previous ${label} page`}
        >
          Previous
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={page >= pageCount}
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
          aria-label={`Next ${label} page`}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
