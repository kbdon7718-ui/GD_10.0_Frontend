import { Moon, Sun } from "lucide-react";

import { Button } from "./ui/button";
import { useTheme } from "../utils/themeContext";

/**
 * ThemeToggle (Task 9.2, Req 1.4 / 1.6)
 * ----------------------------------------------------------------------------
 * Icon-only button that flips between light and dark themes. Intended to be
 * placed in the shared header (RoleLayout, task 9.3). Renders a Sun icon in
 * dark mode (click -> go light) and a Moon icon in light mode (click -> go
 * dark), and always carries an accessible name describing the action.
 */
export function ThemeToggle({ className, ...props }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={className}
      {...props}
    >
      {isDark ? (
        <Sun className="size-4" aria-hidden="true" />
      ) : (
        <Moon className="size-4" aria-hidden="true" />
      )}
    </Button>
  );
}

export default ThemeToggle;
