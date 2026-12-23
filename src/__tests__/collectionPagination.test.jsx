import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  CollectionPagination,
  LARGE_LIST_PAGE_SIZE,
  usePaginatedItems,
} from "../components/ui/collection-pagination";

function LargeList({ items }) {
  const { paginatedItems, paginationProps } = usePaginatedItems(items);
  return (
    <>
      <ul>{paginatedItems.map((item) => <li key={item}>Record {item}</li>)}</ul>
      <CollectionPagination {...paginationProps} label="Test records" />
    </>
  );
}

describe("large-list pagination", () => {
  it("keeps rendered records bounded and exposes accessible page controls", () => {
    render(<LargeList items={Array.from({ length: 205 }, (_, index) => index + 1)} />);

    expect(screen.getAllByRole("listitem")).toHaveLength(LARGE_LIST_PAGE_SIZE);
    expect(screen.getByText("1–50 of 205 · Page 1 of 5")).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Next Test records page" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(LARGE_LIST_PAGE_SIZE);
    expect(screen.getByText("51–100 of 205 · Page 2 of 5")).not.toBeNull();
  });

  it("does not add controls to a collection that already fits", () => {
    render(<LargeList items={[1, 2, 3]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("navigation", { name: "Test records pagination" })).toBeNull();
  });
});
