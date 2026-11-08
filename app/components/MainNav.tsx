'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

type NavLink = { href: string; label: string };
type NavGroup = { label: string; children: NavLink[] };
type NavItem = NavLink | NavGroup;

const isGroup = (item: NavItem): item is NavGroup => 'children' in item;

// Daily pages stay on the bar; setup and maintenance pages sit in two menus.
// The logo is the Dashboard link, so the bar shows at most six entries.
const ITEMS: NavItem[] = [
  { href: '/transactions', label: 'Transactions' },
  { href: '/reports', label: 'Reports' },
  { href: '/activities', label: 'Activities' },
  {
    label: 'Setup',
    children: [
      { href: '/accounts', label: 'Accounts' },
      { href: '/categories', label: 'Categories' },
      { href: '/tags', label: 'Tags' },
      { href: '/automation', label: 'Automation' },
    ],
  },
  {
    label: 'Tools',
    children: [
      { href: '/transactions/upload', label: 'Upload' },
      { href: '/backup', label: 'Backup' },
      { href: '/admin', label: 'Admin' },
      { href: '/api-docs', label: 'API Docs' },
    ],
  },
];

const ALL_LINKS: NavLink[] = ITEMS.flatMap((i) => (isGroup(i) ? i.children : [i]));

/** The longest matching link wins, so /transactions/upload doesn't also light up Transactions. */
function activeHref(pathname: string): string | null {
  let best: string | null = null;
  for (const { href } of ALL_LINKS) {
    if ((pathname === href || pathname.startsWith(`${href}/`)) && (!best || href.length > best.length)) {
      best = href;
    }
  }
  return best;
}

/**
 * Top navigation: highlights the current page (and the menu that contains it),
 * opens Setup/Tools as dropdowns, and collapses into one menu on phones where
 * the groups are shown as labelled sections.
 */
export default function MainNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const active = activeHref(pathname);

  useEffect(() => {
    if (!openGroup) return;
    const onDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpenGroup(null);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenGroup(null); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [openGroup]);

  const close = () => { setOpen(false); setOpenGroup(null); };

  const link = (l: NavLink, className: string) => (
    <Link
      key={l.href}
      href={l.href}
      className={`${className}${active === l.href ? ' active' : ''}`}
      aria-current={active === l.href ? 'page' : undefined}
      role={className === 'nav-group-link' ? 'menuitem' : undefined}
      onClick={close}
    >
      {l.label}
    </Link>
  );

  return (
    <nav className="navbar" ref={navRef}>
      <div className="container navbar-content">
        <Link href="/" className="logo" aria-current={pathname === '/' ? 'page' : undefined} onClick={close}>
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
          {ITEMS.map((item) => {
            if (!isGroup(item)) return link(item, 'nav-link');
            const containsActive = item.children.some((c) => c.href === active);
            const isOpen = openGroup === item.label;
            return (
              <div key={item.label} className={`nav-group${isOpen ? ' open' : ''}`}>
                <button
                  type="button"
                  className={`nav-link nav-group-toggle${containsActive ? ' active' : ''}`}
                  aria-haspopup="menu"
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroup(isOpen ? null : item.label)}
                >
                  {item.label} <span className="nav-group-caret" aria-hidden="true">▾</span>
                </button>
                <div className="nav-group-panel" role="menu">
                  {item.children.map((c) => link(c, 'nav-group-link'))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
