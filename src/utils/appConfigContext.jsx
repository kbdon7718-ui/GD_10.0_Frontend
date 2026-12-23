import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { getAppScope, setAppScope as configureAppScope } from "../config/appConfig";

const AppConfigContext = createContext(null);

export function AppConfigProvider({ children, initialScope }) {
  const [scope, setScopeState] = useState(() =>
    configureAppScope({ ...getAppScope(), ...(initialScope || {}) })
  );

  const setScope = useCallback((next, options = { persist: true }) => {
    setScopeState((previous) => {
      const patch = typeof next === "function" ? next(previous) : next;
      return configureAppScope({ ...previous, ...(patch || {}) }, options);
    });
  }, []);

  const value = useMemo(() => ({
    ...scope,
    companyId: scope.company_id,
    godownId: scope.godown_id,
    scope,
    setScope,
  }), [scope, setScope]);

  return <AppConfigContext.Provider value={value}>{children}</AppConfigContext.Provider>;
}

export function useAppConfig() {
  const value = useContext(AppConfigContext);
  if (!value) throw new Error("useAppConfig must be used within AppConfigProvider");
  return value;
}

export { AppConfigContext };