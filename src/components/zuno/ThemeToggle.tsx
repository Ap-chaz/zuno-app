import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

/**
 * Route prefixes where dark mode is allowed at all. Everywhere else (the
 * public marketing site, auth screens, /share, /help) is light-only —
 * see isDashboardRoute() / ThemeRouteSync in __root.tsx.
 */
export const DASHBOARD_THEME_PREFIXES = ["/app", "/seller", "/admin"];

export function isDashboardRoute(pathname: string): boolean {
  return DASHBOARD_THEME_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function getInitial(): Theme {
  if (typeof window === "undefined") return "light";
  // Light like the website, unless the person has switched to dark.
  return window.localStorage.getItem("zuno-theme") === "dark" ? "dark" : "light";
}

function getInitialFromDom(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * Theme is only ever toggleable inside the dashboard (buyer app, seller,
 * admin). This hook still just reflects/writes the shared `dark` class +
 * `zuno-theme` localStorage key — route enforcement (forcing light outside
 * the dashboard) lives in ThemeRouteSync in __root.tsx.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getInitialFromDom);

  useEffect(() => {
    const initial = getInitial();
    setTheme(initial);
    document.documentElement.classList.toggle("dark", initial === "dark");
  }, []);

  const toggle = () => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      window.localStorage.setItem("zuno-theme", next);
      return next;
    });
  };

  return { theme, toggle };
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className={`grid h-11 w-11 place-items-center rounded-full bg-surface-2 text-foreground transition-colors hover:opacity-80 ${className}`}
    >
      {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
    </button>
  );
}
