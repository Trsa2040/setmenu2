import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { lazy, Suspense, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "@/lib/query-client";
import { NetworkStatus } from "@/components/network-status";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VisitorLayout, DashboardLayout } from "@/components/layout";
import { AuthProvider, useAuth } from "@/lib/auth";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Cafes from "@/pages/cafes";
import RestaurantDetail from "@/pages/restaurant-detail";
import Favorites from "@/pages/favorites";
import Contact from "@/pages/contact";
import { VisitorAuthProvider } from "@/components/visitor-auth";
import { LanguageProvider, useLanguage } from "@/lib/i18n";
import { CurrencyProvider } from "@/lib/currency";
import { VendorSupportAssistant } from "@/components/vendor-support-assistant";

const OwnerDashboard = lazy(() => import("@/pages/owner"));
const VendorBranchNewPage = lazy(() => import("@/pages/vendor-branch-new"));
const AdminDashboard = lazy(() => import("@/pages/admin"));
const RegisterPage = lazy(() => import("@/pages/register"));
const LoginPage = lazy(() => import("@/pages/login"));
const VerifyEmailPage = lazy(() => import("@/pages/verify-email"));
const MapPage = lazy(() => import("@/pages/map"));

const queryClient = createQueryClient();

function PortalLoading() {
  const { t } = useLanguage();
  return <div className="flex min-h-[40vh] items-center justify-center text-sm font-medium text-muted-foreground">{t("جارٍ التحميل...")}</div>;
}

function RequireOwner({ children }: { children: ReactNode }) {
  const { language } = useLanguage();
  const { user, loading, loadError, refetch } = useAuth();
  if (loading) return null;
  if (!user && loadError) return <div className="p-6 text-center" role="alert">
    <p>{language === "en" ? "Could not verify your session. Check your connection and retry." : "تعذر التحقق من الجلسة. تحقق من اتصالك وحاول مجددًا."}</p>
    <button type="button" className="mt-4 rounded-xl border px-4 py-3" onClick={() => void refetch()}>{language === "en" ? "Retry" : "إعادة المحاولة"}</button>
  </div>;
  if (!user) return <Redirect to="/vendor/login" />;
  return (
    <>
      <Suspense fallback={<PortalLoading />}>{children}</Suspense>
      <VendorSupportAssistant key={user.id} />
    </>
  );
}

function ProtectedOwnerRoute() {
  return <RequireOwner><OwnerDashboard /></RequireOwner>;
}

function ProtectedBranchNewRoute() {
  return <RequireOwner><VendorBranchNewPage /></RequireOwner>;
}

function ProtectedBranchManageRoute({ params }: { params: { branchId: string } }) {
  const id = parseInt(params.branchId, 10);
  if (!Number.isFinite(id) || id <= 0) return <Redirect to="/vendor" />;
  return <RequireOwner><OwnerDashboard routeBranchId={id} /></RequireOwner>;
}

function AdminPortal() {
  return (
    <DashboardLayout>
      <Switch>
        <Route path="/admin">
          <Suspense fallback={<PortalLoading />}>
            <AdminDashboard />
          </Suspense>
        </Route>
        <Route component={NotFound} />
      </Switch>
    </DashboardLayout>
  );
}

function OwnerPortal() {
  return (
    <AuthProvider>
      <CurrencyProvider>
      <DashboardLayout>
        <Switch>
          <Route path="/vendor" component={ProtectedOwnerRoute} />
          <Route path="/vendor/branches/new" component={ProtectedBranchNewRoute} />
          <Route path="/vendor/branches/:branchId" component={ProtectedBranchManageRoute} />
          <Route path="/vendor/login">
            <Suspense fallback={<PortalLoading />}>
              <LoginPage />
            </Suspense>
          </Route>
          <Route path="/vendor/register">
            <Suspense fallback={<PortalLoading />}>
              <RegisterPage />
            </Suspense>
          </Route>
          <Route path="/vendor/verify-email">
            <Suspense fallback={<PortalLoading />}>
              <VerifyEmailPage />
            </Suspense>
          </Route>
          <Route component={NotFound} />
        </Switch>
      </DashboardLayout>
      </CurrencyProvider>
    </AuthProvider>
  );
}

function LegacyPortalRedirects() {
  return (
    <DashboardLayout>
      <Switch>
        <Route path="/management/owner">
          <Redirect to="/vendor" />
        </Route>
        <Route path="/management/login">
          <Redirect to="/vendor/login" />
        </Route>
        <Route path="/management/admin">
          <Redirect to="/admin" />
        </Route>
        <Route path="/management/register">
          <Redirect to="/vendor/register" />
        </Route>
        <Route path="/management">
          <Redirect to="/vendor/login" />
        </Route>
        <Route component={NotFound} />
      </Switch>
    </DashboardLayout>
  );
}

function VisitorApp() {
  return (
    <CurrencyProvider>
      <VisitorAuthProvider>
        <VisitorLayout>
          <Switch>
            <Route path="/" component={Home} />
            <Route path="/cafes" component={Cafes} />
            <Route path="/restaurant/:id" component={RestaurantDetail} />
            <Route path="/favorites" component={Favorites} />
            <Route path="/contact" component={Contact} />
            <Route path="/map">
              <Suspense fallback={<PortalLoading />}>
                <MapPage />
              </Suspense>
            </Route>
            <Route component={NotFound} />
          </Switch>
        </VisitorLayout>
      </VisitorAuthProvider>
    </CurrencyProvider>
  );
}

function Router() {
  const [location] = useLocation();

  // Previously issued preview emails incorrectly included the artifact directory.
  // Keep their token/query intact and send them to the canonical public page.
  if (location.replace(/\/+$/, "") === "/set-menu/vendor/verify-email"
    || location === "/vendor/verify-email/") {
    return <Redirect to={`/vendor/verify-email${window.location.search}`} />;
  }
  if (location.startsWith("/admin")) return <AdminPortal />;
  if (location.startsWith("/vendor")) return <OwnerPortal />;
  if (location.startsWith("/management")) return <LegacyPortalRedirects />;
  return <VisitorApp />;
}

function App() {
  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
          <NetworkStatus />
        </TooltipProvider>
      </QueryClientProvider>
    </LanguageProvider>
  );
}

export default App;
