import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '../components/ui';
import { useAuth } from '../stores/auth';
import { usePageTitle } from '../stores/pageTitle';
import { useEffect } from 'react';

export default function NotFound() {
  const { user } = useAuth();
  useEffect(() => { usePageTitle.getState().set('Page not found'); document.title = 'Not found — RevCheck'; }, []);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center bg-white shadow-[inset_-10px_-10px_0_#8a05ff]"><Compass className="h-6 w-6 text-black" /></div>
      <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.18em] text-brand-300">404</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.02em] text-slate-50">This page does not exist</h1>
      <p className="mt-2 max-w-md text-[13.5px] text-slate-400">The link may be outdated, or the record may have been removed from your organization.</p>
      <Link to={user ? '/dashboard' : '/'} className="mt-6"><Button><ArrowLeft className="h-4 w-4" /> Back to {user ? 'dashboard' : 'home'}</Button></Link>
    </div>
  );
}
