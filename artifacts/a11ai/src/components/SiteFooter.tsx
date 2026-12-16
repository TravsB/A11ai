import { Link } from "wouter";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Live Studio", to: "/studio" },
      { label: "Palette Generator", to: "/palette" },
      { label: "Vision Preferences", to: "/preferences" },
      { label: "Browser Extension", to: "/guide" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "SDK & Docs", to: "/docs" },
      { label: "Vision Profiles", to: "/docs#profiles" },
      { label: "API Hooks", to: "/docs#events" },
      { label: "Extension Guide", to: "/guide" },
    ],
  },
  {
    title: "Account",
    links: [
      { label: "Sign in", to: "/sign-in" },
      { label: "Create account", to: "/sign-up" },
      { label: "Saved preferences", to: "/preferences" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-border/70 bg-surface">
      <div className="mx-auto grid max-w-7xl gap-8 px-6 py-12 md:grid-cols-4">
        <div>
          <div className="text-sm font-semibold text-ink">A11ai</div>
          <p className="mt-2 max-w-xs text-sm text-muted-foreground">
            Adaptive color accessibility infrastructure for the modern web.
          </p>
        </div>
        {FOOTER_COLUMNS.map((col) => (
          <div key={col.title}>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink">{col.title}</div>
            <ul className="mt-3 space-y-2">
              {col.links.map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="text-sm text-muted-foreground hover:text-ink transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border/70 px-6 py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} A11ai, Inc.</span>
          <span>WCAG 2.2 AA · Adaptive Vision Platform</span>
        </div>
      </div>
    </footer>
  );
}
