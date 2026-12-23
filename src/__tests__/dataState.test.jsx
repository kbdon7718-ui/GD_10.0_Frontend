import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, renderHook, act, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import React from "react";

// Mock sonner so the mutation helper's toast calls are observable and don't
// require a mounted <Toaster/>.
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));
import { toast } from "sonner";

import { LoadingState } from "../components/ui/loading-state.jsx";
import { EmptyState } from "../components/ui/empty-state.jsx";
import { ErrorState } from "../components/ui/error-state.jsx";
import { useApiResource, useApiMutation } from "../utils/useApiResource.js";
import { PageRefreshProvider, usePageRefresh } from "../utils/pageRefreshContext.jsx";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("shared data-state components", () => {
  it("renders accessible loading, empty, and retryable error states", async () => {
    const onRetry = vi.fn();
    render(
      <>
        <LoadingState label="Loading expenses" />
        <EmptyState
          title="No expenses"
          message="Add your first expense to get started"
          action={<button type="button">Add expense</button>}
        />
        <ErrorState error={new Error("Network down")} onRetry={onRetry} />
      </>
    );

    expect(screen.getByText("Loading expenses").closest('[role="status"]'))
      .toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Loading expenses")).toBeInTheDocument();
    expect(screen.getByText("No expenses")).toBeInTheDocument();
    expect(screen.getByText("Add your first expense to get started")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add expense" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Network down");

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// useApiResource (Req 3.3, 3.4)
// ---------------------------------------------------------------------------
describe("useApiResource", () => {
  it("starts in the loading state then resolves with data", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true });
    const { result } = renderHook(() => useApiResource(fetcher));

    // Immediately after mount the hook is loading.
    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBeNull();

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toEqual({ ok: true });
    expect(result.current.error).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("captures a thrown error and clears loading", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("nope"));
    const { result } = renderHook(() => useApiResource(fetcher));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error.message).toBe("nope");
    expect(result.current.data).toBeNull();
  });

  it("does not fetch on mount when immediate is false and refetch loads data", async () => {
    const fetcher = vi.fn().mockResolvedValue([1, 2, 3]);
    const { result } = renderHook(() =>
      useApiResource(fetcher, { immediate: false })
    );

    expect(result.current.loading).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.refetch();
    });

    expect(result.current.data).toEqual([1, 2, 3]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

// ---------------------------------------------------------------------------
// useApiMutation (Req 14.2) — success toast + pageRefresh.refresh(), error toast
// ---------------------------------------------------------------------------
describe("useApiMutation", () => {
  it("shows a success toast and calls pageRefresh.refresh() on success", async () => {
    const refreshSpy = vi.fn();

    // Provider wrapper that registers a refresh handler so refresh() is wired.
    function RegisterRefresh({ children }) {
      const { setRefreshHandler } = usePageRefresh();
      React.useEffect(() => {
        setRefreshHandler(refreshSpy);
      }, [setRefreshHandler]);
      return children;
    }
    const wrapper = ({ children }) => (
      <PageRefreshProvider>
        <RegisterRefresh>{children}</RegisterRefresh>
      </PageRefreshProvider>
    );

    const mutationFn = vi.fn().mockResolvedValue({ id: 1 });
    const { result } = renderHook(
      () => useApiMutation(mutationFn, { successMessage: "Created" }),
      { wrapper }
    );

    await act(async () => {
      await result.current.mutate({ amount: 5 });
    });

    expect(mutationFn).toHaveBeenCalledWith({ amount: 5 });
    expect(toast.success).toHaveBeenCalledWith("Created");
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBeNull();
  });

  it("shows an error toast with the normalized message on failure", async () => {
    const wrapper = ({ children }) => (
      <PageRefreshProvider>{children}</PageRefreshProvider>
    );
    const mutationFn = vi.fn().mockRejectedValue(new Error("save failed"));
    const { result } = renderHook(() => useApiMutation(mutationFn), {
      wrapper,
    });

    await act(async () => {
      await expect(result.current.mutate()).rejects.toThrow("save failed");
    });

    expect(toast.error).toHaveBeenCalledWith("save failed");
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.error).toBeInstanceOf(Error);
  });
});
