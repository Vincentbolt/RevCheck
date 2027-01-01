import { moduleFeature, usePlanUsage } from '../hooks/usePlanUsage';
import { profileFor } from '../lib/industries';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Building2, Package, ClipboardList, ShoppingCart, FileSearch, AlertTriangle, ShieldCheck, GitPullRequestArrow,
  Wallet, Receipt, CheckSquare, BarChart3, Settings, LogOut, Search, Plus, ChevronDown, Menu, Sparkles, Bell, ScrollText,
  PanelLeftClose, PanelLeftOpen, LifeBuoy, Boxes, UserCircle, Crown, Bot, Workflow, Plug,
} from 'lucide-react';
import { useAuth, can } from '../stores/auth';
import { usePageTitle } from '../stores/pageTitle';
import { api } from '../api/client';
import { AppLogo } from '../components/AppLogo';
import ThemeToggle from '../components/ThemeToggle';
import { titleCaseRole } from '../lib/format';

interface NavItem { to: string; label: string; icon: React.ReactNode; perm?: string; group: string }

const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-[16px] w-[16px]" />, perm: 'dashboard:read', group: 'Overview' },
  { to: '/workspace', label: 'My Workspace', icon: <UserCircle className="h-[16px] w-[16px]" />, group: 'Overview' },
  { to: '/orders', label: 'Purchase Orders', icon: <ShoppingCart className="h-[16px] w-[16px]" />, perm: 'orders:read', group: 'Overview' },
  { to: '/customers', label: 'Customers', icon: <Building2 className="h-[16px] w-[16px]" />, perm: 'customers:read', group: 'Commercial' },
  { to: '/products', label: 'Products', icon: <Package className="h-[16px] w-[16px]" />, perm: 'products:read', group: 'Commercial' },
  { to: '/materials', label: 'Materials', icon: <Boxes className="h-[16px] w-[16px]" />, perm: 'materials:read', group: 'Commercial' },
  { to: '/quotations', label: 'Quotations', icon: <ClipboardList className="h-[16px] w-[16px]" />, perm: 'quotations:read', group: 'Commercial' },
  { to: '/documents', label: 'Document Intelligence', icon: <FileSearch className="h-[16px] w-[16px]" />, perm: 'documents:read', group: 'Verification' },
  { to: '/discrepancies', label: 'Discrepancies', icon: <AlertTriangle className="h-[16px] w-[16px]" />, perm: 'discrepancies:read', group: 'Verification' },
  { to: '/risk', label: 'Risk Overview', icon: <ShieldCheck className="h-[16px] w-[16px]" />, perm: 'orders:read', group: 'Verification' },
  { to: '/change-requests', label: 'Change Requests', icon: <GitPullRequestArrow className="h-[16px] w-[16px]" />, perm: 'changes:read', group: 'Changes & Recovery' },
  { to: '/recovery', label: 'Revenue Recovery', icon: <Wallet className="h-[16px] w-[16px]" />, perm: 'recovery:read', group: 'Changes & Recovery' },
  { to: '/invoices', label: 'Invoice Reconciliation', icon: <Receipt className="h-[16px] w-[16px]" />, perm: 'recovery:read', group: 'Changes & Recovery' },
  { to: '/approvals', label: 'Approval Centre', icon: <CheckSquare className="h-[16px] w-[16px]" />, perm: 'approvals:read', group: 'Decisions' },
  { to: '/reports', label: 'Reports', icon: <BarChart3 className="h-[16px] w-[16px]" />, perm: 'reports:read', group: 'Decisions' },
  { to: '/copilot', label: 'RevCheck Copilot', icon: <Bot className="h-[16px] w-[16px]" />, perm: 'copilot:use', group: 'Decisions' },
  { to: '/notifications', label: 'Notifications', icon: <Bell className="h-[16px] w-[16px]" />, group: 'Workspace' },
  { to: '/activity', label: 'Activity History', icon: <ScrollText className="h-[16px] w-[16px]" />, perm: 'audit:read', group: 'Workspace' },
  { to: '/integrations', label: 'Integrations', icon: <Plug className="h-[16px] w-[16px]" />, perm: 'integrations:read', group: 'Workspace' },
  { to: '/settings/team', label: 'Team & Roles', icon: <Crown className="h-[16px] w-[16px]" />, perm: 'settings:read', group: 'Workspace' },
  { to: '/settings/rules', label: 'Business Rules', icon: <Workflow className="h-[16px] w-[16px]" />, perm: 'rules:read', group: 'Workspace' },
  { to: '/settings', label: 'Organization Settings', icon: <Settings className="h-[16px] w-[16px]" />, group: 'Workspace' },
  { to: '/admin', label: 'Platform Console', icon: <Sparkles className="h-[16px] w-[16px]" />, group: 'Platform', perm: 'platform:admin' },
];

const CRUMBS: Record<string, string> = {
  dashboard: 'Dashboard', workspace: 'My Workspace', orders: 'Purchase Orders', customers: 'Customers', products: 'Products', materials: 'Materials',
  quotations: 'Quotations', documents: 'Document Intelligence', discrepancies: 'Discrepancies', risk: 'Risk Overview', 'change-requests': 'Change Requests',
  recovery: 'Revenue Recovery', invoices: 'Invoice Reconciliation', approvals: 'Approval Centre', reports: 'Reports', copilot: 'RevCheck Copilot',
  notifications: 'Notifications', activity: 'Activity History', integrations: 'Integrations', settings: 'Settings', admin: 'Platform Console',
  new: 'New', edit: 'Edit', team: 'Team & Roles', rules: 'Business Rules', subscription: 'Subscription', profile: 'Profile', billing: 'Billing History',
  compare: 'Comparison', verification: 'Verification', login: 'Sign in', register: 'Get started',
};

function routeLabel(pathname: string): string {
  const seg = pathname.split('/').filter(Boolean).pop() ?? '';
  return CRUMBS[seg] ?? (/^[a-z0-9]{20,}$/i.test(seg) ? 'Detail' : seg.replace(/-/g, ' '));
}

// ─── ⌘K command palette ───────────────────────────────────────────────────

function CommandPalette({ open, onClose, nav }: { open: boolean; onClose: () => void; nav: NavItem[] }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return nav.slice(0, 8);
    return nav.filter((n) => `${n.group} ${n.label}`.toLowerCase().includes(query)).slice(0, 8);
  }, [q, nav]);
  useEffect(() => { setIdx(0); }, [q]);
  useEffect(() => { if (open) setQ(''); }, [open]);
  if (!open) return null;
  const go = (to: string) => { onClose(); navigate(to); };
  return (
    <div className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card pop mx-auto mt-[12vh] w-full max-w-[560px] overflow-hidden" role="dialog" aria-label="Jump to">
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4">
          <Search className="h-4 w-4 shrink-0 text-slate-500" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(i + 1, results.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
              if (e.key === 'Enter' && results[idx]) go(results[idx].to);
            }}
            placeholder="Jump to…" className="h-12 flex-1 bg-transparent text-[14px] text-slate-100 placeholder-slate-500 outline-none" />
          <kbd className="kbd">ESC</kbd>
        </div>
        <div className="max-h-[320px] overflow-y-auto p-1.5">
          {results.length === 0 && <p className="px-3 py-6 text-center text-[13px] text-slate-500">No matches.</p>}
          {results.map((n, i) => (
            <button key={n.to} onClick={() => go(n.to)} onMouseEnter={() => setIdx(i)}
              className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-[13.5px] transition ${i === idx ? 'bg-brand-700/60 text-white' : 'text-slate-300'}`}>
              <span className={i === idx ? 'text-brand-200' : 'text-slate-500'}>{n.icon}</span>
              {n.label}
              <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-slate-500">{n.group}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, switchOrganization } = useAuth();
  const storedTitle = usePageTitle((s) => s.title);
  const isPlatform = Boolean(user?.isPlatformAdmin);

  const [folded, setFolded] = useState<string[]>(['Verification', 'Changes & Recovery', 'Decisions', 'Workspace']);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [railOnly, setCollapsed] = useState(() => localStorage.getItem('rc.sidebar') === 'collapsed');
  const collapsed = railOnly && !sidebarOpen;
  const [userMenu, setUserMenu] = useState(false);
  const [orgMenu, setOrgMenu] = useState(false);
  const [newMenu, setNewMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const userRef = useRef<HTMLDivElement>(null);
  const newRef = useRef<HTMLDivElement>(null);
  const orgRef = useRef<HTMLDivElement>(null);

  const perms = user?.permissions ?? [];
  const industry = user?.organization?.industry;
  const features = usePlanUsage()?.features;
  const nav = useMemo(() => NAV.filter((n) => n.perm === 'platform:admin' ? isPlatform : !n.perm || can(perms, n.perm))
    .filter(n => !features || !moduleFeature[n.to] || features.includes(moduleFeature[n.to]))
    .map(n => n.to === '/products' ? { ...n, label: profileFor(industry).product } : n), [perms, isPlatform, industry, features]);
  const activeGroup = nav.find(n => location.pathname === n.to || (n.to !== '/settings' && location.pathname.startsWith(n.to + '/')))?.group;
  useEffect(() => {
    if (activeGroup) setFolded(prev => prev.filter(group => group !== activeGroup));
  }, [activeGroup]);
  const groups = useMemo(() => [...new Set(nav.map((n) => n.group))], [nav]);

  useEffect(() => {
    if (isPlatform && !user?.organizationId) return;
    const fetch = () => api.get<{ count: number }>('/auth/unread-count').then(({ data }) => setUnread(data.count)).catch(() => undefined);
    fetch();
    const t = setInterval(fetch, 15000);
    return () => clearInterval(t);
  }, [isPlatform, user?.organizationId]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (userRef.current && !userRef.current.contains(e.target as Node)) setUserMenu(false);
      if (newRef.current && !newRef.current.contains(e.target as Node)) setNewMenu(false);
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) setOrgMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserMenu(false); setNewMenu(false); setOrgMenu(false); setSidebarOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaletteOpen((v) => !v); } };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, []);

  const toggleCollapse = () => setCollapsed((v) => { localStorage.setItem('rc.sidebar', v ? 'expanded' : 'collapsed'); return !v; });

  const newActions = [
    can(perms, 'quotations:write') && { label: 'Quotation', to: '/quotations/new' },
    can(perms, 'orders:write') && { label: 'Purchase order', to: '/orders/new' },
    can(perms, 'documents:write') && { label: 'Upload document', to: '/documents?upload=1' },
    can(perms, 'customers:write') && { label: 'Customer', to: '/customers?new=1' },
    can(perms, 'products:write') && { label: 'New · ' + profileFor(industry).product, to: '/products?new=1' },
    (!features || features.includes('CHANGE_MANAGEMENT')) && can(perms, 'changes:write') && { label: 'Change request', to: '/change-requests?new=1' },
  ].filter(Boolean) as Array<{ label: string; to: string }>;

  const pageTitle = storedTitle ?? routeLabel(location.pathname);
  const collapsedW = collapsed ? 'lg:w-[56px]' : 'lg:w-[240px]';

  const sidebarBody = (
    <>
      <nav className="flex-1 overflow-y-auto pb-3 pt-4" aria-label="Main navigation">
        {groups.map((group) => (
          <div key={group} className="mb-4">
            {!collapsed && <button className="nav-group" aria-expanded={!folded.includes(group)}
              onClick={() => setFolded(prev => prev.includes(group) ? prev.filter(g=>g!==group) : [...prev,group])}>
              {group}<ChevronDown size={13}/>
            </button>}
            <div hidden={!collapsed && folded.includes(group)} className="space-y-px">
              {nav.filter((n) => n.group === group).map((n) => (
                <NavLink key={n.to} to={n.to} end={n.to === '/settings'} onClick={() => setSidebarOpen(false)} aria-label={n.label} title={collapsed ? n.label : undefined}
                  className={({ isActive }) => `flex items-center text-[14px] transition-colors ${collapsed ? 'justify-center py-2' : 'gap-2.5 px-4 py-[7px]'} ${isActive ? 'bg-brand-950 shadow-[inset_3px_0_#be9bff] font-medium text-white' : 'font-normal text-slate-400 hover:bg-white/[0.04] hover:text-slate-100'}`}>
                  {({ isActive }) => (
                    <>
                      <span className={isActive ? 'text-white' : 'text-slate-500'}>{n.icon}</span>
                      {!collapsed && <span className="truncate">{n.label}</span>}
                      {!collapsed && n.to === '/notifications' && unread > 0 && <span className="ml-auto rounded-full bg-rose-600 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-white">{unread}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-white/[0.07] py-2">
        {import.meta.env.DEV && <button onClick={() => window.open('/api/docs-ui.html', '_blank', 'noopener')} title="API documentation"
          className={`flex w-full items-center text-[13px] text-slate-400 transition hover:bg-white/[0.04] hover:text-slate-100 ${collapsed ? 'justify-center py-2' : 'gap-2.5 px-4 py-2'}`}>
          <LifeBuoy className="h-[16px] w-[16px] text-slate-500" />
          {!collapsed && 'API Docs'}
        </button>}
        <button onClick={toggleCollapse} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`hidden lg:flex w-full items-center text-[13px] text-slate-400 transition hover:bg-white/[0.04] hover:text-slate-100 ${collapsed ? 'justify-center py-2' : 'gap-2.5 px-4 py-2'}`}>
          {collapsed ? <PanelLeftOpen className="h-[16px] w-[16px] text-slate-500" /> : <PanelLeftClose className="h-[16px] w-[16px] text-slate-500" />}
          {!collapsed && 'Collapse'}
        </button>
      </div>
    </>
  );

  const orgSwitcher = (
    <div className="relative" ref={orgRef}>
      <button onClick={() => setOrgMenu((v) => !v)} title="Switch organization"
        className={`hidden h-full items-center border-r border-white/[0.07] transition hover:bg-white/[0.03] lg:flex ${collapsed ? 'w-[56px]' : 'w-[172px] xl:w-[212px]'}`}>
        <div className={`flex w-full items-center gap-2.5 ${collapsed ? 'justify-center px-0' : 'px-4'}`}>
          <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-brand-600 text-[10.5px] font-bold text-white">
            {(user?.organizationName ?? 'W').slice(0, 1).toUpperCase()}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[12.5px] font-semibold text-slate-100">{user?.organizationName ?? 'Workspace'}</span>
            </span>
          )}
          {!collapsed && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
        </div>
      </button>
      {orgMenu && (
        <div className="pop absolute left-0 top-full z-50 mt-px w-64 border border-white/[0.1] bg-af-raised shadow-pop">
          <p className="section-label border-b border-white/[0.07] px-4 py-2.5">Organizations</p>
          {user?.memberships?.filter((m) => m.status === 'ACTIVE').map((m) => (
            <button key={m.organizationId} onClick={() => { setOrgMenu(false); void switchOrganization(m.organizationId).then(() => navigate('/dashboard')); }}
              className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] transition hover:bg-white/[0.05] hover:text-white ${m.organizationId === user.organizationId ? 'bg-brand-950/60 text-white' : 'text-slate-300'}`}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center bg-brand-600 text-[10.5px] font-bold text-white">{m.organizationName.slice(0, 1)}</span>
              <span className="min-w-0 flex-1 truncate">{m.organizationName}</span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">{titleCaseRole(m.role)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="rc-work flex h-full bg-af-canvas">
      <aside className={`hidden h-full shrink-0 flex-col border-r border-white/[0.07] bg-af-side transition-all duration-150 lg:flex ${collapsedW}`}>
        <Link to={isPlatform && !user?.organizationId ? '/admin' : '/dashboard'} aria-label="RevCheck home" className="flex h-[60px] shrink-0 items-center gap-2 border-b border-white/10 px-4 text-lg font-semibold"><AppLogo size={18} />{!collapsed && 'RevCheck'}</Link>
        {sidebarBody}
      </aside>
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[264px] flex-col border-r border-white/[0.07] bg-af-side">
            <div className="flex h-[60px] items-center justify-between border-b border-white/[0.07] px-4">
              <div className="flex items-center gap-2.5"><AppLogo /><span className="text-[14px] font-bold text-af-ink">RevCheck</span></div>
              <button className="p-1.5 text-slate-400 hover:bg-white/5" onClick={() => setSidebarOpen(false)} aria-label="Close menu">✕</button>
            </div>
            {sidebarBody}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[60px] shrink-0 items-stretch border-b border-white/[0.07]">
          <button className="flex items-center gap-2 px-3 text-slate-300 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          {orgSwitcher}
          <div className="flex min-w-0 flex-1 items-center px-1 sm:px-4">
            <span className="font-semibold sm:hidden">RevCheck</span>
            <span className="hidden truncate text-[16px] font-semibold text-slate-100 sm:block" title={pageTitle}>{pageTitle}</span>
          </div>
          <button onClick={() => setPaletteOpen(true)} aria-label="Search navigation" className="flex items-center gap-2 px-3 text-slate-400 hover:text-slate-100">
            <Search size={17}/><span className="hidden xl:inline">Search</span>
            <kbd className="kbd hidden xl:inline">{navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K'}</kbd>
          </button>
          <div className="relative border-l border-white/[0.07]" ref={newRef}>
            {newActions.length > 0 ? (
              <>
                <button aria-label="New" aria-expanded={newMenu} onClick={() => setNewMenu((v) => !v)} className="flex h-full items-center gap-2 px-3 text-[13px] font-medium text-slate-200 transition hover:bg-white/[0.04]">
                  <Plus className="h-4 w-4" /><span className="hidden sm:inline">New</span><ChevronDown className="hidden sm:block h-3 w-3 text-slate-500" />
                </button>
                {newMenu && (
                  <div className="pop absolute -right-14 sm:right-0 top-full z-50 mt-px w-56 border border-white/[0.1] bg-af-raised shadow-pop">
                    {newActions.map((a) => (
                      <button key={a.to} onClick={() => { setNewMenu(false); navigate(a.to); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-[13px] text-slate-300 transition hover:bg-white/[0.05] hover:text-white">
                        <Plus className="h-3.5 w-3.5 text-slate-500" /> {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : <span className="flex h-full w-2" />}
          </div>
          <ThemeToggle className="flex h-full items-center border-l border-white/[0.07] px-3.5 text-slate-400 transition hover:bg-white/[0.03] hover:text-slate-100" />
          <NavLink to="/notifications" className="hidden items-center border-l border-white/[0.07] px-3.5 text-slate-400 transition hover:bg-white/[0.03] hover:text-slate-100 sm:flex" aria-label="Notifications">
            <span className="relative">
              <Bell className="h-[16px] w-[16px]" />
              {unread > 0 && <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-rose-600" />}
            </span>
          </NavLink>
          <div className="relative border-l border-white/[0.07]" ref={userRef}>
            <button onClick={() => setUserMenu((v) => !v)} className="flex h-full items-center px-3.5" aria-label="Account menu">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-[11px] font-bold text-white">
                {(user?.name ?? 'U').split(' ').map((p) => p[0]).slice(0, 2).join('')}
              </div>
            </button>
            {userMenu && (
              <div className="pop absolute right-0 top-full z-50 w-60 border border-white/[0.1] bg-af-raised shadow-pop">
                <div className="border-b border-white/[0.07] px-4 py-3">
                  <p className="text-[13px] font-semibold text-slate-100">{user?.name}</p>
                  <p className="truncate text-[11.5px] text-slate-500">{user?.email}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-slate-600">{titleCaseRole(user?.role)}</p>
                </div>
                <button className="flex w-full items-center gap-2.5 px-4 py-2.5 text-[13px] text-slate-300 transition hover:bg-white/[0.05] hover:text-white" onClick={() => { setUserMenu(false); navigate('/settings/profile'); }}>
                  <Settings className="h-4 w-4 text-slate-500" /> Profile & security
                </button>
                <button className="flex w-full items-center gap-2.5 border-t border-white/[0.07] px-4 py-2.5 text-[13px] text-rose-400 transition hover:bg-rose-600/[0.12]"
                  onClick={async () => { await logout(); navigate('/login'); }}>
                  <LogOut className="h-4 w-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="min-w-0 flex-1 overflow-y-auto" id="main">
          <div key={location.pathname} className={`page-in mx-auto px-4 py-6 sm:px-6 ${collapsed ? 'max-w-none' : 'max-w-[1400px]'}`}>
            {user?.organization?.isDemo && (
              <div className="rc-demo mb-4 flex items-center gap-2 border border-brand-500/30 bg-brand-950/40 px-3.5 py-2 text-[12px] text-brand-200">
                <Sparkles className="h-3.5 w-3.5" /> Demo workspace · All companies, orders and amounts are fictional.
              </div>
            )}
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} />
    </div>
  );
}
