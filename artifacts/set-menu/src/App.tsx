import { Switch, Route, Router as WouterRouter, Redirect, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VisitorLayout, DashboardLayout } from "@/components/layout";
import { AuthProvider, useAuth } from "@/lib/auth";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import Cafes from "@/pages/cafes";
import RestaurantDetail from "@/pages/restaurant-detail";
import Favorites from "@/pages/favorites";
import OwnerDashboard from "@/pages/owner";
import AdminDashboard from "@/pages/admin";
import RegisterPage from "@/pages/register";
import LoginPage from "@/pages/login";

const queryClient = new QueryClient();

function ProtectedOwnerRoute() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Redirect to="/vendor/login" />;
  return <OwnerDashboard />;
}

function Router() {
  const [location] = useLocation();

  // Dashboard: /vendor/* and /admin (also catches legacy /management/* for redirect)
  const isDashboard =
    location.startsWith("/vendor") ||
    location.startsWith("/admin") ||
    location.startsWith("/management");

  if (isDashboard) {
    return (
      <DashboardLayout>
        <Switch>
          {/* Vendor portal */}
          <Route path="/vendor" component={ProtectedOwnerRoute} />
          <Route path="/vendor/login" component={LoginPage} />
          <Route path="/vendor/register" component={RegisterPage} />

          {/* Admin portal */}
          <Route path="/admin" component={AdminDashboard} />

          {/* Legacy /management/* → permanent redirects */}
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

  // Visitor mobile app
  return (
    <VisitorLayout>
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/cafes" component={Cafes} />
        <Route path="/restaurant/:id" component={RestaurantDetail} />
        <Route path="/favorites" component={Favorites} />
        <Route component={NotFound} />
      </Switch>
    </VisitorLayout>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <Router />
          </AuthProvider>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
