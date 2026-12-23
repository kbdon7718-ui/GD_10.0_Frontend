// useApiResource — the loading/error/data/refetch hook that pairs the API_Client
// with the shared LoadingState / EmptyState / ErrorState components.
//
// See design "API Client Layer -> Loading/success/empty conventions" (Req 3.3,
// 3.4, 3.6, 14.2):
//   - `useApiResource(fetcher)` wraps an async fetch function and exposes
//     { data, loading, error, refetch } so a Business_Section can render a
//     LoadingState while in flight, an ErrorState (with `refetch` as onRetry) on
//     failure, and an EmptyState / content on success.
//   - `useApiMutation(mutationFn)` is the mutation-helper pattern: on a
//     successful write it shows a success toast (sonner) and calls the
//     pageRefreshContext `refresh()` so the affected data view reloads; on
//     failure it surfaces an error toast with the normalized message.
//
// The hooks are UI-framework code (React) but make no assumption about the
// concrete fetch function, so any per-domain API wrapper (task 7.7) can be used.

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { usePageRefresh } from "./pageRefreshContext";

/**
 * Access pageRefresh without requiring the provider. `usePageRefresh` always
 * calls `useContext` (so the Rules of Hooks are satisfied) and only throws when
 * no provider is mounted; we treat that as a no-op refresh so the mutation
 * helper is safe to use in isolation (and in tests) without a PageRefreshProvider.
 */
function useSafePageRefresh() {
  try {
    return usePageRefresh();
  } catch (_e) {
    return { refresh: () => {}, setRefreshHandler: () => {}, hasHandler: false };
  }
}

/**
 * Resolve a human-readable message from an unknown error/value.
 * @param {*} err
 * @param {string} fallback
 * @returns {string}
 */
function messageFromError(err, fallback) {
  if (typeof err === "string" && err.trim()) return err;
  if (err && typeof err.message === "string" && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

/**
 * Wrap an async fetch function and track its loading/error/data lifecycle.
 *
 * States over time:
 *   - pending      -> `loading` is true, `error` is null
 *   - resolved     -> `data` holds the value, `loading` false, `error` null
 *   - rejected     -> `error` holds the thrown value, `loading` false
 *   - `refetch()`  -> re-invokes the fetcher and repeats the cycle
 *
 * @template T
 * @param {(...args: any[]) => Promise<T>} fetcher - Async loader (e.g. an API wrapper).
 * @param {object} [options]
 * @param {boolean} [options.immediate=true] - Fetch on mount.
 * @param {any[]} [options.deps=[]] - Extra deps that re-trigger the immediate fetch.
 * @param {(err: any) => void} [options.onError] - Optional error side-effect.
 * @returns {{ data: T|null, loading: boolean, error: any, refetch: (...args:any[])=>Promise<T>, setData: Function }}
 */
export function useApiResource(fetcher, options = {}) {
  const { immediate = true, deps = [], onError } = options;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(immediate));
  const [error, setError] = useState(null);

  // Keep the latest fetcher without forcing `refetch` to change identity.
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  // Avoid setting state after unmount.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refetch = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetcherRef.current(...args);
        if (mountedRef.current) setData(result);
        return result;
      } catch (err) {
        if (mountedRef.current) setError(err);
        if (typeof onError === "function") onError(err);
        throw err;
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [onError]
  );

  useEffect(() => {
    if (immediate) {
      // Swallow rejection here — the error is already captured in state.
      refetch().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, refetch, setData };
}

/**
 * Mutation-helper pattern: run an async write and, on success, show a success
 * toast and refresh the affected data view via pageRefreshContext; on failure,
 * show an error toast carrying the normalized (server-provided) message.
 *
 * @template T
 * @param {(...args: any[]) => Promise<T>} mutationFn - Async write (e.g. createExpense).
 * @param {object} [options]
 * @param {string|((result:T, ...args:any[])=>string)} [options.successMessage="Saved successfully"]
 * @param {string|((err:any)=>string)} [options.errorMessage] - Override for the error toast.
 * @param {boolean} [options.refreshOnSuccess=true] - Call pageRefresh.refresh() after success.
 * @param {(result:T, ...args:any[]) => void} [options.onSuccess]
 * @param {(err:any) => void} [options.onError]
 * @returns {{ mutate: (...args:any[])=>Promise<T>, loading: boolean, error: any }}
 */
export function useApiMutation(mutationFn, options = {}) {
  const {
    successMessage = "Saved successfully",
    errorMessage,
    refreshOnSuccess = true,
    onSuccess,
    onError,
  } = options;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const { refresh } = useSafePageRefresh();

  const mutationRef = useRef(mutationFn);
  mutationRef.current = mutationFn;

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const mutate = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const result = await mutationRef.current(...args);

        const msg =
          typeof successMessage === "function"
            ? successMessage(result, ...args)
            : successMessage;
        if (msg) toast.success(msg);

        if (refreshOnSuccess) refresh();
        if (typeof onSuccess === "function") onSuccess(result, ...args);

        return result;
      } catch (err) {
        if (mountedRef.current) setError(err);

        const msg =
          typeof errorMessage === "function"
            ? errorMessage(err)
            : errorMessage ||
              messageFromError(err, "Something went wrong. Please try again.");
        if (msg) toast.error(msg);

        if (typeof onError === "function") onError(err);
        throw err;
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [successMessage, errorMessage, refreshOnSuccess, onSuccess, onError, refresh]
  );

  return { mutate, loading, error };
}

export default useApiResource;
