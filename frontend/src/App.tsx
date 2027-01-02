import { AppLogo } from './components/AppLogo';
import { lazy, Suspense, useEffect } from 'react';
import { Link, BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ToastProvider } from './components/ui';
import { useAuth } from './stores/auth';
import { setUnauthorizedHandler } from './api/client';
import AppLayout from './layouts/AppLayout';
import { Spinner } from './components/ui';

import Login from './pages/auth/Login';
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail'));
const AcceptInvitation = lazy(() => import('./pages/auth/AcceptInvitation'));
import Landing from './pages/public/Landing';
const Pricing = lazy(() => import('./pages/public/Pricing'));
const RoiCalculator = lazy(() => import('./pages/public/RoiCalculator'));
const Features = lazy(() => import('./pages/public/Features'));
const Industries = lazy(() => import('./pages/public/Industries'));
const ProductDemo = lazy(() => import('./pages/public/ProductDemo'));
const ContactSales = lazy(() => import('./pages/public/ContactSales'));
const About = lazy(() => import('./pages/public/About'));
const Faq = lazy(() => import('./pages/public/Faq'));
const Legal = lazy(() => import('./pages/public/Legal'));
import PublicShell from './pages/public/PublicShell';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Workspace = lazy(() => import('./pages/Workspace'));
const OrdersList = lazy(() => import('./pages/orders/OrdersList'));
const OrderDetail = lazy(() => import('./pages/orders/OrderDetail'));
const OrderForm = lazy(() => import('./pages/orders/OrderForm'));
const ComparisonWorkspace = lazy(() => import('./pages/orders/ComparisonWorkspace'));
const CustomersList = lazy(() => import('./pages/customers/CustomersList'));
const CustomerDetail = lazy(() => import('./pages/customers/CustomerDetail'));
const ProductsList = lazy(() => import('./pages/products/ProductsList'));
const ProductDetail = lazy(() => import('./pages/products/ProductDetail'));
const MaterialsList = lazy(() => import('./pages/products/MaterialsList'));
const QuotationsList = lazy(() => import('./pages/quotations/QuotationsList'));
const QuotationEditor = lazy(() => import('./pages/quotations/QuotationEditor'));
const QuotationDetail = lazy(() => import('./pages/quotations/QuotationDetail'));
const Documents = lazy(() => import('./pages/documents/Documents'));
const DocumentDetail = lazy(() => import('./pages/documents/DocumentDetail'));
const Discrepancies = lazy(() => import('./pages/verification/Discrepancies'));
const RiskOverview = lazy(() => import('./pages/verification/RiskOverview'));
const ChangeRequests = lazy(() => import('./pages/changes/ChangeRequests'));
const ChangeRequestDetail = lazy(() => import('./pages/changes/ChangeRequestDetail'));
const Recovery = lazy(() => import('./pages/recovery/Recovery'));
const Invoices = lazy(() => import('./pages/recovery/Invoices'));
const InvoiceDetail = lazy(() => import('./pages/recovery/InvoiceDetail'));
const Approvals = lazy(() => import('./pages/approvals/Approvals'));
const Reports = lazy(() => import('./pages/reports/Reports'));
const Copilot = lazy(() => import('./pages/reports/Copilot'));
const Notifications = lazy(() => import('./pages/Notifications'));
const Activity = lazy(() => import('./pages/Activity'));
const Integrations = lazy(() => import('./pages/Integrations'));
const TeamSettings = lazy(() => import('./pages/settings/TeamSettings'));
const RulesSettings = lazy(() => import('./pages/settings/RulesSettings'));
const OrgSettings = lazy(() => import('./pages/settings/OrgSettings'));
const ProfileSettings = lazy(() => import('./pages/settings/ProfileSettings'));
const SubscriptionSettings = lazy(() => import('./pages/settings/SubscriptionSettings'));
const AdminConsole = lazy(() => import('./pages/admin/AdminConsole'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
import NotFound from './pages/NotFound';

function RequireAuth({ children }: { children: React.ReactElement }) {
  const { user, initialized } = useAuth();
  const location = useLocation();
  if (!initialized) return null;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  return children;
}

function RequireOrg({ children }: { children: React.ReactElement }) {
  const { user } = useAuth();
  if (user && user.isPlatformAdmin && !user.organizationId) return <Navigate to="/admin" replace />;
  return children;
}

const BuyerReview = lazy(()=>import('./pages/public/BuyerReview'));
const restricted = import.meta.env.VITE_PRIVATE_DEMO === 'true';

function PrivateAccess() {
  return <section className="lp-wrap" style={{paddingBlock: 80}}>
    <h1>Private demonstration</h1>
    <p className="my-6">Registration and sales enquiries are closed on this server. Explore the sample order without an account or sign in as the owner.</p>
    <div className="rc-actions"><Link className="lp-btn" to="/demo">View sample order</Link><Link to="/login">Sign in</Link></div>
  </section>;
}

export function App() {
  const { user, initialized, init } = useAuth();
  useEffect(() => {
    // Let the existing route guards handle session expiry. Public routes stay open.
    setUnauthorizedHandler(() => useAuth.setState({ user: null }));
    void init();
  }, [init]);

  if (!initialized) {
    return (
      <div className="flex h-full items-center justify-center bg-af-canvas">
        <div className="flex flex-col items-center gap-4">
          <AppLogo size={32} />
          <Spinner />
        </div>
      </div>
    );
  }


  const home = user ? (user.isPlatformAdmin && !user.organizationId ? '/admin' : '/dashboard') : '/';
  return (
    <ToastProvider>
      <BrowserRouter>
        <Suspense fallback={<div role="status" className="grid min-h-screen place-items-center"><Spinner /></div>}>
        {window.location.pathname==='/' && new URLSearchParams(window.location.search).has('buyer-review') ? <BuyerReview/> : <Routes>
          <Route element={<PublicShell />}>
            <Route path="/" element={<Landing />} />
            <Route path="/pricing" element={<Pricing />} />
            <Route path="/roi-calculator" element={<RoiCalculator />} />
            <Route path="/features" element={<Features />} />
            <Route path="/industries" element={<Industries />} />
            <Route path="/demo" element={<ProductDemo />} />
            <Route path="/contact" element={restricted ? <PrivateAccess /> : <ContactSales />} />
            <Route path="/about" element={<About />} />
            <Route path="/faq" element={<Faq />} />
            <Route path="/privacy" element={<Legal kind="privacy" />} />
            <Route path="/terms" element={<Legal kind="terms" />} />
            {restricted && <Route path="/register" element={user ? <Navigate to={home} replace /> : <PrivateAccess />} />}
          </Route>
          <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
          {!restricted && <>
          <Route path="/register" element={user ? <Navigate to={home} replace /> : <Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/accept-invitation" element={<AcceptInvitation />} />
          </>}

          <Route element={<RequireAuth><AppLayout key={JSON.stringify([user?.id, user?.organizationId, user?.role])} /></RequireAuth>}>
            <Route path="/onboarding" element={<RequireAuth><Onboarding /></RequireAuth>} />
            <Route path="/dashboard" element={<RequireAuth><RequireOrg><Dashboard /></RequireOrg></RequireAuth>} />
            <Route path="/workspace" element={<RequireAuth><RequireOrg><Workspace /></RequireOrg></RequireAuth>} />
            <Route path="/orders" element={<RequireAuth><RequireOrg><OrdersList /></RequireOrg></RequireAuth>} />
            <Route path="/orders/new" element={<RequireAuth><RequireOrg><OrderForm /></RequireOrg></RequireAuth>} />
            <Route path="/orders/:id" element={<RequireAuth><RequireOrg><OrderDetail /></RequireOrg></RequireAuth>} />
            <Route path="/orders/:id/edit" element={<RequireAuth><RequireOrg><OrderForm /></RequireOrg></RequireAuth>} />
            <Route path="/orders/:id/compare" element={<RequireAuth><RequireOrg><ComparisonWorkspace /></RequireOrg></RequireAuth>} />
            <Route path="/customers" element={<RequireAuth><RequireOrg><CustomersList /></RequireOrg></RequireAuth>} />
            <Route path="/customers/:id" element={<RequireAuth><RequireOrg><CustomerDetail /></RequireOrg></RequireAuth>} />
            <Route path="/products" element={<RequireAuth><RequireOrg><ProductsList /></RequireOrg></RequireAuth>} />
            <Route path="/products/:id" element={<RequireAuth><RequireOrg><ProductDetail /></RequireOrg></RequireAuth>} />
            <Route path="/materials" element={<RequireAuth><RequireOrg><MaterialsList /></RequireOrg></RequireAuth>} />
            <Route path="/quotations" element={<RequireAuth><RequireOrg><QuotationsList /></RequireOrg></RequireAuth>} />
            <Route path="/quotations/new" element={<RequireAuth><RequireOrg><QuotationEditor /></RequireOrg></RequireAuth>} />
            <Route path="/quotations/:id" element={<RequireAuth><RequireOrg><QuotationDetail /></RequireOrg></RequireAuth>} />
            <Route path="/quotations/:id/edit" element={<RequireAuth><RequireOrg><QuotationEditor /></RequireOrg></RequireAuth>} />
            <Route path="/documents" element={<RequireAuth><RequireOrg><Documents /></RequireOrg></RequireAuth>} />
            <Route path="/documents/:id" element={<RequireAuth><RequireOrg><DocumentDetail /></RequireOrg></RequireAuth>} />
            <Route path="/discrepancies" element={<RequireAuth><RequireOrg><Discrepancies /></RequireOrg></RequireAuth>} />
            <Route path="/risk" element={<RequireAuth><RequireOrg><RiskOverview /></RequireOrg></RequireAuth>} />
            <Route path="/change-requests" element={<RequireAuth><RequireOrg><ChangeRequests /></RequireOrg></RequireAuth>} />
            <Route path="/change-requests/:id" element={<RequireAuth><RequireOrg><ChangeRequestDetail /></RequireOrg></RequireAuth>} />
            <Route path="/recovery" element={<RequireAuth><RequireOrg><Recovery /></RequireOrg></RequireAuth>} />
            <Route path="/invoices" element={<RequireAuth><RequireOrg><Invoices /></RequireOrg></RequireAuth>} />
            <Route path="/invoices/:id" element={<RequireAuth><RequireOrg><InvoiceDetail /></RequireOrg></RequireAuth>} />
            <Route path="/approvals" element={<RequireAuth><RequireOrg><Approvals /></RequireOrg></RequireAuth>} />
            <Route path="/reports" element={<RequireAuth><RequireOrg><Reports /></RequireOrg></RequireAuth>} />
            <Route path="/copilot" element={<RequireAuth><RequireOrg><Copilot /></RequireOrg></RequireAuth>} />
            <Route path="/notifications" element={<RequireAuth><Notifications /></RequireAuth>} />
            <Route path="/activity" element={<RequireAuth><RequireOrg><Activity /></RequireOrg></RequireAuth>} />
            <Route path="/integrations" element={<RequireAuth><RequireOrg><Integrations /></RequireOrg></RequireAuth>} />
            <Route path="/settings" element={<RequireAuth><RequireOrg><OrgSettings /></RequireOrg></RequireAuth>} />
            <Route path="/settings/team" element={<RequireAuth><RequireOrg><TeamSettings /></RequireOrg></RequireAuth>} />
            <Route path="/settings/rules" element={<RequireAuth><RequireOrg><RulesSettings /></RequireOrg></RequireAuth>} />
            <Route path="/settings/profile" element={<RequireAuth><ProfileSettings /></RequireAuth>} />
            <Route path="/settings/subscription" element={<RequireAuth><RequireOrg><SubscriptionSettings /></RequireOrg></RequireAuth>} />
            <Route path="/admin" element={<RequireAuth>{user?.isPlatformAdmin ? <AdminConsole /> : <Navigate to="/dashboard" replace />}</RequireAuth>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>}
        </Suspense>
      </BrowserRouter>
    </ToastProvider>
  );
}
