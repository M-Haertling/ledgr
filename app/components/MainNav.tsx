'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/transactions', label: 'Transactions' },
  { href: '/transactions/upload', label: 'Upload' },
  { href: '/accounts', label: 'Accounts' },
  { href: '/categories', label: 'Categories' },
  { href: '/tags', label: 'Tags' },
  { href: '/activities', label: 'Activities' },
  { href: '/automation', label: 'Automation' },
  { href: '/reports', label: 'Reports' },
  { href: '/backup', label: 'Backup' },
  { href: '/admin', label: 'Admin' },
  { href: '/api-docs', label: 'API Docs' },
];

/** The longest matching link wins, so /transactions/upload doesn't also light up Transactions. */
function activeHref(pathname: string): string | null {
  let best: string | null = null;
  for (const { href } of LINKS) {
    if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.length)) {
      best = href;
    }
  }
  return best;
}

/** Top navigation: highlights the current page and collapses into a menu on phones. */
export default function MainNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = activeHref(pathname);

  // Close the phone menu after navigating.
  useEffect(() => setOpen(false), [pathname]);

  return (
    <nav className="navbar">
      <div className="container navbar-content">
        <Link href="/" className={`logo${pathname === '/' ? ' active' : ''}`} aria-current={pathname === '/' ? 'page' : undefined}>
          Spending Tracker
        </Link>
        <button
          type="button"
          className="nav-toggle"
          aria-label="Toggle menu"
          aria-expanded={open}
          aria-controls="nav-links"
          onClick={() => setOpen((o) => !o)}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M5 5l10 10M15 5L5 15" /> : <path d="M3 5.5h14M3 10h14M3 14.5h14" />}
          </svg>
        </button>
        <div id="nav-links" className={`nav-links${open ? ' open' : ''}`}>
          {LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`nav-link${active === href ? ' active' : ''}`}
              aria-current={active === href ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
