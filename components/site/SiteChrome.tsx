"use client";

import { usePathname } from "next/navigation";
import { SiteAnalytics } from "./SiteAnalytics";
import type { ReactNode } from "react";
import type { SiteConfig } from "@/lib/site-config";
import { AccountArea } from "@/components/AccountArea";
import { uiStringsFor } from "@/lib/ui-strings";

type NavLink = { label: string; href: string };
type FooterEntry = NavLink | string;
type FooterGroup = { title?: string; links?: FooterEntry[]; items?: FooterEntry[] };

function norm(href: string): string {
  if (!href) return "/";
  if (href === "/") return "/";
  return href.endsWith("/") ? href : `${href}/`;
}

function entriesOf(group: FooterGroup): NavLink[] {
  const raw = group.links ?? group.items ?? [];
  return raw.map((e) => (typeof e === "string" ? { label: e, href: e } : { label: e.label, href: e.href }));
}

export function SiteHeader({
  config,
  currentPath,
}: {
  config: SiteConfig;
  currentPath?: string;
}) {
  const pathname = usePathname();
  const current = norm(currentPath ?? pathname ?? "/");
  const nav: NavLink[] = (config.nav ?? []) as NavLink[];
  const words = uiStringsFor(config.language || "en") as Record<string, string>;
  const menuLabel = words.menu || "Menu";
  const pricingHref = "/pricing/";

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a className="site-brand" href="/">
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" width={30} height={30} />
          ) : null}
          <span className="site-brand-name">{config.brandName}</span>
        </a>
        <nav className="site-nav" aria-label="Primary">
          {nav.map((l) => (
            <a
              key={l.href + l.label}
              href={l.href}
              aria-current={norm(l.href) === current ? "page" : undefined}
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="site-actions">
          <AccountArea pricingHref={pricingHref} />
        </div>
        <details className="site-menu">
          <summary aria-label={menuLabel}>
            <span className="site-menu-icon" aria-hidden="true" />
            <span className="site-menu-text">{menuLabel}</span>
          </summary>
          <div className="site-menu-panel">
            <nav className="site-menu-nav" aria-label={menuLabel}>
              {nav.map((l) => (
                <a
                  key={l.href + l.label}
                  href={l.href}
                  aria-current={norm(l.href) === current ? "page" : undefined}
                >
                  {l.label}
                </a>
              ))}
            </nav>
            <div className="site-menu-account">
              <AccountArea layout="list" pricingHref={pricingHref} />
            </div>
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const groups = (config.footerGroups ?? []) as unknown as FooterGroup[];
  const note = config.footerNote;
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="site-footer-groups">
          {groups.map((g, i) => (
            <div key={g.title ?? i} className="site-footer-group">
              {g.title ? <p className="site-footer-head">{g.title}</p> : null}
              <ul className="site-footer-list">
                {entriesOf(g).map((l) => (
                  <li key={l.href + l.label}>
                    <a href={l.href}>{l.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {note ? <p className="site-footer-note">{note}</p> : null}
      </div>
    </footer>
  );
}

export function SiteChrome({
  config,
  currentPath,
  children,
}: {
  config: SiteConfig;
  currentPath?: string;
  children: ReactNode;
}) {
  const words = uiStringsFor(config.language || "en") as Record<string, string>;
  const skip = words.skipToContent || "Skip to content";
  const brand = config.brandName || "Ppt to Video";
  return (
    <>
      <SiteAnalytics />
      <a className="ss-skip" href="#main">
        {skip}
      </a>
      <SiteHeader config={config} currentPath={currentPath} />
      <main id="main">{children}</main>
      <SiteFooter config={config} />
      <span className="site-brand-credit" hidden>
        {brand}
      </span>
    </>
  );
}

export default SiteChrome;
