import { AppLogo } from '../../components/AppLogo';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import '../../styles/landing.css';
import '../../styles/night.css';

const restricted = import.meta.env.VITE_PRIVATE_DEMO === 'true';
const MENU: [string, string][] = [
  ['Product', '/features'], ['Industries', '/industries'], ['Pricing', '/pricing'], ['ROI calculator', '/roi-calculator'],
  ['Demo', '/demo'], ['FAQ', '/faq'], ['About', '/about'], ['Contact', '/contact'],
];
const Logo = () => <Link to="/" className="lp-logo"><AppLogo />RevCheck</Link>;

/** Marketing shell: shared dark marketing palette. */
export default function PublicShell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); setOpen(false); }, [pathname]);
  return (
    <div className={pathname === '/' ? 'lp rc-home' : 'lp'}>

      <header className="lp-head">
        <div className="lp-wrap">
          <nav className="lp-nav" aria-label="Marketing">
            <Logo />
            <div className="lp-links">
              {MENU.filter(([, h]) => !restricted || h !== '/contact').map(([l, h]) => <NavLink key={h} to={h} className={({ isActive }) => (isActive ? 'active' : '')}>{l}</NavLink>)}
            </div>
            <div className="lp-right">
              <Link to="/login">Sign in</Link>
              <Link to="/register" className="lp-btn">{restricted ? 'Access' : '15-day trial'}</Link>
            </div>
            <button type="button" className="lp-burger" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>
              {open ? <X /> : <Menu />}
            </button>
          </nav>
          {open && (
            <nav className="lp-mobile">
              {MENU.filter(([, h]) => !restricted || h !== '/contact').map(([l, h]) => <Link key={h} to={h}>{l}</Link>)}
              <Link to="/login">Sign in</Link>
              <Link to="/register" className="lp-btn">{restricted ? 'Access' : '15-day trial'}</Link>
            </nav>
          )}
        </div>
      </header>
      <main><Outlet /></main>
      <footer>
        <div className="lp-wrap lp-foot">
          <div><Logo /><p className="lp-mut" style={{ marginTop: 16 }}>Manufacturing order intelligence, change management and profit protection.</p></div>
          {([['Product', ['Features', '/features'], ['Industries', '/industries'], ['Pricing', '/pricing'], ['ROI calculator', '/roi-calculator'], ['Product demo', '/demo']],
            ['Resources', ['Documentation', '/api/docs-ui.html'], ['FAQ', '/faq'], ['About', '/about'], ['Contact sales', '/contact']],
            ['Legal', ['Privacy policy', '/privacy'], ['Terms & conditions', '/terms']]] as const).map(([title, ...links]) => (
              <div key={String(title)}>
                <b>{title}</b>
                <ul>{links.filter(([, h]) => (!restricted || h !== '/contact') && (import.meta.env.DEV || !h.startsWith("/api/"))).map(([l, h]) => <li key={l}>{h.startsWith("/api/") ? <a href={h}>{l}</a> : <Link to={h}>{l}</Link>}</li>)}</ul>
              </div>
            ))}
        </div>
        <div className="lp-wrap lp-mut" style={{ borderTop: '1px solid var(--line)', paddingTop: 20, paddingBottom: 20, fontSize: 14 }}>
          © {new Date().getFullYear()} RevCheck. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
