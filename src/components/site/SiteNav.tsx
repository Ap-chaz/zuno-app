import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/zuno/Logo";

const links = [
  { to: "/how-it-works", label: "How it works" },
  { to: "/security", label: "Security" },
  { to: "/pricing", label: "Pricing" },
  { to: "/for-buyers", label: "For buyers" },
  { to: "/for-sellers", label: "For sellers" },
  { to: "/developers", label: "Developers" },
  { to: "/about", label: "About" },
] as const;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/** Pages that open on a dark panel, so the first paint already has white menu text. */
const DARK_TOP = [
  "/how-it-works",
  "/",
  "/for-sellers",
  "/for-buyers",
  "/pricing",
  "/security",
  "/about",
  "/developers",
];

export function SiteNav() {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Same floating pills everywhere. The text is white only while a dark opening
  // (marked data-dark-top) is behind the menu.
  const [onDark, setOnDark] = useState(DARK_TOP.includes(pathname));
  useEffect(() => {
    const check = () => {
      const top = document.querySelector("[data-dark-top]");
      setOnDark(!!top && top.getBoundingClientRect().bottom > 80);
    };
    check();
    // The next page can appear a moment after the address changes, so look again then.
    const swapped = new MutationObserver(check);
    swapped.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      swapped.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [pathname]);
  const tone = onDark ? "nav-on-dark" : "nav-on-light";
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    // The menu only exists on small screens, so close it if the window gets wide.
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setOpen(false);
    wide.addEventListener("change", onWide);
    return () => {
      wide.removeEventListener("change", onWide);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // Focus trap: keep Tab/Shift+Tab cycling within the drawer while it's open,
  // and return focus to the toggle button when it closes.
  useEffect(() => {
    if (!open) return;

    const drawer = drawerRef.current;
    if (!drawer) return;

    const getFocusable = () =>
      Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null,
      );

    (drawer.querySelector<HTMLElement>("[data-autofocus]") ?? drawer).focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = getFocusable();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first || !drawer.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last || !drawer.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      menuButtonRef.current?.focus();
    };
  }, [open]);

  return (
    <header className="zuno-site pointer-events-none fixed inset-x-0 top-5 z-50 sm:top-8">
      {/* On small screens the page scrolls behind the logo, so a plain strip keeps them apart. */}
      <div
        aria-hidden
        className={
          "absolute inset-x-0 -top-5 bottom-0 -z-10 border-b border-border bg-background transition-opacity duration-200 sm:-top-8 lg:hidden " +
          (onDark ? "opacity-0" : "opacity-100")
        }
      />
      <nav
        aria-label="Primary"
        className={
          "b-film-wrap pointer-events-auto flex h-16 items-center justify-between text-foreground " +
          tone
        }
      >
        <Link to="/" className="-ml-2 flex items-center">
          <Logo size={40} />
        </Link>

        <div className="nav-pill hidden items-center gap-1 px-1.5 py-0.5 lg:flex">
          {links.map((l) => {
            const active = pathname.startsWith(l.to);
            return (
              <Link
                key={l.to}
                to={l.to}
                className={
                  "relative whitespace-nowrap rounded-full px-2 min-[1100px]:px-3.5 py-2 text-sm font-medium transition-colors " +
                  (active ? "text-foreground" : "text-muted-foreground hover:text-foreground")
                }
              >
                {l.label}
                {active && (
                  <span className="absolute inset-x-2 min-[1100px]:inset-x-3.5 -bottom-0.5 h-[2px] rounded-full bg-primary" />
                )}
              </Link>
            );
          })}
        </div>

        <div className="nav-pill hidden items-center gap-4 whitespace-nowrap pl-4 lg:flex">
          <Link
            to="/auth/login"
            className="text-sm font-medium text-foreground/80 transition-colors hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/auth/signup"
            className="inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-transform hover:opacity-95 active:scale-[0.98]"
          >
            Get Started
          </Link>
        </div>

        <div className="flex items-center lg:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="mobile-nav-drawer"
            onClick={() => setOpen(true)}
            className="nav-pill grid h-11 w-11 place-items-center text-foreground"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </nav>

      {open && (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className="nav-on-dark pointer-events-auto fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-background text-foreground outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 lg:hidden"
        >
          {/* The logo and button sit exactly where they do in the closed header. */}
          <div className="b-film-wrap mt-5 flex h-16 shrink-0 items-center justify-between sm:mt-8">
            <Link to="/" onClick={() => setOpen(false)} className="-ml-2 flex items-center">
              <Logo size={40} />
            </Link>
            <button
              type="button"
              data-autofocus
              aria-label="Close menu"
              onClick={() => setOpen(false)}
              className="nav-pill grid h-11 w-11 place-items-center"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav aria-label="Menu" className="b-film-wrap flex flex-1 flex-col justify-center py-6">
            {links.map((l, i) => {
              const active = pathname.startsWith(l.to);
              return (
                <Link
                  key={l.to}
                  to={l.to}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex items-center gap-4 py-[clamp(0.4rem,1.3svh,0.85rem)] text-[clamp(1.6rem,4.6svh,2.25rem)] font-semibold leading-tight tracking-[-0.03em] transition-colors active:text-primary motion-safe:animate-[zuno-rise_360ms_var(--ease-standard)_both] " +
                    (active ? "text-primary" : "text-foreground")
                  }
                  style={{ animationDelay: `${40 + i * 35}ms` }}
                >
                  {l.label}
                  {active && <span aria-hidden className="h-2 w-2 rounded-full bg-primary" />}
                </Link>
              );
            })}
          </nav>

          <div className="b-film-wrap grid shrink-0 grid-cols-2 gap-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <Link
              to="/auth/login"
              onClick={() => setOpen(false)}
              className="nav-pill inline-flex h-14 items-center justify-center text-base font-medium"
            >
              Sign in
            </Link>
            <Link
              to="/auth/signup"
              onClick={() => setOpen(false)}
              className="inline-flex h-14 items-center justify-center rounded-full bg-primary text-base font-medium text-primary-foreground transition-transform active:scale-[0.98]"
            >
              Get Started
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
