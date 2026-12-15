'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import {
  Activity, BookOpen, CalendarDays, ClipboardCheck, ClipboardList, CreditCard, GraduationCap, BookCopy, SlidersHorizontal,
  Home, Layers3, Menu, Moon, ShieldCheck, Sun, UserPlus, UserRound, Users, X,
} from 'lucide-react';

type NavItem = [icon: string, label: string, href: string];
const icons = {
  home: Home,
  batches: Layers3,
  students: GraduationCap,
  teachers: Users,
  add: UserPlus,
  admin: ShieldCheck,
  fees: CreditCard,
  classes: CalendarDays,
  activity: Activity,
  attendance: ClipboardCheck,
  enrollments: ClipboardList,
  courses: BookCopy,
  form: SlidersHorizontal,
  profile: UserRound,
} as const;

export function DashboardNavigation({ items, active, footerItem }: { items: NavItem[]; active: string; footerItem?: NavItem }) {
  const [current, setCurrent] = useState(active);
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const currentAttr = document.documentElement.dataset.theme;
    if (currentAttr === 'dark' || currentAttr === 'light') {
      setTheme(currentAttr);
      return;
    }
    const savedTheme = window.localStorage.getItem('mn-portal-theme');
    const preferredTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const resolved = savedTheme === 'dark' || savedTheme === 'light' ? savedTheme : preferredTheme;
    document.documentElement.dataset.theme = resolved;
    setTheme(resolved);
  }, []);

  function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem('mn-portal-theme', next);
  }

  useEffect(() => {
    document.querySelector('.sidebar')?.classList.toggle('menu-open', menuOpen);
  }, [menuOpen]);

  useEffect(() => {
    const sync = () => {
      const match = [...items, ...(footerItem ? [footerItem] : [])].find(([, , href]) => {
        const url = new URL(href, window.location.origin);
        return url.pathname === window.location.pathname && url.hash === window.location.hash;
      });
      setCurrent(match?.[1] || active);
      const section = window.location.hash.slice(1) || 'overview';
      document.querySelector('.main-content')?.setAttribute('data-section', section);
    };
    sync();
    if (window.location.hash) {
      const id = decodeURIComponent(window.location.hash.slice(1));
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' }));
    }
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [active, items, footerItem]);

  function navigate(event: MouseEvent<HTMLAnchorElement>, href: string, label: string) {
    const url = new URL(href, window.location.href);
    if (url.pathname !== window.location.pathname) return;
    event.preventDefault();
    window.history.pushState(null, '', `${url.pathname}${url.hash}`);
    setCurrent(label);
    document.querySelector('.main-content')?.setAttribute('data-section', url.hash.slice(1) || 'overview');
    setMenuOpen(false);
    if (url.hash) {
      document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function renderItem([icon, label, href]: NavItem) {
    const Icon = icons[icon as keyof typeof icons] || BookOpen;
    return <a key={label} href={href} onClick={(event) => navigate(event, href, label)} aria-current={current === label ? 'location' : undefined} className={`nav-item ${current === label ? 'active' : ''}`}>
      <span className="nav-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>{label}
    </a>;
  }

  return (
    <>
      <div className="sidebar-toolbar">
        <button className="menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="dashboard-nav" onClick={() => setMenuOpen((open) => !open)}>
          {menuOpen ? <X size={19} /> : <Menu size={19} />}
          <span>{menuOpen ? 'Close menu' : 'Menu'}</span>
        </button>
        <button className="theme-toggle" type="button" aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`} onClick={toggleTheme}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          <span>{theme === 'light' ? 'Dark' : 'Light'} mode</span>
        </button>
      </div>
      <nav className="dashboard-nav" id="dashboard-nav" aria-label="Dashboard sections">
        {items.map(([icon, label, href]) => {
          const Icon = icons[icon as keyof typeof icons] || BookOpen;
          return (
            <a key={label} href={href} onClick={(event) => navigate(event, href, label)} aria-current={current === label ? 'location' : undefined} className={`nav-item ${current === label ? 'active' : ''}`}>
              <span className="nav-icon"><Icon size={18} strokeWidth={1.8} aria-hidden="true" /></span>{label}
            </a>
          );
        })}
      </nav>
      {footerItem && <nav className="dashboard-nav dashboard-nav-footer" aria-label="Account navigation">{renderItem(footerItem)}</nav>}
    </>
  );
}
