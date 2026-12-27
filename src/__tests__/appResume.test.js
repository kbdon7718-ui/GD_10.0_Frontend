import { installResumeGuards, isChunkLoadError, reloadOnce } from "../utils/appResume";

function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}

describe("reloadOnce", () => {
  test("reloads once, then refuses for 20 seconds so it can never loop", () => {
    const storage = memoryStorage();
    const reload = vi.fn();
    let now = 1_000_000;
    expect(reloadOnce("x", { storage, reload, now: () => now })).toBe(true);
    now += 5000;
    expect(reloadOnce("x", { storage, reload, now: () => now })).toBe(false);
    now += 20_000;
    expect(reloadOnce("x", { storage, reload, now: () => now })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

describe("isChunkLoadError", () => {
  test("recognises a code file that failed to load, in the wording of each browser", () => {
    expect(isChunkLoadError(new Error("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isChunkLoadError(new Error("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new Error("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError("Loading chunk 12 failed.")).toBe(true);
    expect(isChunkLoadError({ name: "ChunkLoadError", message: "x" })).toBe(true);
    expect(isChunkLoadError(new Error("Cannot read properties of undefined"))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe("installResumeGuards", () => {
  function fakeEnv() {
    const handlers = { win: {}, doc: {} };
    const win = {
      addEventListener: (name, fn) => (handlers.win[name] = fn),
      setTimeout: (fn) => fn(), // run the delayed check immediately
    };
    const doc = {
      visibilityState: "visible",
      children: 0,
      addEventListener: (name, fn) => (handlers.doc[name] = fn),
      getElementById: () => ({ childElementCount: doc.children }),
    };
    return { handlers, win, doc };
  }

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  test("a failed code-file load reloads the page", () => {
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, configurable: true, writable: true });
    const { handlers, win, doc } = fakeEnv();
    installResumeGuards({ win, doc });
    const prevent = vi.fn();
    handlers.win["vite:preloadError"]({ preventDefault: prevent });
    expect(prevent).toHaveBeenCalled();
    expect(reload).toHaveBeenCalledTimes(1);
    // a second failure right after does not reload again (no reload loop)
    handlers.win.unhandledrejection({ reason: new Error("Failed to fetch dynamically imported module") });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("coming back to the app with an empty screen reloads it; with content it does not", () => {
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, configurable: true, writable: true });
    const { handlers, win, doc } = fakeEnv();
    installResumeGuards({ win, doc });

    doc.children = 3;
    handlers.doc.visibilitychange();
    expect(reload).not.toHaveBeenCalled();

    doc.children = 0;
    handlers.doc.visibilitychange();
    expect(reload).toHaveBeenCalledTimes(1);

    // hidden pages are never checked
    window.sessionStorage.clear();
    doc.visibilityState = "hidden";
    handlers.doc.visibilitychange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("only a page restored from the back/forward cache is checked on pageshow", () => {
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, configurable: true, writable: true });
    const { handlers, win, doc } = fakeEnv();
    installResumeGuards({ win, doc });
    doc.children = 0;
    handlers.win.pageshow({ persisted: false });
    expect(reload).not.toHaveBeenCalled();
    handlers.win.pageshow({ persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});