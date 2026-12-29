"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { catalog } from "@/shared/catalog";

const tabs = [
  { href: "/", label: "Catalog" },
  { href: "/wishlist", label: "Wishlist" },
  { href: "/queue", label: "Queue" },
  { href: "/library", label: "Library" },
  { href: "/monitor", label: "Monitor" },
] as const;

function isCurrent(href: string, pathname: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = tabs.find((tab) => isCurrent(tab.href, pathname));

  return (
    <div className="lw-app">
      <header className="lw-titlebar">
        <p className="lw-title">
          LAME<span>WIRE</span>
        </p>
        <p className="lw-tagline">plugged in. barely trying.</p>
        <div className="lw-titlebar-spacer" />
        <div className="lw-window-buttons" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </header>
      <div className="lw-body">
        <nav className="lw-sidebar" aria-label="Sections">
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              className="lw-tab"
              aria-current={isCurrent(tab.href, pathname) ? "page" : undefined}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="lw-main">{children}</div>
      </div>
      <footer className="lw-status">
        <span className="lw-status-light" aria-hidden="true" />
        <span>Connected</span>
        <span className="lw-status-fill" />
        <span>{current?.label ?? "LameWire"}</span>
        <span>{catalog.length} files</span>
      </footer>
    </div>
  );
}
