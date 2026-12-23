import { useCallback } from "react";
import {
  ThemeProvider as NextThemesProvider,
  useTheme as useNextTheme,
} from "next-themes";

export const STORAGE_KEY = "gd-theme";

/**
 * App theme provider backed by next-themes. A saved light/dark choice wins;
 * otherwise the operating-system preference is followed automatically.
 * `attribute="class"` applies the resolved dark theme as `.dark` on <html>,
 * activating the consolidated token overrides in globals.css.
 */
export function ThemeProvider({ children, ...props }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      themes={["light", "dark"]}
      storageKey={STORAGE_KEY}
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}

export function useTheme() {
  const themeState = useNextTheme();
  const { theme, resolvedTheme, systemTheme, setTheme } = themeState;
  const activeTheme =
    resolvedTheme ?? (theme === "system" ? systemTheme : theme) ?? "light";

  const toggleTheme = useCallback(() => {
    setTheme(activeTheme === "dark" ? "light" : "dark");
  }, [activeTheme, setTheme]);

  return {
    ...themeState,
    theme: activeTheme,
    preference: theme,
    resolvedTheme: activeTheme,
    toggleTheme,
  };
}
